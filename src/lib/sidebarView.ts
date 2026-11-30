import { Tunnel, TunnelRuntimeStatus } from "@/types/tunnel";

export type GroupByMode =
  | "custom"
  | "ssh_key"
  | "root_domain"
  | "proxy_jump"
  | "forward_type";

export type SortByMode =
  | "manual"
  | "name_asc"
  | "local_port_asc"
  | "status_priority";

export interface SidebarViewConfig {
  groupBy: GroupByMode;
  sortBy: SortByMode;
  pinActiveForwards: boolean;
  pinRunningOrError: boolean;
}

export const DEFAULT_SIDEBAR_VIEW_CONFIG: SidebarViewConfig = {
  groupBy: "custom",
  sortBy: "manual",
  pinActiveForwards: false,
  pinRunningOrError: false,
};

const STORAGE_KEY = "tunnelflow:sidebar_view_config";

const VALID_GROUP_BY: ReadonlySet<string> = new Set([
  "custom",
  "ssh_key",
  "root_domain",
  "proxy_jump",
  "forward_type",
]);

const VALID_SORT_BY: ReadonlySet<string> = new Set([
  "manual",
  "name_asc",
  "local_port_asc",
  "status_priority",
]);

export function loadSidebarViewConfig(): SidebarViewConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SIDEBAR_VIEW_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SidebarViewConfig>;
    return {
      groupBy:
        typeof parsed.groupBy === "string" && VALID_GROUP_BY.has(parsed.groupBy)
          ? (parsed.groupBy as GroupByMode)
          : DEFAULT_SIDEBAR_VIEW_CONFIG.groupBy,
      sortBy:
        typeof parsed.sortBy === "string" && VALID_SORT_BY.has(parsed.sortBy)
          ? (parsed.sortBy as SortByMode)
          : DEFAULT_SIDEBAR_VIEW_CONFIG.sortBy,
      pinActiveForwards: Boolean(parsed.pinActiveForwards),
      pinRunningOrError: Boolean(parsed.pinRunningOrError),
    };
  } catch {
    return { ...DEFAULT_SIDEBAR_VIEW_CONFIG };
  }
}

export function saveSidebarViewConfig(config: SidebarViewConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Manual drag-and-drop and up/down reordering mutates ~/.ssh/config order,
 * so it is only allowed in default custom-group + manual-sort view.
 */
export function isManualReorderAllowed(config: SidebarViewConfig): boolean {
  return config.groupBy === "custom" && config.sortBy === "manual";
}

export function hasActiveViewModifiers(config: SidebarViewConfig): boolean {
  return (
    config.groupBy !== "custom" ||
    config.sortBy !== "manual" ||
    config.pinActiveForwards ||
    config.pinRunningOrError
  );
}

export interface GroupDescriptor {
  key: string;
  label: string;
  isSystemGroup?: boolean;
}

type TranslateFn = (key: string, defaultValue?: string) => string;

const TWO_PART_TLDS = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "com.cn",
  "net.cn",
  "org.cn",
  "gov.cn",
  "edu.cn",
  "com.hk",
  "com.tw",
  "co.jp",
  "ne.jp",
  "or.jp",
  "com.au",
  "net.au",
  "com.sg",
  "co.kr",
]);

function isIpAddress(host: string): boolean {
  if (!host) return false;
  // IPv4
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  // IPv6
  if (host.includes(":")) return true;
  return false;
}

export function extractSshKeyGroup(
  tunnel: Tunnel,
  t: TranslateFn
): GroupDescriptor {
  const raw = (tunnel.identity_file || "").trim();
  if (!raw) {
    return {
      key: "__DEFAULT_KEY__",
      label: t("sidebarView.groups.defaultKey", "继承默认密钥 (Host *)"),
      isSystemGroup: true,
    };
  }
  const parts = raw.split(/[/\\]+/).filter(Boolean);
  const fileName = parts[parts.length - 1] || raw;
  return {
    key: `key:${fileName}`,
    label: fileName,
  };
}

export function extractRootDomainGroup(
  tunnel: Tunnel,
  t: TranslateFn
): GroupDescriptor {
  const withoutUser = (tunnel.host || "").trim().replace(/^[^@]+@/, "");
  const cleanHost = withoutUser.replace(/^\[|\]$/g, "").trim().toLowerCase();

  if (isIpAddress(cleanHost)) {
    return {
      key: "__IP_DIRECT__",
      label: t("sidebarView.groups.ipDirect", "IP 直连"),
      isSystemGroup: true,
    };
  }

  if (!cleanHost || !cleanHost.includes(".")) {
    return {
      key: "__HOST_ALIAS__",
      label: t("sidebarView.groups.hostAlias", "Host 别名"),
      isSystemGroup: true,
    };
  }

  const labels = cleanHost.split(".").filter(Boolean);
  if (labels.length <= 2) {
    return {
      key: `domain:${cleanHost}`,
      label: cleanHost,
    };
  }

  const lastTwo = `${labels[labels.length - 2]}.${labels[labels.length - 1]}`;
  const rootDomain = TWO_PART_TLDS.has(lastTwo)
    ? labels.slice(-3).join(".")
    : lastTwo;

  return {
    key: `domain:${rootDomain}`,
    label: rootDomain,
  };
}

export function extractProxyJumpGroup(
  tunnel: Tunnel,
  t: TranslateFn
): GroupDescriptor {
  const jump = (tunnel.proxy_jump || "").trim();
  if (!jump || jump.toLowerCase() === "none") {
    return {
      key: "__DIRECT__",
      label: t("sidebarView.groups.direct", "直连"),
      isSystemGroup: true,
    };
  }
  return {
    key: `jump:${jump}`,
    label: jump,
  };
}

export function extractForwardTypeGroup(
  tunnel: Tunnel,
  t: TranslateFn
): GroupDescriptor {
  if (!tunnel.forwards || tunnel.forwards.length === 0) {
    return {
      key: "__HOST_ONLY__",
      label: t("sidebarView.groups.hostOnly", "纯主机"),
      isSystemGroup: true,
    };
  }

  const primary =
    tunnel.forwards.find((f) => f.is_active) ?? tunnel.forwards[0];

  switch (primary.forward) {
    case "dynamic":
      return {
        key: "fwd:dynamic",
        label: t("sidebarView.groups.forwardDynamic", "SOCKS5 (-D)"),
      };
    case "local":
      return {
        key: "fwd:local",
        label: t("sidebarView.groups.forwardLocal", "本地转发 (-L)"),
      };
    case "remote":
    case "reverse_dynamic":
      return {
        key: "fwd:remote",
        label: t("sidebarView.groups.forwardRemote", "远程转发 (-R)"),
      };
    default:
      return {
        key: "__HOST_ONLY__",
        label: t("sidebarView.groups.hostOnly", "纯主机"),
        isSystemGroup: true,
      };
  }
}

export function getSmartGroupDescriptor(
  tunnel: Tunnel,
  groupBy: Exclude<GroupByMode, "custom">,
  t: TranslateFn
): GroupDescriptor {
  switch (groupBy) {
    case "ssh_key":
      return extractSshKeyGroup(tunnel, t);
    case "root_domain":
      return extractRootDomainGroup(tunnel, t);
    case "proxy_jump":
      return extractProxyJumpGroup(tunnel, t);
    case "forward_type":
      return extractForwardTypeGroup(tunnel, t);
  }
}

function getStatusRank(
  tunnelId: string,
  runtimeStatus: Record<string, TunnelRuntimeStatus>
): number {
  const state = runtimeStatus[tunnelId]?.state?.toLowerCase() || "disconnected";
  switch (state) {
    case "connected":
      return 0;
    case "connecting":
      return 1;
    case "error":
      return 2;
    default:
      return 3;
  }
}

function getLowestLocalPort(tunnel: Tunnel): number {
  const active = tunnel.forwards.filter((f) => f.is_active);
  const candidates = active.length > 0 ? active : tunnel.forwards;
  if (candidates.length === 0) return Number.MAX_SAFE_INTEGER;
  return Math.min(...candidates.map((f) => f.port));
}

export function sortTunnels(
  items: Tunnel[],
  sortBy: SortByMode,
  runtimeStatus: Record<string, TunnelRuntimeStatus>
): Tunnel[] {
  if (sortBy === "manual") return items;

  const copy = [...items];
  copy.sort((a, b) => {
    if (sortBy === "name_asc") {
      return a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    }
    if (sortBy === "local_port_asc") {
      const portDiff = getLowestLocalPort(a) - getLowestLocalPort(b);
      if (portDiff !== 0) return portDiff;
      return a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    }
    if (sortBy === "status_priority") {
      const rankDiff =
        getStatusRank(a.id, runtimeStatus) - getStatusRank(b.id, runtimeStatus);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    }
    return 0;
  });
  return copy;
}

export function isTunnelPinned(
  tunnel: Tunnel,
  config: SidebarViewConfig,
  runtimeStatus: Record<string, TunnelRuntimeStatus>
): boolean {
  if (
    config.pinActiveForwards &&
    tunnel.forwards.some((f) => f.is_active)
  ) {
    return true;
  }
  if (config.pinRunningOrError) {
    const state = runtimeStatus[tunnel.id]?.state?.toLowerCase();
    if (
      state === "connected" ||
      state === "connecting" ||
      state === "error"
    ) {
      return true;
    }
  }
  return false;
}
