/**
 * Parser for StatusGrove public status pages (GET /s/<slug>, server-rendered HTML).
 * StatusGrove does not publish a JSON endpoint for status pages, so the summary is
 * extracted from the HTML. Selectors were verified against StatusGrove source 7081a67.
 */

export type ComponentStatus = "operational" | "degraded" | "down" | "maintenance" | "pending" | "unknown";

export interface StatusComponent {
  name: string;
  url: string | null;
  status: ComponentStatus;
  statusLabel: string | null;
  uptime30d: string | null;
  history30d: { up: number; down: number; degraded: number; maintenance: number; empty: number } | null;
}

export interface IncidentUpdate {
  stage: string | null;
  message: string | null;
  time: string | null;
}

export interface StatusIncident {
  title: string;
  updates: IncidentUpdate[];
}

export interface StatusPageSummary {
  name: string | null;
  locale: string | null;
  overall: string;
  overallLabel: string | null;
  overallDetail: string | null;
  isDemo: boolean;
  components: StatusComponent[];
  incidents: StatusIncident[];
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

function text(html: string | undefined): string | null {
  if (html == null) return null;
  const t = decodeEntities(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  return t.length ? t : null;
}

function stripNonContent(html: string): string {
  return html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<style\b[\s\S]*?<\/style>/gi, "");
}

function componentStatus(colorClass: string, label: string | null): ComponentStatus {
  if (/\btext-success\b/.test(colorClass)) return "operational";
  if (/\btext-danger\b/.test(colorClass)) return "down";
  if (/\btext-warning\b/.test(colorClass)) return "degraded";
  if (label && /maintenance|维护/i.test(label)) return "maintenance";
  if (/\btext-muted-foreground\b/.test(colorClass)) return "pending";
  return "unknown";
}

function history(article: string): StatusComponent["history30d"] {
  const bar = article.match(/aria-label="Last 30 days"[^>]*>([\s\S]*?)<\/div>/) || article.match(/<div class="flex w-full gap-px h-2"[^>]*>([\s\S]*?)<\/div>/);
  if (!bar) return null;
  const counts = { up: 0, down: 0, degraded: 0, maintenance: 0, empty: 0 };
  for (const m of bar[1].matchAll(/<span class="([^"]*)"/g)) {
    const c = m[1];
    if (/\bbg-success\b/.test(c)) counts.up++;
    else if (/\bbg-danger\b/.test(c)) counts.down++;
    else if (/\bbg-warning\b/.test(c)) counts.degraded++;
    else if (/maintenance/.test(c)) counts.maintenance++;
    else counts.empty++;
  }
  return counts;
}

export function looksLikeStatusPage(html: string): boolean {
  return /class="status-banner[^"]*"/.test(html) && /Powered by StatusGrove|由 StatusGrove 提供/.test(html);
}

export function parseStatusPage(rawHtml: string): StatusPageSummary {
  const html = stripNonContent(rawHtml);
  const lang = rawHtml.match(/<html[^>]*\blang="([^"]+)"/)?.[1] ?? null;
  const name = text(html.match(/<p class="truncate text-sm font-semibold">([\s\S]*?)<\/p>/)?.[1]);

  const banner = html.match(/<div class="status-banner[^"]*"[^>]*data-tone="([^"]+)"[^>]*>([\s\S]*?)<main\b/);
  const overall = banner?.[1] ?? "unknown";
  const bannerPs = banner ? [...banner[2].matchAll(/<p class="([^"]*)">([\s\S]*?)<\/p>/g)] : [];
  const overallLabel = bannerPs[0] ? text(bannerPs[0][2]) : null;
  const overallDetail = bannerPs[1] ? text(bannerPs[1][2]) : null;
  const isDemo = /Private demo\. Not a live customer site|私有演示|私人演示/.test(html);

  const components: StatusComponent[] = [];
  for (const m of html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g)) {
    const a = m[1];
    const cname = text(a.match(/<h3 class="font-medium">([\s\S]*?)<\/h3>/)?.[1]);
    if (!cname) continue;
    const url = text(a.match(/<p class="truncate text-xs text-muted-foreground">([\s\S]*?)<\/p>/)?.[1]);
    const st = a.match(/<span class="inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap ([^"]*)">\s*(?:<span class="status-dot"[^>]*><\/span>)?([^<]*)<\/span>/);
    const colorClass = st?.[1] ?? "";
    const label = text(st?.[2]);
    const uptime = text(a.match(/<span class="nums text-xs text-muted-foreground">([\s\S]*?)<\/span>/)?.[1]);
    components.push({ name: cname, url, status: componentStatus(colorClass, label), statusLabel: label, uptime30d: uptime, history30d: history(a) });
  }

  const incidents: StatusIncident[] = [];
  const incStart = html.search(/<h2 class="mt-12[^"]*"[^>]*>/);
  if (incStart >= 0) {
    const section = html.slice(incStart);
    for (const m of section.matchAll(/<li class="hover-card[^"]*">([\s\S]*?)<\/ol>\s*<\/li>/g)) {
      const block = m[1];
      const title = text(block.match(/<h3 class="font-medium">([\s\S]*?)<\/h3>/)?.[1]) ?? "";
      const updates: IncidentUpdate[] = [];
      for (const u of block.matchAll(/<li>\s*<p class="flex items-center gap-2 text-sm font-medium">([\s\S]*?)<\/p>\s*<p class="text-sm text-muted-foreground">([\s\S]*?)<\/p>\s*<p class="text-xs text-muted-foreground">([\s\S]*?)<\/p>/g)) {
        updates.push({ stage: text(u[1]), message: text(u[2]), time: text(u[3]) });
      }
      incidents.push({ title, updates });
    }
  }

  return { name, locale: lang, overall, overallLabel, overallDetail, isDemo, components, incidents };
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface ResolvedStatusPage {
  slug: string;
  url: string;
}

/** Accepts a slug ("acme"), a path ("/s/acme") or a full status page URL. */
export function resolveStatusPage(input: string, baseUrl: string): ResolvedStatusPage {
  const value = input.trim();
  if (!value) throw new Error("Status page is empty.");
  let slug: string | null = null;
  let origin = baseUrl;
  if (/^https?:\/\//i.test(value)) {
    const u = new URL(value);
    const m = u.pathname.match(/^\/s\/([^/]+)\/?$/);
    if (!m) throw new Error(`"${value}" is not a StatusGrove status page URL. Expected https://statusgrove.com/s/<slug>.`);
    slug = decodeURIComponent(m[1]);
    origin = u.origin;
  } else {
    const m = value.match(/^(?:\/?s\/)?([^/?#]+)\/?$/);
    slug = m ? m[1] : null;
  }
  if (!slug || !SLUG_RE.test(slug)) {
    throw new Error(`"${input}" is not a valid StatusGrove status page slug (lowercase letters, digits and hyphens).`);
  }
  return { slug, url: `${origin}/s/${slug}` };
}
