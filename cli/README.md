# prontaro CLI

`prontaro` gives an app on your computer a public HTTPS address. With it you can receive webhooks on localhost, replay them after a fix, or show your work to someone. It can also forward a local port through a static outbound IP, for databases and servers that accept only allowlisted addresses.

```sh
npx prontaro http 3000
```

```text
  Address    https://fox-k3p.prontaro.dev  →  http://127.0.0.1:3000
  Inspector  http://127.0.0.1:4040
```

The first run opens a browser to sign in. HTTPS tunnels work on the Free plan. To turn the plan on, link a payment card (it is not charged) or a GitHub account older than 90 days. The package supports Linux, macOS and Windows on x64 and arm64.

## Install

```sh
npm install -g prontaro
prontaro login
```

The npm package cannot run tunnels as a background service. For that, or for Homebrew, see [other ways to install](https://prontaro.com/docs/cli/overview/).

## Receive webhooks on localhost

1. Start your app, then run `prontaro http 3000 --name webhooks` with your app's port. The same name keeps the same URL.
2. Enter the URL from the `Address` line, plus your handler's path, in the webhook settings of Stripe, GitHub or another service.
3. Open the [inspector](https://prontaro.com/docs/tunnels/inspector/) to see the headers, the body and your app's response.
4. Fix the handler and click **Replay**. The same request goes to your app again.

Anyone who knows the URL can open the app. Add `--basic-auth` for a password, or [allow only certain people or IP addresses](https://prontaro.com/docs/tunnels/access/). The [webhooks guide](https://prontaro.com/docs/integrations/webhooks/) explains how to check signatures from Stripe, GitHub, Shopify and others.

## Open a TCP service

`prontaro tcp 22` makes SSH, a database or another TCP service on your computer reachable from the internet. It is closed to everyone until you list the IP addresses that may connect. TCP tunnels need a paid plan: [guide](https://prontaro.com/docs/tunnels/tcp/).

## Reach an IP-allowlisted database from a static IP

With a [dedicated static IPv4](https://prontaro.com/docs/outbound/static-ip/) (a [paid plan](https://prontaro.com/docs/billing/plans/)), add that address to the server's IP allowlist and run:

```sh
prontaro forward 15432 db.example.com:5432
```

Programs that connect to `127.0.0.1:15432` now reach the database from your static IP: [port forwarding guide](https://prontaro.com/docs/outbound/forward/).

API calls from your code do not need the CLI. Set an [HTTP, HTTPS or SOCKS5 proxy](https://prontaro.com/docs/outbound/proxy/) in the HTTP client. In Cloudflare Workers, Supabase Edge Functions and other runtimes without proxy settings, use a [Relay URL](https://prontaro.com/docs/outbound/relay/) instead of the API's address.

## Use with AI agents

`prontaro mcp` is an MCP server that lets Claude Code, Cursor and other clients read and replay the requests of a running tunnel: [setup](https://prontaro.com/docs/cli/mcp/).

## License

The `prontaro` npm package contains an MIT-licensed JavaScript launcher. Its optional `@prontaro/cli-*` packages contain closed prontaro CLI binaries governed by the [Prontaro Terms of Service](https://prontaro.com/tos/), section 2.
