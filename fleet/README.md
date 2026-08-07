# Fleet packages

Identical stacks for **Mac (vohefett)**, **panzer**, **Pi**, and **VPS**.

| Package | Path | What |
|---------|------|------|
| **bifrost** | `fleet/bifrost/` | **Pi MCP gateway** (`https://mcp.heil.haus/mcp`) — hardwired clients in repo |
| cyberlab | `fleet/cyberlab/` | Kali attack box + vulnerable targets |
| cyberlab-mcp | `fleet/cyberlab-mcp/` | **Custom MCP server** (NetworkChuck-style) for lab tools |
| MCP profile | (host Docker MCP) | `vohefett` profile — see `docs/VOHEFETT-PROFILE.md` |

## Pi MCP gateway (Bifrost) — hardwired

```bash
./fleet/deploy-bifrost.sh pi
```

Clients (Cursor / Grok) in this repo point at **`https://mcp.heil.haus/mcp`** via:

- `.cursor/mcp.json`
- `.grok/config.toml`

See `fleet/bifrost/README.md`.

## cyberlab

```bash
# same command shape every host
./fleet/deploy-cyberlab.sh panzer --targets-only   # fast
./fleet/deploy-cyberlab.sh panzer --build-kali     # long
./fleet/deploy-cyberlab.sh panzer --all

./fleet/deploy-cyberlab.sh mac --targets-only
./fleet/deploy-cyberlab.sh mac --build-kali

./fleet/deploy-cyberlab.sh vps --all   # when SSH is up
```

Lab net: **10.66.66.0/24**  
Kali SSH: **host:2222** → `root` / `cyberlab` (change password)

Source of truth lives in this repo. Deploy copies it to panzer/VPS paths.
