# Launch-day uptime checklist for a small SaaS

A lightweight checklist for an indie product or a small client-facing team. Use it before announcing a launch, after a deployment, or after fixing an incident. You don't need a paid monitoring account to run the one-off checks below.

## 1. Choose three public URLs that matter

Use URLs you own or are authorized to check. For example:

- Your public homepage, which customers reach first.
- A read-only API health URL that does not require credentials.
- The public status page, if you already have one.

Do not put passwords, tokens, personal information, private URLs, or state-changing endpoints in the prompts. An HTTP response from a health endpoint does not prove that sign-in, checkout, or every other workflow succeeds.

## 2. Check them once before launch

[Install the local StatusGrove MCP server](../README.md#-10-second-quick-start) in your preferred MCP client, then replace these example URLs with your own.

```text
Check https://example.com, https://example.com/health, and
https://example.com/status one at a time. Report the HTTP status, response
latency, final URL after redirects, and HTTPS certificate expiry.
Flag failures separately. Do not infer that the entire product is healthy.
```

Record the results in a small release note:

| URL | Expected response | Actual response | TLS expiry | Owner |
| --- | --- | --- | --- | --- |
| Homepage | HTTP 200 | | | |
| Public API health | HTTP 200 | | | |
| Public status page | HTTP 200 | | | |

The MCP check runs on your machine. Latency depends on its location and network. Do not interpret a single successful check as an uptime percentage or an SLA.

## 3. Decide when an ongoing monitor is worthwhile

A manual check is useful before a release. It cannot warn you while your laptop is asleep or when your product fails at night. If your site has paying customers or client commitments, use a separate always-running monitor and name an incident contact.

The [hosted StatusGrove service](https://statusgrove.com/?source=statusgrove_mcp&utm_source=github&utm_medium=docs&utm_campaign=launch_checklist) offers a 7-day trial with three monitors, an included public status page, and checks no faster than every five minutes. Current paid plans begin at US$9/month for 20 monitors with checks from every 60 seconds. Email alerts are supported; SMS and custom status-page domains are not included. There is no permanent free hosted plan.

- [Configure a first monitor](https://statusgrove.com/guides/first-monitor?source=statusgrove_mcp&utm_source=github&utm_medium=docs&utm_campaign=launch_checklist)
- [Read the current plans and trial conditions](https://statusgrove.com/pricing?source=statusgrove_mcp&utm_source=github&utm_medium=docs&utm_campaign=launch_checklist)

The free MCP server does not create or manage hosted monitors. Use the signed-in web console for configuration.

## 4. Practice incident communication

For a test workspace and endpoint you control, check that a simulated failure reaches the intended alert mailbox, then restore the endpoint and confirm recovery. Avoid disrupting a production endpoint. If you publish a status page, share its public URL with a colleague and confirm they can open it from another browser without signing in. Clearly label drills as tests; never present simulated or unmeasured uptime as real customer history.

When a customer asks whether the service is down, the public status page should help them understand the current state without opening a support ticket.
