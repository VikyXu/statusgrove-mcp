import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Serves the saved demo status page fixture so the status-page tools can be exercised end to end.
const here = path.dirname(fileURLToPath(import.meta.url));
const demo = readFileSync(path.join(here, "..", "test", "fixtures", "status-page-demo-en.html"));
const notFound = readFileSync(path.join(here, "..", "test", "fixtures", "status-page-404.html"));
const server = createServer((req, res) => {
  const p = new URL(req.url, "http://x").pathname;
  if (p === "/api/health") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, service: "statusgrove" })); return; }
  if (p === "/s/demo") { res.writeHead(200, { "content-type": "text/html" }); res.end(demo); return; }
  res.writeHead(404, { "content-type": "text/html" }); res.end(notFound);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port;
const code = await new Promise((resolve) => {
  const child = spawn(process.execPath, [path.join(here, "smoke.mjs")], {
    stdio: "inherit",
    env: { ...process.env, SMOKE_BASE_URL: base, SMOKE_STATUS_PAGE: "demo", SMOKE_EXPECT_PAGE_OK: "1" },
  });
  child.on("exit", (c) => resolve(c ?? 1));
});
server.close();
process.exit(code);
