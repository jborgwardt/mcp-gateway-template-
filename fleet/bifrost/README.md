# Bifrost MCP Gateway (Pi)

Hardwired fleet MCP gateway for Justin’s lab.

| Item | Value |
|------|--------|
| Host | **pi** `192.168.1.37` (Tailscale `100.64.0.1` / MagicDNS `pi.tail.jail.sale`) |
| Container | `bifrost` — `maximhq/bifrost:latest` |
| Host port | **8787** → container `8080` |
| Public URL | **https://mcp.heil.haus** (Caddy Proxy Manager → `192.168.1.37:8787`) |
| MCP endpoint | **https://mcp.heil.haus/mcp** |
| Library | `bifrost-mcp-library` on **8790** (catalog JSON for Bifrost UI) |
| Data | `/home/pi/bifrost-data` on the Pi |

## Client hardwire (this repo)

Committed so Cursor / Grok / Claude-style clients all hit the Pi:

| File | Purpose |
|------|---------|
| `.cursor/mcp.json` | Cursor + Grok (`compat.cursor.mcps`) |
| `.grok/config.toml` | Project-scoped Grok MCP |
| `.mcp.json` | Standard MCP clients (gitignored by root `.gitignore` — local only) |

```json
{
  "mcpServers": {
    "bifrost": {
      "url": "https://mcp.heil.haus/mcp"
    }
  }
}
```

LAN-only alternative: `http://192.168.1.37:8787/mcp`  
Tailnet: `http://100.64.0.1:8787/mcp`

## Deploy / redeploy

From this repo on the Mac:

```bash
./fleet/deploy-bifrost.sh pi
```

That rsyncs `fleet/bifrost/` → `pi@192.168.1.37:~/bifrost-stack/`, ensures the
static docker CLI shim (arm64), builds the library image, and `docker compose up -d`.

Live data stays on the Pi at `~/bifrost-data` (not wiped by redeploy).

## Caddy

CPM host block (already live):

- Hostname: `mcp.heil.haus`
- Upstream: `http://192.168.1.37:8787` (or docker host gateway → `8787`)
- TLS: LE via CPM

DNS: `mcp.heil.haus` → Pi / Caddy path (split-DNS A → `.37` on AGH is fine for LAN).

## Ops

```bash
ssh pi@192.168.1.37
docker ps --filter name=bifrost
docker logs -f bifrost
curl -sS https://mcp.heil.haus/mcp -o /dev/null -w '%{http_code}\n'
```

Bifrost UI: https://mcp.heil.haus/ (or http://192.168.1.37:8787/)

## Related

- Profile curation for *local* Docker MCP CLI: `docs/VOHEFETT-PROFILE.md`
- Fleet index: `fleet/README.md`
