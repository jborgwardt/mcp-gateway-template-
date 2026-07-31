# Vohefett profile (our fork defaults)

Last curated: 2026-07-31 via CLI (not Docker Desktop).

## Why CLI only

Docker Desktop’s MCP multi-select dies on large profiles
(`ERR_CHILD_PROCESS_STDIO_MAXBUFFER`, ~1 MB child stdio cap). Selections
were always in the DB; the UI lied. Prefer:

```bash
# interactive TUI (from this repo)
make mcp-profile-select   # or: mcp-profile-select vohefett

# status
mcp-profile-select --status

# export / backup
docker mcp profile export vohefett ~/Documents/mcp-profiles/vohefett-$(date +%F).yaml
```

## Current shape

- **Profile id:** `vohefett`
- **Count:** 128 servers from `mcp/docker-mcp-catalog:latest`
- **Backups:**
  - `~/Documents/mcp-profiles/vohefett-before-curation-*.yaml`
  - `~/Documents/mcp-profiles/vohefett-curated-2026-07-31.yaml`
  - `~/Documents/Vohefett-mcp-profile-2026-07-31.yaml` (earlier 88-server dump)

### Kept / added (by intent)

| Bucket | Purpose |
|--------|---------|
| Agent control | `desktop-commander`, filesystems, code sandboxes, memory, sequential thinking, task orchestrator |
| Code / git / docker | GitHub, Git, GitLab, Docker Hub/docs, ast-grep, Semgrep, SonarQube, OpenAPI |
| Browser / research | Playwright, Firecrawl, Brave/Tavily/Exa, arXiv, papers, HN, Wikipedia |
| Cloudflare | Full CF suite (DNS analytics, radar, audit, workers, browser rendering, CASB, …) |
| Security studies | NVD/CVE, Ramparts, StackHawk, Beagle, Hoverfly, Globalping, CloudTrail/IAM, Firewalla, Zscaler |
| Infra / observe | Terraform, kubectl, Proxmox, Prometheus/Grafana/Sentry, Suzieq, Victoria* |
| Data | SQLite, Redis, Mongo, Neon, ES, Chroma, … |
| Meta | `remote-mcp`, Rube, plugged.in proxy, API gateway |

### Removed (noise for this lab)

CRM/commerce/fintech/entertainment cruft (Morningstar, MultiversX, InVideo,
Granola, Unreal, PayPal, Okta-unless-used, Neo4j suite, etc.). Re-add anytime
via `mcp-profile-select` or:

```bash
docker mcp profile server add vohefett \
  --server catalog://mcp/docker-mcp-catalog:latest/<name>
```

## Boundary: cyber range vs unrestricted gateway

This profile is for **agent productivity on the real mesh**. It includes
**assessment / SAST / CVE / network-observability** MCPs — not malware kits or
credential-stealer payloads wired into every agent on the LAN/tailnet.

Offensive lab (Kali, Metasploit, Impacket, BloodHound, Juice Shop, etc.)
belongs on an **isolated cyber range** (recommended: dedicated net/VMs on
`panzer`), with MCP access confined to that lab network. Track separately;
do not dump exploit frameworks into `vohefett` by default.

## Client wiring

```bash
# list clients
docker mcp client ls
docker mcp client ls --global   # if supported by your CLI build

# connect a client to this profile (see `docker mcp client connect --help`)
```

Secrets stay in the OS keychain (`docker mcp secret …`). Catalog YAML exports
deliberately omit secret values.
