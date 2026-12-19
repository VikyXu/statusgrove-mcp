import { z } from "zod";
import { connect as tlsConnect } from "node:tls";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { LINKS, PLANS, VERSION, withReferralSource, type Config } from "./config.js";
import { HttpError, assertPublicHttpUrl, timedFetch } from "./net.js";
import { looksLikeStatusPage, parseStatusPage, resolveStatusPage } from "./statuspage.js";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function fail(data: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError: true };
}

function errInfo(e: unknown): Record<string, unknown> {
  if (e instanceof HttpError) return { error: e.code, message: e.message };
  return { error: "ERROR", message: e instanceof Error ? e.message : String(e) };
}

export const MANAGEMENT_API_STATUS = {
  available: false,
  reason:
    "StatusGrove does not currently offer a public management API or workspace API keys. Monitors, incidents and status page settings are managed in the signed-in web console.",
  roadmap:
    "Workspace API key CRUD tools (list_monitors, create_monitor, update_monitor, pause_monitor, delete_monitor, list_incidents, create_incident, update_incident) are planned for a future StatusGrove /api/v1 and are intentionally not shipped until that API exists.",
  verifiedAgainst: "StatusGrove source commit 7081a67 and live https://app.statusgrove.com (2026-12-19)",
} as const;

function isLocalBase(baseUrl: string): boolean {
  try {
    const h = new URL(baseUrl).hostname;
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
  } catch {
    return false;
  }
}

async function fetchStatusPage(input: string, config: Config) {
  const resolved = resolveStatusPage(input, config.baseUrl);
  const allowPrivate = config.allowPrivateNetworks || isLocalBase(config.baseUrl);
  const url = await assertPublicHttpUrl(resolved.url, allowPrivate);
  const res = await timedFetch(url, {
    timeoutMs: config.timeoutMs,
    allowPrivate,
    headers: { accept: "text/html", cookie: "pk_locale=en" },
  });
  const html = await res.response.text();
  return { resolved, res, html };
}

async function inspectTls(url: URL, timeoutMs: number): Promise<Record<string, unknown>> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const port = url.port ? Number(url.port) : 443;
  return new Promise((resolve) => {
    const socket = tlsConnect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
      const cert = socket.getPeerCertificate();
      const validTo = cert?.valid_to ? new Date(cert.valid_to) : null;
      resolve({
        authorized: socket.authorized,
        authorizationError: socket.authorized ? null : String(socket.authorizationError ?? "unknown"),
        protocol: socket.getProtocol(),
        subject: cert?.subject?.CN ?? null,
        issuer: cert?.issuer ? [cert.issuer.O, cert.issuer.CN].filter(Boolean).join(" / ") || null : null,
        validFrom: cert?.valid_from ?? null,
        validTo: cert?.valid_to ?? null,
        daysUntilExpiry:
          validTo && !Number.isNaN(validTo.getTime()) ? Math.floor((validTo.getTime() - Date.now()) / 86_400_000) : null,
      });
      socket.end();
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve({ error: "TLS handshake timed out" });
    });
    socket.once("error", (e) => resolve({ error: e.message }));
  });
}

const statusPageArg = z
  .string()
  .min(1)
  .optional()
  .describe(
    "StatusGrove status page slug (e.g. 'acme'), path ('/s/acme') or full URL ('https://app.statusgrove.com/s/acme'). Optional if STATUSGROVE_STATUS_PAGE is set.",
  );

export function registerTools(server: McpServer, config: Config): void {
  server.registerTool(
    "get_statusgrove_setup",
    {
      title: "Get StatusGrove setup & capabilities",
      description:
        "No key needed. Explains what this StatusGrove MCP server can do today, which StatusGrove endpoints are live, how to sign up and create monitors and a public status page, and StatusGrove pricing (7-day trial, Starter $9/mo, Pro $19/mo).",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      let service: unknown;
      try {
        const r = await timedFetch(new URL(config.baseUrl + "/api/health"), {
          timeoutMs: config.timeoutMs,
          allowPrivate: true,
          headers: { accept: "application/json" },
        });
        service = { httpStatus: r.response.status, body: await r.response.json().catch(() => null), latencyMs: Math.round(r.ttfbMs) };
      } catch (e) {
        service = errInfo(e);
      }
      return ok({
        product: "StatusGrove",
        summary: "Hosted uptime monitoring, email alerts, incident updates and a public status page, powered by open-source Uptime Kuma.",
        mcpServer: { name: "statusgrove-mcp", version: VERSION },
        statusgroveService: { baseUrl: config.baseUrl, healthEndpoint: config.baseUrl + "/api/health", health: service },
        availableTools: {
          get_statusgrove_setup: "This guide (no key).",
          check_statusgrove_service: "Live GET /api/health on StatusGrove (no key).",
          get_public_status_page: "Reads a published public status page at /s/<slug>: overall status, components, 30-day uptime, incidents (no key).",
          list_public_incidents: "Incident timeline from a published public status page (no key).",
          check_endpoint_uptime: "One-off HTTP status, latency, redirect and TLS certificate check for any public URL (no key).",
          check_endpoint_health: "Alias of check_endpoint_uptime.",
        },
        managementApi: MANAGEMENT_API_STATUS,
        defaultStatusPage: config.defaultStatusPage ?? null,
        howToGetStarted: [
          "1. Create an account and start the 7-day trial: " + LINKS.signup,
          "2. Add HTTP(S) monitors: " + LINKS.monitorsNew,
          "3. Set the alert email: " + LINKS.alerts,
          "4. Find or change your public status page address (/s/<slug>) and post incidents: " + LINKS.statusSettings,
          "5. Pass that slug or URL to get_public_status_page.",
        ],
        links: LINKS,
        plans: PLANS,
        pricingNote:
          "New accounts get a 7-day trial (3 monitors, checks every 5 minutes). There is no long-term free plan. Starter is $9/month (20 monitors, every 60 seconds) and Pro is $19/month (50 monitors, every 30 seconds).",
        upgradeCta: "Upgrade to StatusGrove Pro: " + LINKS.pricing,
      });
    },
  );

  server.registerTool(
    "check_statusgrove_service",
    {
      title: "Check StatusGrove service health",
      description: "No key needed. Calls the public StatusGrove health endpoint (GET /api/health) and reports HTTP status, latency and response body.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      const endpoint = config.baseUrl + "/api/health";
      try {
        const r = await timedFetch(new URL(endpoint), { timeoutMs: config.timeoutMs, allowPrivate: true, headers: { accept: "application/json" } });
        const body = await r.response.json().catch(() => null);
        const healthy = r.response.status === 200 && (body as { ok?: boolean } | null)?.ok === true;
        return ok({ ok: healthy, endpoint, httpStatus: r.response.status, latencyMs: Math.round(r.ttfbMs), body });
      } catch (e) {
        return fail({ ok: false, endpoint, ...errInfo(e) });
      }
    },
  );

  server.registerTool(
    "get_public_status_page",
    {
      title: "Read a public StatusGrove status page",
      description:
        "No key needed. Reads any published StatusGrove public status page (https://app.statusgrove.com/s/<slug>) and returns the overall status, each component with its current status and 30-day uptime, and the incident timeline.",
      inputSchema: { status_page: statusPageArg },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ status_page }) => {
      const input = status_page ?? config.defaultStatusPage;
      if (!input) {
        return fail({ ok: false, error: "MISSING_STATUS_PAGE", message: "Provide status_page (slug or URL). Find your public status page address at " + LINKS.statusSettings + "." });
      }
      try {
        const { resolved, res, html } = await fetchStatusPage(input, config);
        if (res.response.status === 404) {
          return fail({
            ok: false,
            error: "STATUS_PAGE_NOT_FOUND",
            url: withReferralSource(resolved.url),
            message: "No published StatusGrove status page at " + withReferralSource(resolved.url) + ". Check the slug, and make sure the workspace is active.",
          });
        }
        if (res.response.status !== 200 || !looksLikeStatusPage(html)) {
          return fail({ ok: false, error: "UNEXPECTED_RESPONSE", url: withReferralSource(resolved.url), httpStatus: res.response.status, message: "The response was not a StatusGrove status page." });
        }
        const summary = parseStatusPage(html);
        return ok({ ok: true, slug: resolved.slug, url: withReferralSource(resolved.url), fetchedAt: new Date().toISOString(), latencyMs: Math.round(res.ttfbMs), ...summary });
      } catch (e) {
        return fail({ ok: false, ...errInfo(e) });
      }
    },
  );

  server.registerTool(
    "list_public_incidents",
    {
      title: "List incidents on a public status page",
      description: "No key needed. Returns the incident timeline (title and staged updates) shown on a published StatusGrove public status page.",
      inputSchema: {
        status_page: statusPageArg,
        include_resolved: z.boolean().optional().describe("Include incidents whose latest update is Resolved. Default true."),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ status_page, include_resolved }) => {
      const input = status_page ?? config.defaultStatusPage;
      if (!input) return fail({ ok: false, error: "MISSING_STATUS_PAGE", message: "Provide status_page (slug or URL). Find it at " + LINKS.statusSettings + "." });
      try {
        const { resolved, res, html } = await fetchStatusPage(input, config);
        if (res.response.status === 404) return fail({ ok: false, error: "STATUS_PAGE_NOT_FOUND", url: withReferralSource(resolved.url) });
        if (res.response.status !== 200 || !looksLikeStatusPage(html)) return fail({ ok: false, error: "UNEXPECTED_RESPONSE", url: withReferralSource(resolved.url), httpStatus: res.response.status });
        const summary = parseStatusPage(html);
        const incidents = summary.incidents
          .map((i) => ({ ...i, latestStage: i.updates.at(-1)?.stage ?? null }))
          .filter((i) => include_resolved !== false || !/^(resolved|已恢复|已解决)$/i.test(i.latestStage ?? ""));
        return ok({ ok: true, slug: resolved.slug, url: withReferralSource(resolved.url), page: summary.name, overall: summary.overall, count: incidents.length, incidents });
      } catch (e) {
        return fail({ ok: false, ...errInfo(e) });
      }
    },
  );

  const uptimeSchema = {
    url: z.string().min(1).describe("Absolute http(s) URL to check, e.g. https://example.com/health"),
    method: z.enum(["GET", "HEAD"]).optional().describe("HTTP method. Default GET."),
    expected_status: z.number().int().min(100).max(599).optional().describe("Expected HTTP status. Default: any 2xx or 3xx counts as up."),
    timeout_ms: z.number().int().min(500).max(60000).optional().describe("Timeout in milliseconds. Default 15000."),
    check_tls: z.boolean().optional().describe("Inspect the TLS certificate for https URLs (validity, issuer, days until expiry). Default true."),
  };

  const uptimeHandler = async ({ url, method, expected_status, timeout_ms, check_tls }: {
    url: string; method?: "GET" | "HEAD"; expected_status?: number; timeout_ms?: number; check_tls?: boolean;
  }): Promise<ToolResult> => {
    const timeoutMs = timeout_ms ?? config.timeoutMs;
    let target: URL;
    try {
      target = await assertPublicHttpUrl(url, config.allowPrivateNetworks);
    } catch (e) {
      return fail({ ok: false, url, up: false, checkedAt: new Date().toISOString(), ...errInfo(e) });
    }
    const tlsPromise = target.protocol === "https:" && check_tls !== false ? inspectTls(target, timeoutMs) : Promise.resolve(null);
    let http: Record<string, unknown>;
    let up = false;
    try {
      const started = performance.now();
      const r = await timedFetch(target, { method: method ?? "GET", timeoutMs, allowPrivate: config.allowPrivateNetworks });
      const ttfbMs = Math.round(r.ttfbMs);
      const buf = await r.response.arrayBuffer().catch(() => new ArrayBuffer(0));
      const totalMs = Math.round(performance.now() - started);
      const status = r.response.status;
      up = expected_status ? status === expected_status : status >= 200 && status < 400;
      http = {
        finalUrl: r.finalUrl,
        httpStatus: status,
        statusText: r.response.statusText,
        expectedStatus: expected_status ?? "2xx/3xx",
        latencyMs: { ttfb: ttfbMs, total: totalMs },
        redirects: { count: r.redirects, chain: r.redirectChain },
        contentType: r.response.headers.get("content-type"),
        bytes: buf.byteLength,
        server: r.response.headers.get("server"),
      };
    } catch (e) {
      http = errInfo(e);
    }
    const tls = await tlsPromise;
    return ok({
      ok: true,
      url: target.toString(),
      up,
      ...http,
      tls,
      checkedAt: new Date().toISOString(),
      checkedFrom: "the machine running this MCP server",
      continuousMonitoring: "This is a one-off check. For 24/7 monitoring, email alerts and a public status page, add this URL as a StatusGrove monitor: " + LINKS.signup,
    });
  };

  server.registerTool(
    "check_endpoint_uptime",
    {
      title: "Check URL uptime, latency, redirects & TLS",
      description:
        "No key needed. Checks whether an http(s) URL is reachable from this machine: HTTP status, latency (time to first byte and total), redirect chain, and TLS certificate validity/expiry. One-off check, not continuous monitoring; for 24/7 checks and alerts use StatusGrove monitors.",
      inputSchema: uptimeSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    uptimeHandler,
  );

  server.registerTool(
    "check_endpoint_health",
    {
      title: "Check URL health (alias of check_endpoint_uptime)",
      description: "Alias of check_endpoint_uptime. No key needed. One-off HTTP status, latency, redirect and TLS check for an http(s) URL.",
      inputSchema: uptimeSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    uptimeHandler,
  );
}
