# StatusGrove MCP Server

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-vikyxu-statusgrove-mcp-adc3e8a9/badge.svg)](https://www.tensorblock.co/mcp/servers/github-vikyxu-statusgrove-mcp-adc3e8a9)

[![Glama](https://glama.ai/mcp/servers/VikyXu/statusgrove-mcp/badges/score.svg)](https://glama.ai/mcp/servers/VikyXu/statusgrove-mcp)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![MCP](https://img.shields.io/badge/MCP-stdio-6E56CF.svg)](https://modelcontextprotocol.io)

## ⚡ 10-second Quick Start

**No API key, no sign-up.** Requires Node.js 18.17 or newer. Paste one config, restart the client, and ask.

### Cursor

Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global), then enable **statusgrove** under Cursor Settings → MCP:

```json
{
  "mcpServers": {
    "statusgrove": {
      "command": "npx",
      "args": ["-y", "statusgrove-mcp"]
    }
  }
}
```

### Claude Desktop

Add to `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`, Windows: `%APPDATA%\Claude\claude_desktop_config.json`), then fully quit and reopen Claude:

```json
{
  "mcpServers": {
    "statusgrove": {
      "command": "npx",
      "args": ["-y", "statusgrove-mcp"]
    }
  }
}
```

### Claude Code

```bash
claude mcp add statusgrove -- npx -y statusgrove-mcp
```

### Codex

Add to `~/.codex/config.toml`, then start a new Codex session:

```toml
[mcp_servers.statusgrove]
command = "npx"
args = ["-y", "statusgrove-mcp"]
```

> **Published on npm & the Official MCP Registry:** `statusgrove-mcp` is live on npm — run directly with `npx -y statusgrove-mcp@latest` (or `npx -y statusgrove-mcp`). To run from a local checkout instead, build from source (`npm install && npm run build`) and point your client to `node /absolute/path/to/statusgrove-mcp/dist/index.js`.

### 5 things to ask right away

1. "Is https://example.com up right now? How fast does it respond and when does its HTTPS certificate expire?"
2. "Check whether https://makeaisong.ai redirects from http to https, and show me the redirect chain."
3. "Is the StatusGrove service itself healthy right now?"
4. "Read the StatusGrove status page `<your-status-slug>` and tell me if any component is down or degraded."
5. "How do I set up StatusGrove uptime monitoring with email alerts and a public status page, and what does it cost?"

Optional: set `STATUSGROVE_STATUS_PAGE` to your own status page slug so status page questions work without naming the page (see [Environment variables](#environment-variables)).

---

Use [StatusGrove](https://statusgrove.com?source=statusgrove_mcp) from AI agents and MCP clients such as Cursor, Claude Desktop, Claude Code and Codex.

**StatusGrove** is hosted uptime monitoring with email alerts, incident updates and a public status page, powered by open-source Uptime Kuma. This server lets an agent:

- read any published StatusGrove public status page (overall status, components, 30-day uptime, incident timeline);
- check whether any URL is up, how fast it responds, where it redirects, and whether its TLS certificate is valid;
- check that the StatusGrove service itself is healthy;
- get setup steps, console links and pricing.

**No API key is required.** Every tool in this release is read-only and uses public endpoints.

## Configuration

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `STATUSGROVE_STATUS_PAGE` | unset | Default status page slug or URL when a tool call omits `status_page`. |
| `STATUSGROVE_BASE_URL` | `https://app.statusgrove.com` | Origin serving `/api/health` and `/s/<slug>`. `https://statusgrove.com` serves the same routes. |
| `STATUSGROVE_TIMEOUT_MS` | `15000` | Request timeout (1000–60000). |
| `STATUSGROVE_ALLOW_PRIVATE_NETWORKS` | unset | Set to `1` to let `check_endpoint_uptime` probe localhost/private addresses. |

## Tools

| Tool | Key needed | What it does | Backed by |
| --- | --- | --- | --- |
| `get_statusgrove_setup` | No | Capabilities, live service health, signup/console links, plans and pricing. | `GET /api/health` + static, verified info |
| `check_statusgrove_service` | No | StatusGrove service health and latency. | `GET https://app.statusgrove.com/api/health` |
| `get_public_status_page` | No | Overall status, components (status, 30-day uptime, daily history) and incidents of a published status page. Accepts a slug, `/s/<slug>` or a full URL. | `GET https://app.statusgrove.com/s/<slug>` (HTML) |
| `list_public_incidents` | No | Incident timeline of a published status page, optionally hiding resolved incidents. | `GET https://app.statusgrove.com/s/<slug>` (HTML) |
| `check_endpoint_uptime` | No | One-off check of any public http(s) URL: HTTP status, TTFB/total latency, redirect chain, TLS certificate (issuer, expiry, days left). | Direct request from the machine running the server |
| `check_endpoint_health` | No | Alias of `check_endpoint_uptime`. | same |

Example prompts:

- "Is our status page `acme` showing any incidents?"
- "Check whether https://example.com/health is up and when its TLS certificate expires."
- "How do I set up StatusGrove monitoring?"

### Example output (`get_public_status_page`)

```json
{
  "ok": true,
  "slug": "demo",
  "overall": "operational",
  "overallLabel": "Operational",
  "components": [
    { "name": "Checkout", "url": "https://example.com/checkout", "status": "operational", "uptime30d": "96.8%" }
  ],
  "incidents": [
    { "title": "Checkout was not responding", "updates": [{ "stage": "Resolved", "message": "Checkout is responding again.", "time": "19 Dec, 03:19 UTC" }] }
  ]
}
```

## What StatusGrove exposes today (and what it does not)

Verified against the StatusGrove source (commit `7081a67`) and the live hosts on 2026-12-19:

| Endpoint | Status |
| --- | --- |
| `GET /api/health` | Public. Returns `{"ok":true,"service":"statusgrove"}`. |
| `GET /s/<slug>` | Public status page, server-rendered HTML (no JSON variant). 404 if the slug does not exist or is unpublished. |
| `POST /api/alerts/ingest/<token>` | Internal callback used by the monitoring engine. Not a user API. |
| `/api/v1/*` | **Does not exist** (returns 404). |

StatusGrove currently has **no public management API and no workspace API keys**. Monitors, incidents and status page settings are managed in the signed-in console at [app.statusgrove.com/app](https://app.statusgrove.com/app?source=statusgrove_mcp). This server therefore does **not** ship `list_monitors`, `create_monitor`, `update_monitor`, `pause_monitor`, `delete_monitor`, `list_incidents`, `create_incident` or `update_incident`, and never calls invented endpoints.

**Roadmap:** workspace API key CRUD tools (list/create/update/pause/delete monitors, list/create/update incidents) are planned for the StatusGrove `/api/v1` API and will be added to this server once that API is live.

## GPT Actions / REST agents

`openapi.json` is an OpenAPI 3.1 description of the real public StatusGrove HTTP endpoints (`GET /api/health` and `GET /s/{slug}`). The status page returns HTML.

## Pricing

| Plan | Price | Monitors | Check interval |
| --- | --- | --- | --- |
| 7-day trial | $0 | 3 | every 5 minutes |
| Starter | $9 / month | 20 | from every 60 seconds |
| Pro | $19 / month | 50 | from every 30 seconds |

There is no long-term free plan. Start the trial at [app.statusgrove.com/signup](https://app.statusgrove.com/signup?source=statusgrove_mcp) and compare plans at [statusgrove.com/pricing](https://statusgrove.com/pricing?source=statusgrove_mcp).

## Development

```bash
npm install
npm run build      # tsc -> dist/
npx tsc --noEmit   # type check
npm test           # parser unit tests
npm run smoke      # real stdio JSON-RPC smoke test against live StatusGrove
```

## Security notes

- `check_endpoint_uptime` refuses non-http(s) URLs, URLs with embedded credentials, and hosts that resolve to loopback/private addresses (unless `STATUSGROVE_ALLOW_PRIVATE_NETWORKS=1`). Redirects are followed manually and each hop is re-checked.
- The server stores nothing and sends no credentials.

## License

MIT. See [LICENSE](LICENSE). StatusGrove is an independent hosted service built on open-source Uptime Kuma (MIT) and is not affiliated with Uptime Kuma.
