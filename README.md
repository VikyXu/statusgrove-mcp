# StatusGrove MCP Server

[![Glama](https://glama.ai/mcp/servers/VikyXu/statusgrove-mcp/badges/score.svg)](https://glama.ai/mcp/servers/VikyXu/statusgrove-mcp)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![MCP](https://img.shields.io/badge/MCP-stdio-6E56CF.svg)](https://modelcontextprotocol.io)


**Quick start / 快速开始 / 日本語 / 한국어:** [中文](#中文快速开始) · [日本語](#日本語クイックスタート) · [한국어](#한국어-빠른-시작)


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
2. "Check whether http://example.com redirects to HTTPS, and show the redirect chain."
3. "Is the StatusGrove service itself healthy right now?"
4. "Read the StatusGrove status page `<your-status-slug>` and tell me if any component is down or degraded."
5. "How do I set up StatusGrove uptime monitoring with email alerts and a public status page, and what does it cost?"

**Launching or deploying a small SaaS?** Use the [launch-day uptime checklist](docs/launch-readiness-checklist.md) to turn a one-off check into a simple release and incident routine.

Optional: set `STATUSGROVE_STATUS_PAGE` to your own status page slug so status page questions work without naming the page (see [Environment variables](#environment-variables)).

---

Use [StatusGrove](https://statusgrove.com/?utm_source=mcp_github_en&utm_medium=github) from AI agents and MCP clients such as Cursor, Claude Desktop, Claude Code and Codex.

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

StatusGrove currently has **no public management API and no workspace API keys**. Monitors, incidents and status page settings are managed in the signed-in console at [app.statusgrove.com/app](https://app.statusgrove.com/app?utm_source=mcp_github_en&utm_medium=github). This server therefore does **not** ship `list_monitors`, `create_monitor`, `update_monitor`, `pause_monitor`, `delete_monitor`, `list_incidents`, `create_incident` or `update_incident`, and never calls invented endpoints.

**Roadmap:** workspace API key CRUD tools (list/create/update/pause/delete monitors, list/create/update incidents) are planned for the StatusGrove `/api/v1` API and will be added to this server once that API is live.

## GPT Actions / REST agents

`openapi.json` is an OpenAPI 3.1 description of the real public StatusGrove HTTP endpoints (`GET /api/health` and `GET /s/{slug}`). The status page returns HTML.

## Pricing

| Plan | Price | Monitors | Check interval |
| --- | --- | --- | --- |
| 7-day trial | $0 | 3 | every 5 minutes |
| Starter | $9 / month | 20 | from every 60 seconds |
| Pro | $19 / month | 50 | from every 30 seconds |

There is no long-term free plan. Start the trial at [app.statusgrove.com/signup](https://app.statusgrove.com/signup?utm_source=mcp_github_en&utm_medium=github) and compare plans at [statusgrove.com/pricing](https://statusgrove.com/pricing?utm_source=mcp_github_en&utm_medium=github).


## 中文快速开始

StatusGrove MCP 是本地运行的开源开发者工具，可在 AI 助手中检查 HTTP 状态、响应延迟、重定向及 TLS 证书有效期。无需注册或 API Key；本地单次检查免费。

1. 安装 Node.js 18.17 或更高版本。
2. 在 Cursor、Claude Desktop、Claude Code 或 Codex 中按上方 Quick Start 配置 `npx -y statusgrove-mcp`。
3. 试着问：“检查 https://example.com 是否在线，并告诉我 HTTPS 证书什么时候到期。”

如果需要后台持续监控、邮件故障告警或一个公开的状态页，可在 [StatusGrove](https://statusgrove.com/?utm_source=mcp_github_zh&utm_medium=github&utm_campaign=localized_quickstart_zh) 试用托管服务。该服务提供 **7 天试用，之后从 $9/月起**，没有永久免费监控套餐。MCP 当前仅支持只读工具，不支持通过 AI 创建、修改或删除监控。

## 日本語クイックスタート

StatusGrove MCP は、AI アシスタントから URL の HTTP ステータス、応答時間、リダイレクト、TLS 証明書の有効期限を調べるためのローカル実行型オープンソースツールです。単発チェックは無料で、アカウント登録や API キーは不要です。

1. Node.js 18.17 以上を用意します。
2. 上記の Quick Start に従って Cursor、Claude Desktop、Claude Code または Codex に `npx -y statusgrove-mcp` を設定します。
3. 「https://example.com は稼働していますか？ TLS 証明書の有効期限も教えてください」と質問してみてください。

継続的な外形監視、障害時のメール通知、公開ステータスページが必要な場合は、[StatusGrove のホスティングサービス](https://statusgrove.com/?utm_source=mcp_github_ja&utm_medium=github&utm_campaign=localized_quickstart_ja) をお試しください。7 日間の試用後は月額 9 米ドルから利用できます。恒久無料プランはありません。現在の MCP は読み取り専用で、監視対象の作成・変更・削除には対応していません。

## 한국어 빠른 시작

StatusGrove MCP는 AI 도구에서 URL의 HTTP 상태 코드, 응답 지연 시간, 리디렉션, TLS 인증서 만료일을 확인할 수 있는 로컬 실행형 오픈 소스 도구입니다. 일회성 점검은 무료이며 회원 가입이나 API 키가 필요하지 않습니다.

1. Node.js 18.17 이상을 준비합니다.
2. 위 Quick Start에 따라 Cursor, Claude Desktop, Claude Code 또는 Codex에 `npx -y statusgrove-mcp`를 설정합니다.
3. “다음 URL의 응답 상태와 TLS 인증서 만료일을 알려 주세요: [https://example.com](https://example.com)”라고 질문하세요.

백그라운드 지속 모니터링, 장애 발생 시 이메일 알림, 공개 상태 페이지가 필요하면 [StatusGrove 호스팅 서비스](https://statusgrove.com/?utm_source=mcp_github_ko&utm_medium=github&utm_campaign=localized_quickstart_ko)를 이용해 보세요. 7일 체험 후 월 9달러부터이며, 영구 무료 요금제는 없습니다. 현재 MCP는 읽기 전용으로 모니터 생성·수정·삭제 기능은 지원하지 않습니다.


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
