import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Server, Plus, Search, X, ArrowUpDown, Pin, RotateCcw, Check, ArrowUp, ArrowDown, Copy, Trash2, Folder, FolderOpen, Sun, Moon, Shield, Download } from "lucide-react";
import { Tunnel, GroupDivider, TunnelRuntimeStatus, TunnelState } from "@/types/tunnel";
import { PlatformIcon } from "@/components/ui/PlatformIcon";
import { StatusIndicator } from "@/components/ui/Badge";
import { ScrollFadeContainer } from "@/components/ui/ScrollFadeContainer";
import { cn } from "@/lib/utils";
import {
  DEFAULT_SIDEBAR_VIEW_CONFIG,
  GroupByMode,
  SidebarViewConfig,
  SortByMode,
  getSmartGroupDescriptor,
  hasActiveViewModifiers,
  isManualReorderAllowed,
  isTunnelPinned,
  loadSidebarViewConfig,
  saveSidebarViewConfig,
  sortTunnels,
} from "@/lib/sidebarView";
interface SidebarProps {
  tunnels: Tunnel[];
  groups: GroupDivider[];
  selectedId: string | null;
  runtimeStatus: Record<string, TunnelRuntimeStatus>;
  onSelect: (id: string) => void;
  onAddTunnel: () => void;
  onAddGroup: () => void;
  onImportCommand: () => void;
  onDeleteTunnel: (id: string) => void;
  onDuplicateTunnel: (id: string) => void;
  onMoveTunnel: (id: string, direction: "up" | "down") => void;
  onReorderTunnels?: (sourceId: string, targetId: string, position: "before" | "after") => void;
  onMoveToGroup?: (tunnelId: string, groupName: string | null) => void;
  onStartTunnel?: (id: string) => void;
  onStopTunnel?: (id: string) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  isCollapsed: boolean;
  width: number;
  onWidthChange: (width: number) => void;
}
export function Sidebar({
  tunnels,
  groups,
  selectedId,
  runtimeStatus,
  onSelect,
  onAddTunnel,
  onAddGroup,
  onImportCommand,
  onDeleteTunnel,
  onDuplicateTunnel,
  onMoveTunnel,
  onReorderTunnels,
  onMoveToGroup,
  onStartTunnel,
  onStopTunnel,
  theme,
  onToggleTheme,
  isCollapsed,
  width,
  onWidthChange
}: SidebarProps) {
  const {
    t
  } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [draggedTunnelId, setDraggedTunnelId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: "before" | "after";
  } | null>(null);
  const [dropGroup, setDropGroup] = useState<string | null>(null);
  const sidebarRef = React.useRef<HTMLElement>(null);
  const rafIdRef = React.useRef<number | null>(null);
  const dragListenersRef = React.useRef<{
    onMove: (e: MouseEvent) => void;
    onUp: (e: MouseEvent) => void;
  } | null>(null);
  const dndSessionRef = React.useRef<{
    tunnelId: string;
    startY: number;
    isDragging: boolean;
    cachedRects?: {
      type: 'tunnel' | 'group';
      id: string;
      top: number;
      bottom: number;
      height: number;
    }[];
  } | null>(null);
  const dndListenersRef = React.useRef<{
    onMove: (e: PointerEvent | MouseEvent) => void;
    onUp: (e: PointerEvent | MouseEvent) => void;
  } | null>(null);
  const hoveredDropRef = React.useRef<{
    targetId?: string;
    position?: "before" | "after";
    groupName?: string | null;
  } | null>(null);
  const justDraggedRef = React.useRef<boolean>(false);
  const dragTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    tunnelId: string;
  } | null>(null);
  const [viewConfig, setViewConfig] = useState<SidebarViewConfig>(() => loadSidebarViewConfig());
  const [viewPopoverPos, setViewPopoverPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const viewButtonRef = React.useRef<HTMLButtonElement>(null);
  const viewPopoverRef = React.useRef<HTMLDivElement>(null);

  const updateViewConfig = (updater: (prev: SidebarViewConfig) => SidebarViewConfig) => {
    setViewConfig(prev => {
      const next = updater(prev);
      saveSidebarViewConfig(next);
      return next;
    });
  };

  // Unmount cleanup to prevent zombie listeners and stuck styles
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (dragListenersRef.current) {
        window.removeEventListener("mousemove", dragListenersRef.current.onMove);
        window.removeEventListener("mouseup", dragListenersRef.current.onUp);
        dragListenersRef.current = null;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
      if (dndListenersRef.current) {
        window.removeEventListener("pointermove", dndListenersRef.current.onMove as any);
        window.removeEventListener("mousemove", dndListenersRef.current.onMove as any);
        window.removeEventListener("pointerup", dndListenersRef.current.onUp as any);
        window.removeEventListener("mouseup", dndListenersRef.current.onUp as any);
        dndListenersRef.current = null;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
      if (dragTimerRef.current) {
        clearTimeout(dragTimerRef.current);
      }
    };
  }, []);
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        let newWidth = moveEvent.clientX;
        if (sidebarRef.current) {
          const rect = sidebarRef.current.getBoundingClientRect();
          newWidth = moveEvent.clientX - rect.left;
        }
        const clamped = Math.min(Math.max(newWidth, 200), 460);
        onWidthChange(clamped);
      });
    };
    const handleMouseUp = (upEvent: MouseEvent) => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      let finalWidth = upEvent.clientX;
      if (sidebarRef.current) {
        const rect = sidebarRef.current.getBoundingClientRect();
        finalWidth = upEvent.clientX - rect.left;
      }
      const clamped = Math.min(Math.max(finalWidth, 200), 460);
      onWidthChange(clamped);
      setIsDragging(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (dragListenersRef.current) {
        window.removeEventListener("mousemove", dragListenersRef.current.onMove);
        window.removeEventListener("mouseup", dragListenersRef.current.onUp);
        dragListenersRef.current = null;
      }
    };
    dragListenersRef.current = {
      onMove: handleMouseMove,
      onUp: handleMouseUp
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };
  const handleDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onWidthChange(260);
  };
  useEffect(() => {
    const handleCloseMenu = () => setContextMenu(null);
    document.addEventListener("click", handleCloseMenu);
    return () => document.removeEventListener("click", handleCloseMenu);
  }, []);
  useEffect(() => {
    if (!viewPopoverPos) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        viewPopoverRef.current?.contains(target) ||
        viewButtonRef.current?.contains(target)
      ) {
        return;
      }
      setViewPopoverPos(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setViewPopoverPos(null);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [viewPopoverPos]);
  const toggleGroupCollapse = (groupName: string) => {
    setCollapsedGroups(prev => ({
      ...prev,
      [groupName]: !prev[groupName]
    }));
  };

  // Filter tunnels by search query
  const q = searchQuery.trim().toLowerCase();
  const filteredTunnels = tunnels.filter(t => {
    if (!q) return true;
    const nameMatch = t.name.toLowerCase().includes(q);
    const hostMatch = t.host.toLowerCase().includes(q);
    const portMatch = t.forwards.some(f => f.port.toString().includes(q) || f.remote_port.toString().includes(q));
    return nameMatch || hostMatch || portMatch;
  });

  // Separate Host * and regular tunnels
  const generalConfig = filteredTunnels.find(t => t.is_general_config);
  const regularTunnels = filteredTunnels.filter(t => !t.is_general_config);
  const UNGROUPED_DROP_KEY = "__INTERNAL_UNGROUPED__";
  const PINNED_GROUP_KEY = "__INTERNAL_PINNED__";

  const manualReorderAllowed = isManualReorderAllowed(viewConfig);
  const viewModified = hasActiveViewModifiers(viewConfig);

  const hasPinRules = viewConfig.pinActiveForwards || viewConfig.pinRunningOrError;
  const pinnedTunnels = hasPinRules
    ? sortTunnels(
        regularTunnels.filter(t => isTunnelPinned(t, viewConfig, runtimeStatus)),
        viewConfig.sortBy,
        runtimeStatus
      )
    : [];
  const remainingTunnels = hasPinRules
    ? regularTunnels.filter(t => !isTunnelPinned(t, viewConfig, runtimeStatus))
    : regularTunnels;

  const isPortForwardGroup = (name?: string | null) => {
    if (!name) return false;
    const s = name.trim().toLowerCase();
    return s === "端口转发" || s === "port forwarding" || s === "port forward";
  };

  // Group remaining tunnels according to groupBy mode
  let flatGroups: {
    key: string;
    name: string;
    items: Tunnel[];
  }[] = [];
  let ungrouped: Tunnel[] = [];

  if (viewConfig.groupBy === "custom") {
    const groupsMap = new Map<string, {
      key: string;
      name: string;
      items: Tunnel[];
    }>();
    groups.forEach(g => {
      if (!groupsMap.has(g.title)) {
        groupsMap.set(g.title, {
          key: g.title,
          name: g.title,
          items: []
        });
      }
    });
    remainingTunnels.forEach(t => {
      if (t.group) {
        if (!groupsMap.has(t.group)) {
          groupsMap.set(t.group, {
            key: t.group,
            name: t.group,
            items: []
          });
        }
        groupsMap.get(t.group)!.items.push(t);
      } else {
        ungrouped.push(t);
      }
    });

    flatGroups = Array.from(groupsMap.values())
      .map(g => ({
        ...g,
        items: sortTunnels(g.items, viewConfig.sortBy, runtimeStatus),
      }))
      .sort((a, b) => {
        const aIsPF = isPortForwardGroup(a.name) ? 1 : 0;
        const bIsPF = isPortForwardGroup(b.name) ? 1 : 0;
        return bIsPF - aIsPF;
      });
    ungrouped = sortTunnels(ungrouped, viewConfig.sortBy, runtimeStatus);
  } else {
    const smartMap = new Map<string, {
      key: string;
      name: string;
      isSystemGroup: boolean;
      items: Tunnel[];
    }>();
    remainingTunnels.forEach(t => {
      const desc = getSmartGroupDescriptor(t, viewConfig.groupBy as Exclude<GroupByMode, "custom">, tFunctionWrapper);
      if (!smartMap.has(desc.key)) {
        smartMap.set(desc.key, {
          key: desc.key,
          name: desc.label,
          isSystemGroup: Boolean(desc.isSystemGroup),
          items: [],
        });
      }
      smartMap.get(desc.key)!.items.push(t);
    });

    flatGroups = Array.from(smartMap.values())
      .map(g => ({
        key: g.key,
        name: g.name,
        isSystemGroup: g.isSystemGroup,
        items: sortTunnels(g.items, viewConfig.sortBy, runtimeStatus),
      }))
      .sort((a, b) => {
        if (a.isSystemGroup !== b.isSystemGroup) {
          return a.isSystemGroup ? 1 : -1;
        }
        return a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        });
      })
      .map(({ key, name, items }) => ({ key, name, items }));
  }

  function tFunctionWrapper(key: string, defaultValue?: string) {
    return defaultValue ? t(key, defaultValue) : t(key);
  }

  // Calculate live stats
  const connectedCount = Object.values(runtimeStatus).filter(s => s.state?.toLowerCase() === "connected").length;
  const renderTunnelItem = (tunnel: Tunnel) => {
    const isSelected = selectedId === tunnel.id;
    const status = runtimeStatus[tunnel.id]?.state?.toLowerCase() || "disconnected";

    // Summary of forwards: e.g. ":17892 → :7890"
    const activeForwards = tunnel.forwards.filter(f => f.is_active);
    const forwardSummary = activeForwards.length > 0 ? activeForwards[0].forward === "dynamic" ? `:${activeForwards[0].port} (SOCKS5)` : `:${activeForwards[0].port} → :${activeForwards[0].remote_port}` : null;
    return <div key={tunnel.id} data-tunnel-id={tunnel.id} onPointerDown={e => {
      if (!manualReorderAllowed || e.button !== 0 || tunnel.is_general_config) return;
      if (dndListenersRef.current) {
        window.removeEventListener("pointermove", dndListenersRef.current.onMove as any);
        window.removeEventListener("mousemove", dndListenersRef.current.onMove as any);
        window.removeEventListener("pointerup", dndListenersRef.current.onUp as any);
        window.removeEventListener("mouseup", dndListenersRef.current.onUp as any);
        dndListenersRef.current = null;
      }
      dndSessionRef.current = {
        tunnelId: tunnel.id,
        startY: e.clientY,
        isDragging: false
      };
      const handleMove = (moveEvent: PointerEvent | MouseEvent) => {
        const session = dndSessionRef.current;
        if (!session) return;
        if (!session.isDragging) {
          if (Math.abs(moveEvent.clientY - session.startY) > 4) {
            session.isDragging = true;
            setDraggedTunnelId(session.tunnelId);
            document.body.style.cursor = "grabbing";
            document.body.style.userSelect = "none";
            const cachedRects: {
              type: 'tunnel' | 'group';
              id: string;
              top: number;
              bottom: number;
              height: number;
            }[] = [];
            const rows = document.querySelectorAll<HTMLElement>("[data-tunnel-id]");
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];
              const rect = r.getBoundingClientRect();
              const tid = r.getAttribute("data-tunnel-id");
              if (tid) cachedRects.push({
                type: 'tunnel',
                id: tid,
                top: rect.top,
                bottom: rect.bottom,
                height: rect.height
              });
            }
            const groups = document.querySelectorAll<HTMLElement>("[data-group-name]");
            for (let i = 0; i < groups.length; i++) {
              const g = groups[i];
              const rect = g.getBoundingClientRect();
              const gname = g.getAttribute("data-group-name");
              if (gname) cachedRects.push({
                type: 'group',
                id: gname,
                top: rect.top,
                bottom: rect.bottom,
                height: rect.height
              });
            }
            session.cachedRects = cachedRects;
          }
        }
        if (session.isDragging) {
          const clientY = moveEvent.clientY;
          let found = false;
          if (session.cachedRects) {
            for (let i = 0; i < session.cachedRects.length; i++) {
              const t = session.cachedRects[i];
              if (clientY >= t.top && clientY <= t.bottom) {
                if (t.type === 'tunnel') {
                  if (t.id !== session.tunnelId) {
                    const pos = clientY < t.top + t.height / 2 ? "before" : "after";
                    hoveredDropRef.current = {
                      targetId: t.id,
                      position: pos
                    };
                    setDropTarget(prev => prev?.id === t.id && prev?.position === pos ? prev : {
                      id: t.id,
                      position: pos
                    });
                    setDropGroup(null);
                    found = true;
                    break;
                  }
                } else {
                  hoveredDropRef.current = {
                    groupName: t.id
                  };
                  setDropGroup(prev => prev === t.id ? prev : t.id);
                  setDropTarget(null);
                  found = true;
                  break;
                }
              }
            }
          }
          if (!found) {
            hoveredDropRef.current = null;
            setDropTarget(null);
            setDropGroup(null);
          }
        }
      };
      const handleUp = (upEvent: PointerEvent | MouseEvent) => {
        const session = dndSessionRef.current;
        const hovered = hoveredDropRef.current;
        if (session?.isDragging) {
          justDraggedRef.current = true;
          if (dragTimerRef.current) clearTimeout(dragTimerRef.current);
          dragTimerRef.current = setTimeout(() => {
            justDraggedRef.current = false;
            dragTimerRef.current = null;
          }, 100);
        }
        if (session?.isDragging && hovered) {
          if (hovered.targetId && hovered.targetId !== session.tunnelId) {
            onReorderTunnels?.(session.tunnelId, hovered.targetId, hovered.position!);
          } else if (hovered.groupName !== undefined) {
            onMoveToGroup?.(session.tunnelId, hovered.groupName === "__INTERNAL_UNGROUPED__" ? null : hovered.groupName);
          }
        }
        hoveredDropRef.current = null;
        setDraggedTunnelId(null);
        setDropTarget(null);
        setDropGroup(null);
        dndSessionRef.current = null;
        if (dndListenersRef.current) {
          window.removeEventListener("pointermove", dndListenersRef.current.onMove as any);
          window.removeEventListener("mousemove", dndListenersRef.current.onMove as any);
          window.removeEventListener("pointerup", dndListenersRef.current.onUp as any);
          window.removeEventListener("mouseup", dndListenersRef.current.onUp as any);
          dndListenersRef.current = null;
        }
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      dndListenersRef.current = {
        onMove: handleMove,
        onUp: handleUp
      };
      window.addEventListener("pointermove", handleMove as any);
      window.addEventListener("mousemove", handleMove as any);
      window.addEventListener("pointerup", handleUp as any);
      window.addEventListener("mouseup", handleUp as any);
    }} onMouseDown={e => {
      if (!manualReorderAllowed || e.button !== 0 || tunnel.is_general_config) return;
      if (dndListenersRef.current) {
        window.removeEventListener("pointermove", dndListenersRef.current.onMove as any);
        window.removeEventListener("mousemove", dndListenersRef.current.onMove as any);
        window.removeEventListener("pointerup", dndListenersRef.current.onUp as any);
        window.removeEventListener("mouseup", dndListenersRef.current.onUp as any);
        dndListenersRef.current = null;
      }
      dndSessionRef.current = {
        tunnelId: tunnel.id,
        startY: e.clientY,
        isDragging: false
      };
      const handleMove = (moveEvent: PointerEvent | MouseEvent) => {
        const session = dndSessionRef.current;
        if (!session) return;
        if (!session.isDragging) {
          if (Math.abs(moveEvent.clientY - session.startY) > 4) {
            session.isDragging = true;
            setDraggedTunnelId(session.tunnelId);
            document.body.style.cursor = "grabbing";
            document.body.style.userSelect = "none";
            const cachedRects: {
              type: 'tunnel' | 'group';
              id: string;
              top: number;
              bottom: number;
              height: number;
            }[] = [];
            const rows = document.querySelectorAll<HTMLElement>("[data-tunnel-id]");
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];
              const rect = r.getBoundingClientRect();
              const tid = r.getAttribute("data-tunnel-id");
              if (tid) cachedRects.push({
                type: 'tunnel',
                id: tid,
                top: rect.top,
                bottom: rect.bottom,
                height: rect.height
              });
            }
            const groups = document.querySelectorAll<HTMLElement>("[data-group-name]");
            for (let i = 0; i < groups.length; i++) {
              const g = groups[i];
              const rect = g.getBoundingClientRect();
              const gname = g.getAttribute("data-group-name");
              if (gname) cachedRects.push({
                type: 'group',
                id: gname,
                top: rect.top,
                bottom: rect.bottom,
                height: rect.height
              });
            }
            session.cachedRects = cachedRects;
          }
        }
        if (session.isDragging) {
          const clientY = moveEvent.clientY;
          let found = false;
          if (session.cachedRects) {
            for (let i = 0; i < session.cachedRects.length; i++) {
              const t = session.cachedRects[i];
              if (clientY >= t.top && clientY <= t.bottom) {
                if (t.type === 'tunnel') {
                  if (t.id !== session.tunnelId) {
                    const pos = clientY < t.top + t.height / 2 ? "before" : "after";
                    hoveredDropRef.current = {
                      targetId: t.id,
                      position: pos
                    };
                    setDropTarget(prev => prev?.id === t.id && prev?.position === pos ? prev : {
                      id: t.id,
                      position: pos
                    });
                    setDropGroup(null);
                    found = true;
                    break;
                  }
                } else {
                  hoveredDropRef.current = {
                    groupName: t.id
                  };
                  setDropGroup(prev => prev === t.id ? prev : t.id);
                  setDropTarget(null);
                  found = true;
                  break;
                }
              }
            }
          }
          if (!found) {
            hoveredDropRef.current = null;
            setDropTarget(null);
            setDropGroup(null);
          }
        }
      };
      const handleUp = (upEvent: PointerEvent | MouseEvent) => {
        const session = dndSessionRef.current;
        const hovered = hoveredDropRef.current;
        if (session?.isDragging) {
          justDraggedRef.current = true;
          if (dragTimerRef.current) clearTimeout(dragTimerRef.current);
          dragTimerRef.current = setTimeout(() => {
            justDraggedRef.current = false;
            dragTimerRef.current = null;
          }, 100);
        }
        if (session?.isDragging && hovered) {
          if (hovered.targetId && hovered.targetId !== session.tunnelId) {
            onReorderTunnels?.(session.tunnelId, hovered.targetId, hovered.position!);
          } else if (hovered.groupName !== undefined) {
            onMoveToGroup?.(session.tunnelId, hovered.groupName === "__INTERNAL_UNGROUPED__" ? null : hovered.groupName);
          }
        }
        hoveredDropRef.current = null;
        setDraggedTunnelId(null);
        setDropTarget(null);
        setDropGroup(null);
        dndSessionRef.current = null;
        if (dndListenersRef.current) {
          window.removeEventListener("pointermove", dndListenersRef.current.onMove as any);
          window.removeEventListener("mousemove", dndListenersRef.current.onMove as any);
          window.removeEventListener("pointerup", dndListenersRef.current.onUp as any);
          window.removeEventListener("mouseup", dndListenersRef.current.onUp as any);
          dndListenersRef.current = null;
        }
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      dndListenersRef.current = {
        onMove: handleMove,
        onUp: handleUp
      };
      window.addEventListener("pointermove", handleMove as any);
      window.addEventListener("mousemove", handleMove as any);
      window.addEventListener("pointerup", handleUp as any);
      window.addEventListener("mouseup", handleUp as any);
    }} onDoubleClick={() => {
      if (tunnel.is_general_config) return;
      if (!activeForwards || activeForwards.length === 0) return;
      if (status === "connected") {
        onStopTunnel?.(tunnel.id);
      } else {
        onStartTunnel?.(tunnel.id);
      }
    }} title={!activeForwards || activeForwards.length === 0 ? t("auto_2028") : undefined} onClick={() => {
      if (justDraggedRef.current) return;
      onSelect(tunnel.id);
    }} onContextMenu={e => {
      e.preventDefault();
      e.stopPropagation();
      onSelect(tunnel.id);
      setContextMenu({
        x: Math.min(e.clientX, window.innerWidth - 180),
        y: Math.min(e.clientY, window.innerHeight - 200),
        tunnelId: tunnel.id
      });
    }} className={cn("group flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-2 text-xs transition-all relative", !tunnel.is_general_config && (manualReorderAllowed ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"), isSelected ? "bg-primary/10 text-primary dark:bg-primary/15 font-medium border-l-2 border-primary" : "hover:bg-muted/60 text-foreground border-l-2 border-transparent", draggedTunnelId === tunnel.id && "opacity-40")}>
        {dropTarget?.id === tunnel.id && draggedTunnelId !== tunnel.id && <div className={cn("absolute left-0 right-0 h-[2px] bg-primary z-30 pointer-events-none", dropTarget.position === "before" ? "-top-[1px]" : "-bottom-[1px]")}>
            <div className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
            <div className="absolute -right-1 -top-[3px] w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
          </div>}
        <div className={cn("flex items-center gap-2 min-w-0 flex-1 cursor-pointer", draggedTunnelId !== null && "pointer-events-none")}>
          <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md border", isSelected ? "border-primary/20 bg-primary/10 text-primary" : "border-border/70 bg-card text-muted-foreground")}>
            <PlatformIcon tunnel={tunnel} className="h-3.5 w-3.5" />
          </div>

          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate font-medium leading-snug">
                {tunnel.name}
              </span>
              <StatusIndicator state={status as TunnelState} className={isSelected ? "ring-1 ring-white/60" : ""} />
            </div>
            <div className="flex items-center justify-between gap-1 text-[11px] opacity-75 mt-0.5">
              <span className={cn("truncate font-mono flex-1 min-w-0", status === "error" && "text-red-500")} title={status === "error" ? runtimeStatus[tunnel.id]?.error_message : undefined}>
                {status === "error" && runtimeStatus[tunnel.id]?.error_message ? runtimeStatus[tunnel.id]?.error_message : tunnel.host.replace(/^.*@/, "") || tunnel.name}
              </span>
              {forwardSummary && <span className="font-mono tabular-nums text-xs shrink-0 max-w-[120px] truncate font-medium ml-1">
                  {forwardSummary}
                </span>}
            </div>
          </div>
        </div>
      </div>;
  };
  return <aside ref={sidebarRef} style={{
    width: isCollapsed ? 0 : width,
    minWidth: isCollapsed ? 0 : undefined,
    maxWidth: isCollapsed ? 0 : undefined
  }} className={cn("relative flex flex-col h-full shrink-0 border-r border-border/70 bg-secondary/50 backdrop-blur-xs select-none overflow-hidden", !isDragging && "transition-all duration-200 ease-in-out", isCollapsed && "border-r-0 pointer-events-none opacity-0")}>
      <div style={{
      width
    }} className="flex flex-col h-full shrink-0">
        {/* Sidebar Header: Section Title & Add / Group / Import / Collapse Actions */}
        <div className="flex h-10 items-center justify-between px-3 border-b border-border/40 select-none">
          <span className="font-semibold text-xs text-foreground tracking-tight flex items-center gap-1.5">
            <Server className="h-3.5 w-3.5 text-primary" />
            <span>{t("auto_2029")}</span>
          </span>

          <div className="flex items-center gap-0.5">
            <button type="button" onClick={onAddTunnel} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={t("auto_2030")}>
              <Plus className="h-3.5 w-3.5" />
            </button>
            
            <button type="button" onClick={onImportCommand} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={t("auto_2031")}>
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              ref={viewButtonRef}
              type="button"
              onClick={() => {
                if (viewPopoverPos) {
                  setViewPopoverPos(null);
                  return;
                }
                const rect = viewButtonRef.current?.getBoundingClientRect();
                if (rect) {
                  const popoverWidth = 256;
                  const left = Math.max(8, Math.min(rect.right - popoverWidth, window.innerWidth - popoverWidth - 8));
                  setViewPopoverPos({
                    top: rect.bottom + 6,
                    left,
                  });
                }
              }}
              className={cn(
                "relative rounded-md p-1.5 transition-colors cursor-pointer",
                viewPopoverPos || viewModified
                  ? "bg-primary/10 text-primary hover:bg-primary/15"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
              title={t("sidebarView.buttonTitle", "分组与排序")}
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {viewModified && (
                <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-primary" />
              )}
            </button>
            
          </div>
        </div>

      {/* Search Input */}
      <div className="px-3 pb-2">
        <div className="relative flex items-center">
          <Search className="absolute left-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <input type="text" placeholder={t("auto_2032")} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-7 w-full rounded-md border border-input/70 bg-background/50 pl-8 pr-7 text-xs shadow-2xs placeholder:text-muted-foreground/60 focus:border-primary focus:outline-hidden" />
          {searchQuery && <button type="button" onClick={() => setSearchQuery("")} className="absolute right-2 text-muted-foreground hover:text-foreground">
              <X className="h-3.5 w-3.5" />
            </button>}
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground px-1">
          <span>
            {connectedCount}{t("auto_2033")}{regularTunnels.length}{t("auto_2034")}</span>
        </div>
      </div>

      {/* Tunnel List */}
      <ScrollFadeContainer orientation="vertical" fadeSize={24} className="flex-1 px-2 space-y-2">
        {/* Global Config (Host *) */}
        {generalConfig && <div onClick={() => onSelect(generalConfig.id)} className={cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-all cursor-pointer select-none", selectedId === generalConfig.id ? "bg-primary text-primary-foreground shadow-xs font-medium" : "hover:bg-muted/60 text-foreground")}>
            <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md border", selectedId === generalConfig.id ? "border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground" : "border-border/70 bg-card text-muted-foreground")}>
              <Shield className="h-3.5 w-3.5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="truncate font-medium leading-snug">{t("auto_1003")}</span>
              <span className="truncate text-[10px] opacity-75">{t("auto_2035")}</span>
            </div>
          </div>}

        {/* Pinned Tunnels (System Rules) */}
        {pinnedTunnels.length > 0 && <div className="space-y-1 pt-1">
            <div onClick={() => toggleGroupCollapse(PINNED_GROUP_KEY)} className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-primary/90 hover:text-primary cursor-pointer transition-colors rounded-sm">
              <div className="flex items-center gap-1.5">
                <Pin className="h-3.5 w-3.5 text-primary/80" />
                <span>{t("sidebarView.pinnedGroup", "置顶")}</span>
              </div>
              <span className="text-[10px] font-mono opacity-70">
                {pinnedTunnels.length}
              </span>
            </div>
            {!collapsedGroups[PINNED_GROUP_KEY] && <div className="space-y-1 pl-1">
                {pinnedTunnels.map(renderTunnelItem)}
              </div>}
          </div>}

        {/* Grouped Tunnels */}
        {flatGroups.map(group => {
          const collapseKey = `${viewConfig.groupBy}:${group.key}`;
          const isCollapsed = viewConfig.groupBy === "custom" && isPortForwardGroup(group.name) ? false : collapsedGroups[collapseKey];
          const totalCount = group.items.length;
          return <div key={group.key} className="space-y-1 pt-1">
              <div onClick={() => toggleGroupCollapse(collapseKey)} data-group-name={manualReorderAllowed ? group.name : undefined} className={cn("flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors rounded-sm", dropGroup === group.name ? "bg-primary/10 border border-primary/50 text-foreground" : "")}>
                <div className="flex items-center gap-1.5 min-w-0">
                  {isCollapsed ? <Folder className="h-3.5 w-3.5 shrink-0 text-primary/70" /> : <FolderOpen className="h-3.5 w-3.5 shrink-0 text-primary/70" />}
                  <span className="truncate">{group.name}</span>
                </div>
                <span className="text-[10px] font-mono opacity-60 shrink-0 ml-1">
                  {totalCount}
                </span>
              </div>
              {!isCollapsed && <div className="space-y-1 pl-1">
                  {group.items.map(renderTunnelItem)}
                </div>}
            </div>;
        })}

        {/* Ungrouped Tunnels */}
        {ungrouped.length > 0 && <div className="space-y-1 pt-1">
            {flatGroups.length > 0 && <div data-group-name={UNGROUPED_DROP_KEY} className={cn("px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors rounded-sm", dropGroup === UNGROUPED_DROP_KEY ? "bg-primary/10 border border-primary/50 text-foreground" : "")}>{t("auto_2036")}</div>}
            {ungrouped.map(renderTunnelItem)}
          </div>}

        {regularTunnels.length === 0 && !generalConfig && <div data-group-name={UNGROUPED_DROP_KEY} className={cn("py-8 text-center text-xs text-muted-foreground rounded-sm transition-colors", dropGroup === UNGROUPED_DROP_KEY ? "bg-primary/10 border border-primary/50" : "")}>{t("auto_2037")}</div>}
      </ScrollFadeContainer>

      {/* Bottom Action Bar */}
      <div className="flex items-center justify-between border-t border-border/70 px-3 py-2 text-muted-foreground bg-muted/20">
        <div className="flex items-center gap-1">
          <button type="button" disabled={!selectedId || !manualReorderAllowed} onClick={() => selectedId && manualReorderAllowed && onMoveTunnel(selectedId, "up")} className="rounded-md p-1 hover:bg-muted hover:text-foreground transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer" title={!manualReorderAllowed ? t("sidebarView.manualOrderOnlyHint", "智能分组或自动排序下已禁用排序修改，切回「默认分组 + 手动顺序」可调整配置顺序") : t("auto_2038")}>
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button type="button" disabled={!selectedId || !manualReorderAllowed} onClick={() => selectedId && manualReorderAllowed && onMoveTunnel(selectedId, "down")} className="rounded-md p-1 hover:bg-muted hover:text-foreground transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer" title={!manualReorderAllowed ? t("sidebarView.manualOrderOnlyHint", "智能分组或自动排序下已禁用排序修改，切回「默认分组 + 手动顺序」可调整配置顺序") : t("auto_2039")}>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button type="button" disabled={!selectedId} onClick={() => selectedId && onDuplicateTunnel(selectedId)} className="rounded-md p-1 hover:bg-muted hover:text-foreground transition-colors disabled:opacity-30 cursor-pointer" title={t("auto_2040")}>
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button type="button" disabled={!selectedId} onClick={() => selectedId && onDeleteTunnel(selectedId)} className="rounded-md p-1 hover:bg-destructive/10 hover:text-destructive transition-colors disabled:opacity-30 cursor-pointer" title={t("auto_2041")}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button type="button" onClick={onToggleTheme} className="rounded-md p-1 hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={t("auto_2042")}>
          {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
      </div>

      {/* Splitter resize handle on the right edge */}
      {!isCollapsed && <div onMouseDown={handleMouseDown} onDoubleClick={handleDoubleClick} className="absolute top-0 right-0 bottom-0 w-[4px] cursor-col-resize z-20 group hover:bg-primary/50 active:bg-primary transition-colors" title={t("auto_2043")}>
          <div className="w-full h-full opacity-0 group-hover:opacity-100 group-hover:bg-primary/40 group-active:bg-primary transition-all" />
        </div>}

      {/* Right-click Context Menu */}
      {contextMenu && createPortal(<div style={{
      top: contextMenu.y,
      left: contextMenu.x
    }} className="fixed z-50 w-44 rounded-lg border border-border/80 bg-popover p-1 shadow-xl text-xs space-y-0.5 animate-in fade-in-50 zoom-in-95 duration-75 select-none" onClick={e => e.stopPropagation()}>
          <button type="button" onClick={() => {
        onDuplicateTunnel(contextMenu.tunnelId);
        setContextMenu(null);
      }} className="flex w-full items-center gap-2 px-2.5 py-1.5 rounded text-foreground hover:bg-muted/80 cursor-pointer">
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{t("auto_2044")}</span>
          </button>

          <button type="button" disabled={!manualReorderAllowed} onClick={() => {
        if (!manualReorderAllowed) return;
        onMoveTunnel(contextMenu.tunnelId, "up");
        setContextMenu(null);
      }} className="flex w-full items-center gap-2 px-2.5 py-1.5 rounded text-foreground hover:bg-muted/80 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer" title={!manualReorderAllowed ? t("sidebarView.manualOrderOnlyHint", "智能分组或自动排序下已禁用排序修改，切回「默认分组 + 手动顺序」可调整配置顺序") : undefined}>
            <ArrowUp className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{t("auto_2045")}</span>
          </button>

          <button type="button" disabled={!manualReorderAllowed} onClick={() => {
        if (!manualReorderAllowed) return;
        onMoveTunnel(contextMenu.tunnelId, "down");
        setContextMenu(null);
      }} className="flex w-full items-center gap-2 px-2.5 py-1.5 rounded text-foreground hover:bg-muted/80 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer" title={!manualReorderAllowed ? t("sidebarView.manualOrderOnlyHint", "智能分组或自动排序下已禁用排序修改，切回「默认分组 + 手动顺序」可调整配置顺序") : undefined}>
            <ArrowDown className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{t("auto_2046")}</span>
          </button>

          <div className="my-1 border-t border-border/40" />

          <button type="button" onClick={() => {
        const id = contextMenu.tunnelId;
        setContextMenu(null);
        onDeleteTunnel(id);
      }} className="flex w-full items-center gap-2 px-2.5 py-1.5 rounded text-destructive hover:bg-destructive/10 cursor-pointer font-medium">
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
            <span>{t("auto_2047")}</span>
          </button>
        </div>, document.body)}
      {/* View Group & Sort Popover */}
      {viewPopoverPos && createPortal(<div
          ref={viewPopoverRef}
          style={{
            top: viewPopoverPos.top,
            left: viewPopoverPos.left
          }}
          className="fixed z-50 w-64 rounded-xl border border-border/80 bg-popover p-2.5 shadow-xl text-xs space-y-2.5 animate-in fade-in-50 zoom-in-95 duration-75 select-none"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-1">
            <span className="font-semibold text-[11px] text-foreground">
              {t("sidebarView.title", "分组与排序")}
            </span>
            {viewModified && (
              <button
                type="button"
                onClick={() => updateViewConfig(() => ({ ...DEFAULT_SIDEBAR_VIEW_CONFIG }))}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t("sidebarView.reset", "重置")}</span>
              </button>
            )}
          </div>

          {/* Group By */}
          <div className="space-y-1">
            <div className="px-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              {t("sidebarView.groupByLabel", "分组方式")}
            </div>
            <div className="space-y-0.5">
              {([
                ["custom", t("sidebarView.groupBy.custom", "默认（自定义分组）")],
                ["ssh_key", t("sidebarView.groupBy.sshKey", "按 SSH Key")],
                ["root_domain", t("sidebarView.groupBy.rootDomain", "按 Root Domain")],
                ["proxy_jump", t("sidebarView.groupBy.proxyJump", "按跳板机 (ProxyJump)")],
                ["forward_type", t("sidebarView.groupBy.forwardType", "按转发类型 (-D/-L/-R)")],
              ] as [GroupByMode, string][]).map(([mode, label]) => {
                const active = viewConfig.groupBy === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateViewConfig(prev => ({ ...prev, groupBy: mode }))}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer",
                      active ? "bg-primary/10 text-primary font-medium" : "text-foreground hover:bg-muted/80"
                    )}
                  >
                    <span className="truncate">{label}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-border/50" />

          {/* Sort By */}
          <div className="space-y-1">
            <div className="px-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              {t("sidebarView.sortByLabel", "组内排序")}
            </div>
            <div className="space-y-0.5">
              {([
                ["manual", t("sidebarView.sortBy.manual", "手动顺序")],
                ["name_asc", t("sidebarView.sortBy.nameAsc", "名称 A→Z")],
                ["local_port_asc", t("sidebarView.sortBy.localPortAsc", "本地端口升序")],
                ["status_priority", t("sidebarView.sortBy.statusPriority", "运行状态优先")],
              ] as [SortByMode, string][]).map(([mode, label]) => {
                const active = viewConfig.sortBy === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateViewConfig(prev => ({ ...prev, sortBy: mode }))}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer",
                      active ? "bg-primary/10 text-primary font-medium" : "text-foreground hover:bg-muted/80"
                    )}
                  >
                    <span className="truncate">{label}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-border/50" />

          {/* System Pin Rules */}
          <div className="space-y-1">
            <div className="px-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              {t("sidebarView.pinRulesLabel", "系统置顶规则")}
            </div>
            <label className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/80 cursor-pointer">
              <span className="text-foreground">{t("sidebarView.pinActiveForwards", "已开启端口转发置顶")}</span>
              <input
                type="checkbox"
                checked={viewConfig.pinActiveForwards}
                onChange={e => updateViewConfig(prev => ({ ...prev, pinActiveForwards: e.target.checked }))}
                className="h-3.5 w-3.5 accent-primary rounded cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/80 cursor-pointer">
              <span className="text-foreground">{t("sidebarView.pinRunningOrError", "运行中 / 异常置顶")}</span>
              <input
                type="checkbox"
                checked={viewConfig.pinRunningOrError}
                onChange={e => updateViewConfig(prev => ({ ...prev, pinRunningOrError: e.target.checked }))}
                className="h-3.5 w-3.5 accent-primary rounded cursor-pointer"
              />
            </label>
          </div>

          {!manualReorderAllowed && (
            <div className="rounded-md bg-muted/60 px-2 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
              {t("sidebarView.manualOrderOnlyHint", "智能分组或自动排序下已禁用拖拽与上下移动，切回「默认分组 + 手动顺序」可调整配置顺序")}
            </div>
          )}
        </div>, document.body)}
    </aside>;
}