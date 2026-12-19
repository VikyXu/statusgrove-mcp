#!/usr/bin/env node
// Real stdio JSON-RPC smoke test: spawns dist/index.js and talks MCP over stdin/stdout.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(here, "..", "dist", "index.js");
const env = { ...process.env, ...(process.env.SMOKE_BASE_URL ? { STATUSGROVE_BASE_URL: process.env.SMOKE_BASE_URL } : {}) };
const child = spawn(process.execPath, [entry], { stdio: ["pipe", "pipe", "pipe"], env });
let stderr = "";
child.stderr.on("data", (d) => (stderr += d));

const pending = new Map();
let buf = "";
let nonJsonStdout = [];
child.stdout.on("data", (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch {
      nonJsonStdout.push(line);
    }
  }
});

let nextId = 1;
function rpc(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout waiting for " + method)), 30000);
    pending.set(id, (m) => { clearTimeout(t); resolve(m); });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

let failures = 0;
function check(cond, label) {
  console.log((cond ? "PASS " : "FAIL ") + label);
  if (!cond) failures++;
}
function body(res) {
  try { return JSON.parse(res.result.content[0].text); } catch { return null; }
}

const statusPage = process.env.SMOKE_STATUS_PAGE || "demo";

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "0" } });
console.log("initialize ->", JSON.stringify(init));
check(init.jsonrpc === "2.0" && init.result?.serverInfo?.name === "statusgrove-mcp" && !init.error, "initialize returns serverInfo");
notify("notifications/initialized", {});

const list = await rpc("tools/list", {});
const names = (list.result?.tools ?? []).map((t) => t.name);
console.log("tools/list ->", names.join(", "));
for (const n of ["get_statusgrove_setup", "check_statusgrove_service", "get_public_status_page", "list_public_incidents", "check_endpoint_uptime", "check_endpoint_health"]) {
  check(names.includes(n), "tools/list contains " + n);
}
check(!names.some((n) => /^(list|create|update|pause|delete)_(monitors?|incidents?)$/.test(n)), "no fabricated management CRUD tools advertised");

const setup = await rpc("tools/call", { name: "get_statusgrove_setup", arguments: {} });
const setupBody = body(setup);
console.log("get_statusgrove_setup ->", JSON.stringify(setupBody?.statusgroveService));
check(!setup.error && !setup.result?.isError && setupBody?.product === "StatusGrove", "get_statusgrove_setup ok");
check(setupBody?.statusgroveService?.health?.httpStatus === 200, "setup reports live /api/health 200");
{
  const links = Object.values(setupBody?.links ?? {});
  const steps = (setupBody?.howToGetStarted ?? []).join(" ");
  check(links.length >= 10 && links.every((l) => new URL(l).searchParams.get("source") === "statusgrove_mcp"), "setup links all carry source=statusgrove_mcp");
  check(steps.includes("source=statusgrove_mcp") && String(setupBody?.upgradeCta).includes("source=statusgrove_mcp"), "setup steps and upgrade CTA carry source=statusgrove_mcp");
  console.log("setup links ->", JSON.stringify(setupBody?.links));
}

const svc = await rpc("tools/call", { name: "check_statusgrove_service", arguments: {} });
console.log("check_statusgrove_service ->", svc.result?.content?.[0]?.text);
check(body(svc)?.ok === true, "check_statusgrove_service ok");

const page = await rpc("tools/call", { name: "get_public_status_page", arguments: { status_page: statusPage } });
const pageBody = body(page);
console.log("get_public_status_page(" + statusPage + ") ->", JSON.stringify({ isError: page.result?.isError, url: pageBody?.url, overall: pageBody?.overall, components: pageBody?.components?.length, incidents: pageBody?.incidents?.length, error: pageBody?.error }));
if (process.env.SMOKE_EXPECT_PAGE_OK === "1") check(!page.result?.isError && pageBody?.components?.length > 0, "status page parsed with components");
if (process.env.SMOKE_EXPECT_PAGE_OK === "1") check(String(pageBody?.url).includes("source=statusgrove_mcp"), "status page url carries source=statusgrove_mcp");

const missing = await rpc("tools/call", { name: "get_public_status_page", arguments: { status_page: "definitely-not-a-real-slug-xyz" } });
console.log("get_public_status_page(missing) ->", missing.result?.content?.[0]?.text);
check(missing.result?.isError === true && body(missing)?.error === "STATUS_PAGE_NOT_FOUND", "missing status page -> STATUS_PAGE_NOT_FOUND");
check(String(body(missing)?.url).includes("source=statusgrove_mcp"), "missing status page url carries source=statusgrove_mcp");

const inc = await rpc("tools/call", { name: "list_public_incidents", arguments: { status_page: statusPage } });
console.log("list_public_incidents(" + statusPage + ") ->", JSON.stringify({ isError: inc.result?.isError, count: body(inc)?.count, error: body(inc)?.error }));

const up = await rpc("tools/call", { name: "check_endpoint_uptime", arguments: { url: "https://app.statusgrove.com/api/health" } });
console.log("check_endpoint_uptime ->", up.result?.content?.[0]?.text);
check(body(up)?.up === true && body(up)?.httpStatus === 200 && body(up)?.tls?.authorized === true, "check_endpoint_uptime live 200 + valid TLS");
check(String(body(up)?.continuousMonitoring).includes("source=statusgrove_mcp"), "uptime referral CTA carries source=statusgrove_mcp");

const redir = await rpc("tools/call", { name: "check_endpoint_uptime", arguments: { url: "http://statusgrove.com/", check_tls: false } });
const rb = body(redir);
console.log("check_endpoint_uptime(http://statusgrove.com/) ->", JSON.stringify({ up: rb?.up, status: rb?.httpStatus, finalUrl: rb?.finalUrl, redirects: rb?.redirects }));
check(rb?.redirects?.count >= 1, "redirect chain captured");

const priv = await rpc("tools/call", { name: "check_endpoint_uptime", arguments: { url: "http://127.0.0.1:9/" } });
console.log("check_endpoint_uptime(loopback) ->", priv.result?.content?.[0]?.text);
check(priv.result?.isError === true && body(priv)?.error === "PRIVATE_TARGET", "loopback target refused");

const bad = await rpc("tools/call", { name: "no_such_tool", arguments: {} });
console.log("unknown tool ->", JSON.stringify(bad.error ?? bad.result));
check(Boolean(bad.error) || bad.result?.isError === true, "unknown tool returns error");

check(nonJsonStdout.length === 0, "stdout contained only JSON-RPC messages");
if (stderr.trim()) console.log("server stderr:", stderr.trim());
check(!stderr.trim(), "no stderr output");

child.stdin.end();
child.kill();
console.log(failures ? "\nSMOKE FAILED: " + failures + " failure(s)" : "\nSMOKE PASSED");
process.exit(failures ? 1 : 0);
