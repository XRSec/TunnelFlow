import { useTranslation } from "react-i18next";
import React from "react";
import { Volume2, VolumeX, Sun, Moon, Shield, Minus, Square, Copy, X, PanelLeft, Info, Minimize2 } from "lucide-react";
import { isMacOS, isWindows, isLinux, handleWindowDragOrMaximize, handleWindowDoubleClick, minimizeWindow, toggleWindowMaximize, closeWindow, useIsMaximized } from "@/lib/window";
import { cn } from "@/lib/utils";
import { isSoundEnabled, setSoundEnabled } from "@/lib/sound";
import { useState } from "react";
import { SlidersHorizontal, Code2 } from "lucide-react";
import { useAppVersion } from "@/lib/version";
interface TitleBarProps {
  onOpenAboutModal?: () => void;
  windowMode?: "mini" | "full";
  onSwitchMode?: () => void;
  viewMode?: "visual" | "source";
  onViewModeChange?: (mode: "visual" | "source") => void;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
  onOpenKeysModal?: () => void;
  onImportCommand?: () => void;
  activeTunnelName?: string;
  connectedCount?: number;
  connectingCount?: number;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}
export function TitleBar({
  theme = "light",
  onToggleTheme,
  onOpenKeysModal,
  onImportCommand,
  activeTunnelName,
  connectedCount = 0,
  connectingCount = 0,
  isSidebarCollapsed,
  onToggleSidebar,
  viewMode,
  onViewModeChange,
  onOpenAboutModal,
  windowMode = "full",
  onSwitchMode
}: TitleBarProps) {
  const {
    t
  } = useTranslation();
  const appVersion = useAppVersion();
  const [soundEnabled, setSoundEnabledState] = useState(isSoundEnabled());
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundEnabledState(next);
  };
  const isMaximized = useIsMaximized();
  const showWindowsControls = isWindows || isLinux;
  return <header data-tauri-drag-region onMouseDown={handleWindowDragOrMaximize} onDoubleClick={handleWindowDoubleClick} className={cn("flex h-10 w-full shrink-0 items-center justify-between border-b border-border/70 bg-card/85 backdrop-blur-md select-none transition-colors z-50", isMacOS ? "pl-[78px] pr-2.5" : "pl-3.5 pr-0")}>
      {/* Left Slot: App Brand & Version */}
      <div data-tauri-drag-region className="flex items-center gap-2 min-w-0">
        {onToggleSidebar && <button type="button" data-no-drag onClick={onToggleSidebar} className="drag-exclude inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={isSidebarCollapsed ? t("titleBar.expandSidebar", "展开侧边栏") : t("titleBar.collapseSidebar", "收起侧边栏")} aria-label={isSidebarCollapsed ? t("titleBar.expandSidebar", "展开侧边栏") : t("titleBar.collapseSidebar", "收起侧边栏")}>
            <PanelLeft className="h-3.5 w-3.5" />
          </button>}
        <button type="button" data-no-drag onClick={onOpenAboutModal} className={cn("flex items-center gap-2 px-1 py-0.5 -ml-1 select-none drag-exclude rounded-md transition-colors", onOpenAboutModal && "cursor-pointer hover:bg-muted/60 active:scale-95")} title={t("titleBar.about", "关于 TunnelFlow")}>
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-xs font-bold text-[10px]">TF</div>
          <span className="font-semibold text-xs tracking-tight text-foreground truncate">TunnelFlow</span>
          <span className="rounded-full bg-muted/80 px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground border border-border/50">v{appVersion}</span>
        </button>

        {connectedCount > 0 && <div className="hidden sm:flex items-center gap-1.5 ml-2 rounded-full bg-emerald-100 dark:bg-emerald-900/30 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
            <span>{connectedCount} {t("status.connected", "已连接")}</span>
          </div>}

        {connectingCount > 0 && <div className="hidden sm:flex items-center gap-1.5 ml-2 rounded-full bg-amber-100 dark:bg-amber-900/30 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-clay-breathe" />
            <span>{connectingCount} {t("status.connecting", "连接中...")}</span>
          </div>}
      </div>

      {/* Center Slot: Draggable Middle with Optional Active Tunnel Indicator */}
      <div data-tauri-drag-region className="flex-1 h-full flex items-center justify-center px-4 overflow-hidden cursor-default">
        {activeTunnelName && <span className="text-[11px] text-muted-foreground/75 font-medium truncate max-w-xs pointer-events-none select-none">
            {activeTunnelName}
          </span>}
      </div>

      {/* Right Slot: Quick Actions & Window Controls */}
      <div className="flex items-center h-full">
        {/* Quick Action Icons */}
        <div className="flex items-center gap-1 mr-1.5">

          


          {onViewModeChange && windowMode !== "mini" && <div className="flex items-center bg-muted/50 rounded-md p-0.5 border border-border/40 mr-2" data-no-drag>
              <button type="button" onClick={() => onViewModeChange("visual")} className={`flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded transition-colors ${viewMode === "visual" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <SlidersHorizontal className="h-3 w-3" />{t("common.visual", "可视化")}</button>
              <button type="button" onClick={() => onViewModeChange("source")} className={`flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded transition-colors ${viewMode === "source" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <Code2 className="h-3 w-3" />{t("common.source", "源码")}</button>
            </div>}

          {windowMode === "full" && onSwitchMode && (
            <button
              type="button"
              data-no-drag
              onClick={onSwitchMode}
              className="drag-exclude inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer border border-border/40 mr-2"
              title={t("common.miniMode", "Mini 模式")}
              aria-label={t("common.miniMode", "Mini 模式")}
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          )}



          {windowMode !== "mini" && onOpenKeysModal && <button type="button" data-no-drag onClick={onOpenKeysModal} className="drag-exclude inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={t("titleBar.sshKeys", "SSH 密钥管理")} aria-label={t("titleBar.sshKeys", "SSH 密钥管理")}>
              <Shield className="h-3.5 w-3.5" />
            </button>}




          <button type="button" data-no-drag onClick={onOpenAboutModal} className="drag-exclude inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={t("titleBar.about", "关于 TunnelFlow")} aria-label={t("titleBar.about", "关于 TunnelFlow")}>
            <Info className="h-3.5 w-3.5" />
          </button>
          <button type="button" data-no-drag onClick={toggleSound} className="drag-exclude inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={soundEnabled ? t("titleBar.muteSound", "静音提示音") : t("titleBar.enableSound", "开启提示音")} aria-label={t("titleBar.toggleSound", "切换提示音")}>
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button type="button" data-no-drag onClick={onToggleTheme} className="drag-exclude inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={theme === "dark" ? t("titleBar.switchToLight", "切换为明亮模式") : t("titleBar.switchToDark", "切换为暗色模式")} aria-label={t("titleBar.toggleTheme", "切换主题")}>
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Windows / Linux Native Window Controls */}
        {showWindowsControls && <div className="flex items-center h-full border-l border-border/50 ml-1">
            <button type="button" data-no-drag onClick={minimizeWindow} className="drag-exclude inline-flex h-full w-10 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={t("titleBar.minimize", "最小化")} aria-label={t("titleBar.minimize", "最小化")}>
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button type="button" data-no-drag onClick={toggleWindowMaximize} className="drag-exclude inline-flex h-full w-10 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer" title={isMaximized ? t("titleBar.restore", "还原") : t("titleBar.maximize", "最大化")} aria-label={isMaximized ? t("titleBar.restore", "还原") : t("titleBar.maximize", "最大化")}>
              {isMaximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
            </button>
            <button type="button" data-no-drag onClick={closeWindow} className="drag-exclude inline-flex h-full w-11 items-center justify-center text-muted-foreground hover:bg-red-600 hover:text-white transition-colors cursor-pointer" title={t("titleBar.close", "关闭")} aria-label={t("titleBar.close", "关闭")}>
              <X className="h-4 w-4" />
            </button>
          </div>}
      </div>
    </header>;
}
