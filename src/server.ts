import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { VERSION, loadConfig, type Config } from "./config.js";
import { registerTools } from "./tools.js";

export function createServer(config: Config = loadConfig()): McpServer {
  const server = new McpServer(
    { name: "statusgrove-mcp", version: VERSION },
    {
      instructions:
        "StatusGrove MCP server. All tools work without a key: get_statusgrove_setup, check_statusgrove_service, get_public_status_page, list_public_incidents, check_endpoint_uptime (alias check_endpoint_health). StatusGrove has no public management API yet, so monitor/incident CRUD is done in the web console at https://app.statusgrove.com/app.",
    },
  );
  registerTools(server, config);
  return server;
}
