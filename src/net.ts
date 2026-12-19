import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const USER_AGENT = "statusgrove-mcp/0.1.0 (+https://statusgrove.com)";

export class HttpError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = "HttpError";
  }
}

function ipv4Private(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n))) return true;
  const [a, b] = p;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && p[2] === 0) ||
    (a === 198 && (b === 18 || b === 19) && process.env.STATUSGROVE_BLOCK_BENCHMARK_RANGE === "1") ||
    a >= 224
  );
}

export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return ipv4Private(ip);
  if (kind === 6) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return ipv4Private(mapped[1]);
    return v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  return true;
}

/** Rejects non-HTTP(S) URLs, embedded credentials, and (unless allowed) hosts that resolve to private/loopback addresses. */
export async function assertPublicHttpUrl(raw: string, allowPrivate: boolean): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(`"${raw}" is not a valid absolute URL. Include the scheme, e.g. https://example.com.`, "INVALID_URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HttpError(`Only http:// and https:// URLs are supported (got ${url.protocol}).`, "UNSUPPORTED_SCHEME");
  }
  if (url.username || url.password) {
    throw new HttpError("URLs with embedded credentials are not allowed.", "CREDENTIALS_IN_URL");
  }
  if (!allowPrivate) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
      throw new HttpError(`Refusing to probe local host "${host}". Set STATUSGROVE_ALLOW_PRIVATE_NETWORKS=1 to allow private targets.`, "PRIVATE_TARGET");
    }
    let addrs: { address: string }[];
    try {
      addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    } catch {
      throw new HttpError(`DNS lookup failed for "${host}".`, "DNS_FAILED");
    }
    if (addrs.some((a) => isPrivateAddress(a.address))) {
      throw new HttpError(`"${host}" resolves to a private or loopback address. Set STATUSGROVE_ALLOW_PRIVATE_NETWORKS=1 to allow private targets.`, "PRIVATE_TARGET");
    }
  }
  return url;
}

export interface TimedResponse {
  response: Response;
  ttfbMs: number;
  totalMs: number;
  finalUrl: string;
  redirects: number;
  redirectChain: { url: string; status: number; location: string }[];
}

/** fetch() with a timeout that follows redirects manually so every hop is re-validated. */
export async function timedFetch(
  url: URL,
  init: { method?: string; headers?: Record<string, string>; timeoutMs: number; allowPrivate: boolean; maxRedirects?: number },
): Promise<TimedResponse> {
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs);
  let current = url;
  let redirects = 0;
  const maxRedirects = init.maxRedirects ?? 5;
  const redirectChain: { url: string; status: number; location: string }[] = [];
  try {
    for (;;) {
      const response = await fetch(current, {
        method: init.method ?? "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": USER_AGENT, ...(init.headers ?? {}) },
      });
      const location = response.headers.get("location");
      if ([301, 302, 303, 307, 308].includes(response.status) && location) {
        await response.body?.cancel().catch(() => undefined);
        if (redirects >= maxRedirects) throw new HttpError(`Too many redirects (> ${maxRedirects}).`, "TOO_MANY_REDIRECTS");
        redirects += 1;
        redirectChain.push({ url: current.toString(), status: response.status, location: new URL(location, current).toString() });
        current = await assertPublicHttpUrl(new URL(location, current).toString(), init.allowPrivate);
        continue;
      }
      const ttfbMs = performance.now() - start;
      return { response, ttfbMs, totalMs: ttfbMs, finalUrl: current.toString(), redirects, redirectChain };
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if ((err as Error)?.name === "AbortError") {
      throw new HttpError(`Request timed out after ${init.timeoutMs} ms.`, "TIMEOUT");
    }
    const cause = (err as { cause?: { code?: string } })?.cause?.code;
    throw new HttpError(`Request failed${cause ? ` (${cause})` : ""}: ${(err as Error).message}`, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}
