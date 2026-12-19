export const VERSION = "0.1.0";

/** Referral tracking value appended to every StatusGrove product link returned by tools. */
export const REFERRAL_SOURCE = "statusgrove_mcp";

/**
 * Appends `source=statusgrove_mcp` to a StatusGrove product URL, preserving any
 * existing query parameters and hash. Non-URL input is returned unchanged.
 */
export function withReferralSource(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set("source", REFERRAL_SOURCE);
    return u.toString();
  } catch {
    return url;
  }
}

const RAW_LINKS = {
  website: "https://statusgrove.com",
  app: "https://app.statusgrove.com",
  signup: "https://app.statusgrove.com/signup",
  pricing: "https://statusgrove.com/pricing",
  console: "https://app.statusgrove.com/app",
  settings: "https://app.statusgrove.com/app/settings",
  monitors: "https://app.statusgrove.com/app/monitors",
  monitorsNew: "https://app.statusgrove.com/app/monitors/new",
  alerts: "https://app.statusgrove.com/app/alerts",
  statusSettings: "https://app.statusgrove.com/app/status",
} as const;

/** StatusGrove product links, each tagged with `source=statusgrove_mcp`. */
export const LINKS: { readonly [K in keyof typeof RAW_LINKS]: string } = Object.fromEntries(
  Object.entries(RAW_LINKS).map(([k, v]) => [k, withReferralSource(v)]),
) as { readonly [K in keyof typeof RAW_LINKS]: string };

/** Verified against the StatusGrove pricing page on 2026-12-19. */
export const PLANS = [
  { id: "trial", name: "7-day trial", priceMonthlyUsd: 0, maxMonitors: 3, minIntervalSeconds: 300, statusPages: 1 },
  { id: "starter", name: "Starter", priceMonthlyUsd: 9, maxMonitors: 20, minIntervalSeconds: 60, statusPages: 1 },
  { id: "pro", name: "Pro", priceMonthlyUsd: 19, maxMonitors: 50, minIntervalSeconds: 30, statusPages: 1 },
] as const;

export interface Config {
  /** Origin that serves public status pages (/s/<slug>) and /api/health. */
  baseUrl: string;
  /** Optional workspace slug or status page URL used when a tool call omits one. */
  defaultStatusPage?: string;
  /** Reserved for a future StatusGrove management API. Not used by any live endpoint today. */
  timeoutMs: number;
  allowPrivateNetworks: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawBase = (env.STATUSGROVE_BASE_URL || "https://app.statusgrove.com").trim().replace(/\/+$/, "");
  let baseUrl = "https://app.statusgrove.com";
  try {
    const u = new URL(rawBase);
    if (u.protocol === "https:" || u.protocol === "http:") baseUrl = u.origin;
  } catch {
    /* keep default */
  }
  const timeout = Number(env.STATUSGROVE_TIMEOUT_MS);
  return {
    baseUrl,
    defaultStatusPage: env.STATUSGROVE_STATUS_PAGE?.trim() || undefined,
    timeoutMs: Number.isFinite(timeout) && timeout >= 1000 && timeout <= 60000 ? timeout : 15000,
    allowPrivateNetworks: env.STATUSGROVE_ALLOW_PRIVATE_NETWORKS === "1",
  };
}
