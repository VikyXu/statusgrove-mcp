#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";
import { VERSION } from "./config.js";

async function main(): Promise<void> {
  const arg = process.argv[2];
  if (arg === "--version" || arg === "-v") {
    process.stdout.write(`statusgrove-mcp ${VERSION}\n`);
    return;
  }
  if (arg === "--help" || arg === "-h") {
    process.stdout.write(
      [
        "statusgrove-mcp — StatusGrove MCP server (stdio)",
        "",
        "Usage: npx -y @statusgrove/mcp-server",
        "",
        "Environment:",
        "  STATUSGROVE_STATUS_PAGE             Default status page slug or URL (optional)",
        "  STATUSGROVE_BASE_URL                Default https://app.statusgrove.com",
        "  STATUSGROVE_TIMEOUT_MS              Request timeout, default 15000",
        "  STATUSGROVE_ALLOW_PRIVATE_NETWORKS  Set to 1 to allow probing private/loopback URLs",
        "",
      ].join("\n"),
    );
    return;
  }
  const server = createServer();
  await server.connect(new StdioServerTransport());
}

main().catch((err) => {
  console.error("statusgrove-mcp failed to start:", err);
  process.exit(1);
});
