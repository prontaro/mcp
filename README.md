# Prontaro MCP

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-prontaro-mcp-89f340ef/badge.svg)](https://www.tensorblock.co/mcp/servers/github-prontaro-mcp-89f340ef)

Let Claude Code, Cursor and other MCP clients see the HTTP requests that reach your
[Prontaro](https://prontaro.com) tunnel: list them, wait for the next one, read headers and bodies, and replay a
request to your local app. Useful when you build webhooks, OAuth callbacks or any integration that calls your local
server from the internet.

![A webhook fails with 500; Claude Code reads it through Prontaro MCP, fixes the handler and replays it: 200](docs/demo.gif)

The server runs on your machine and reads the local inspector of the prontaro CLI. The agent cannot start, stop or
share tunnels.

What the agent reads goes to the model behind your MCP client. Values of `Authorization`, `Cookie`, `password`, `token`
and [other common fields](https://prontaro.com/docs/tunnels/inspector-api/) are replaced with `REDACTED`. Emails, card
data and secrets in custom fields are not. To stop the agent from replaying or clearing requests, add `--read-only` to
the end of the command.

## Requirements

- prontaro CLI 0.5.0+ in `PATH`. On macOS and Linux: `npm install -g prontaro` or [another way](https://prontaro.com/docs/cli/overview/).
  On Windows, use the [installer](https://prontaro.com/docs/cli/windows/), because this package looks for `prontaro.exe`
  and npm does not put it in `PATH`.
- A running tunnel, for example `prontaro http 3000`. Without one there is nothing to read.

## Add to your client

Claude Code:

```sh
claude mcp add prontaro -- npx -y @prontaro/mcp
```

On Windows (not WSL): `claude mcp add prontaro -- cmd /c npx -y @prontaro/mcp`.

Cursor and other clients (`mcp.json`):

```json
{"mcpServers": {"prontaro": {"command": "npx", "args": ["-y", "@prontaro/mcp"]}}}
```

If the CLI is already installed, the client can also run it directly: `{"command": "prontaro", "args": ["mcp"]}`.
If the client does not see `prontaro`, use the full path to it.

## Tools

| Tool | What it does |
|---|---|
| `list_tunnels` | Running tunnels: public URL, local target, status, request count |
| `list_requests` | Captured requests, with filters; static assets hidden by default |
| `get_request` | Full request and response for one ID, secrets redacted |
| `wait_for_request` | Waits for the next matching request, with a timeout |
| `replay_request` | Sends a captured request again to your local app; uses no traffic quota |
| `clear_requests` | Clears the captured requests in memory |
| `get_status` | Account status: plan, static IPs, tunnel slots, quotas |
| `run_doctor` | Connectivity and environment checks |

All tools are read-only except `replay_request` (calls your local app) and `clear_requests`.

## Try it

Start a tunnel with `prontaro http 3000`, point a webhook at its URL, then ask your agent:

- "Wait for the next Stripe webhook and show me its body."
- "Why did the last request to /oauth/callback return 500?"
- "Replay the last GitHub webhook after my fix."

## Static outbound IP

This MCP server does not assign or configure IP addresses; `get_status` only lists the ones you already have. If an API
or a database accepts connections only from allowlisted IPs, Prontaro has a separate feature for that. A [dedicated static outbound IPv4](https://prontaro.com/docs/outbound/static-ip/) (paid) lets your code
call IP-allowlisted APIs through an [HTTP or SOCKS5 proxy](https://prontaro.com/docs/outbound/proxy/) or a
[Relay URL](https://prontaro.com/docs/outbound/relay/), and connect to databases with
[`prontaro forward`](https://prontaro.com/docs/outbound/forward/).

## More

- Docs: https://prontaro.com/docs/cli/mcp/
- Official MCP Registry: `com.prontaro/mcp`

The `@prontaro/mcp` package is a small MIT-licensed launcher: it starts `prontaro mcp` from the CLI found in `PATH`.
The prontaro CLI itself is free to use under the [Prontaro terms](https://prontaro.com/tos/).
