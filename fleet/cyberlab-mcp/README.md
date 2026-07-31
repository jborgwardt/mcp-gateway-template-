# cyberlab-mcp

Custom **Docker MCP** server for Justin’s fleet cyberlab — NetworkChuck-style
“build your own MCP tool” but pointed only at **your** lab net.

## Tools

| Tool | What |
|------|------|
| `lab_targets` | List Juice Shop / DVWA / WebGoat / MS2 / ThinkPHP / Kali |
| `lab_status` | `docker ps` for `cyberlab-*` containers |
| `lab_nmap` | nmap (targets **must** be in `10.66.66.0/24`) |
| `lab_http` | curl probe lab IP:port |
| `lab_kali_exec` | allowlisted `docker exec` into `cyberlab-kali` |
| `lab_help` | short usage |

## Build

```bash
cd fleet/cyberlab-mcp
docker build -t local/cyberlab-mcp:latest .
```

## Add to vohefett profile

```bash
docker mcp profile server add vohefett \
  --server docker://local/cyberlab-mcp:latest
```

Or from a catalog entry after you wrap `server.yaml`.

Cursor already uses:

```json
"args": ["mcp", "gateway", "run", "--profile", "vohefett"]
```

Restart Cursor / reload MCP after adding.

## Safety

- Hard refuse of any IP outside `10.66.66.0/24`
- Kali exec: allowlisted binaries only, no shell metacharacters
- Docker socket optional but required for `lab_kali_exec` / `lab_status`

## Pair with

- `fleet/cyberlab` compose (targets + Kali)
- `./fleet/deploy-cyberlab.sh panzer|mac|vps`
