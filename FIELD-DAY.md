# Field day handoff (while Justin was out)

**Video inspiration:** [NetworkChuck — you need to learn MCP RIGHT NOW!!](https://www.youtube.com/watch?v=GuTcle5edjk)  
**Repo:** https://github.com/jborgwardt/mcp-gateway-template-

## What shipped

### 1. Fleet cyberlab (same on Mac + panzer)
- `fleet/cyberlab/` — Kali + Juice Shop + DVWA + WebGoat + Metasploitable2 + ThinkPHP
- Lab net: **`10.66.66.0/24`**
- Deploy: `./fleet/deploy-cyberlab.sh panzer|mac|vps`
- Kali SSH: `ssh root@HOST -p 2222` / password `cyberlab` (change it)

| Host | Kali | Targets |
|------|------|---------|
| panzer `192.168.1.25` | Up | Up (MS2 flaky) |
| Mac | Up | Up |

### 2. Custom MCP server (the cool NetworkChuck bit)
- `fleet/cyberlab-mcp/` — **your own** MCP tools for the lab
- Tools: `lab_targets`, `lab_status`, `lab_nmap`, `lab_http`, `lab_kali_exec`, `lab_help`
- **Hard-scoped** to `10.66.66.0/24` only (refuses 1.1.1.1 etc.)
- Image: `local/cyberlab-mcp:latest`
- Added to **vohefett** profile via `file://cyberlab-mcp.yaml` under `~/.docker/mcp/catalogs/`

Cursor already has:
```json
"args": ["mcp", "gateway", "run", "--profile", "vohefett"]
```
**Restart Cursor** (or reload MCP) to pick up `cyberlab-mcp` tools.

### 3. CLI profile picker (no Docker Desktop multi-select hell)
- `scripts/mcp-profile-select` → `mcp-profile-select vohefett`
- Fixed the “1 server selected” Desktop buffer bug path

### 4. Vohefett profile curated
- **129** servers (128 catalog + cyberlab-mcp)
- Docs: `docs/VOHEFETT-PROFILE.md`

## When you get back — 60 second demo

```bash
# from Mac
docker exec cyberlab-kali nmap -sn 10.66.66.0/24
# or in Cursor chat (after MCP reload):
#   use lab_nmap on 10.66.66.20
#   use lab_http on juice shop port 3000
```

## Pi Bifrost MCP gateway (hardwired)

Live on **pi** `192.168.1.37` — Bifrost + library; public **https://mcp.heil.haus/mcp**.

Repo hardwire (Cursor / Grok / fleet):

- `.cursor/mcp.json` → `https://mcp.heil.haus/mcp`
- `.grok/config.toml` → same
- `fleet/bifrost/` + `./fleet/deploy-bifrost.sh pi`

## Still parked / not done
- Metasploitable2 restart loop (image quirk)
- VPS deploy (SSH was refused earlier)
- Discord notify (opt-in, webhook needed)
- Featherless / 480B Space

## Cloud Agent status (2026-08-07)
- Env bootstrap lives in `.cursor/{environment.json,install.sh,start.sh}` (Go + dockerd)
- Bifrost remote MCP reachable at `https://mcp.heil.haus/mcp` (Context7 / fetch / memory / time)
- Elicit test server Dockerfile pinned to Go **1.25.12** to match `go.mod`

## Secrets reminder (when you care again)
- Pedro 2419: `grokhardwithme-cd74899942ad57df`
- GrokRemote ACP: `4de151bd81bebd49288c0f589e810780`
- Mesh: Headscale `100.64.0.6`, not old Tailscale SaaS `100.123.x`
