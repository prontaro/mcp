# Prontaro MCP

Let Claude Code, Cursor and other MCP clients read and replay the requests that reach your Prontaro tunnel.

**Requires prontaro CLI 0.5.0+ in `PATH`.** Install it from https://prontaro.com/docs/cli/.

## Add to your client

Claude Code:

```sh
claude mcp add prontaro -- npx -y @prontaro/mcp
```

Cursor and other clients (`mcp.json`):

```json
{"mcpServers": {"prontaro": {"command": "npx", "args": ["-y", "@prontaro/mcp"]}}}
```

If the CLI is already installed, the client can also run it directly: `{"command": "prontaro", "args": ["mcp"]}`.

The `@prontaro/mcp` package provides the `prontaro-mcp` launcher. It starts the prontaro CLI found in `PATH`.
