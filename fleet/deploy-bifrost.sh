#!/usr/bin/env bash
# Deploy Bifrost MCP gateway to the Pi (or dry-run locally).
# Usage: ./fleet/deploy-bifrost.sh [pi|local]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$ROOT/fleet/bifrost"
TARGET="${1:-pi}"

PI_HOST="${PI_HOST:-pi@192.168.1.37}"
PI_REMOTE_DIR="${PI_REMOTE_DIR:-/home/pi/bifrost-stack}"
PI_DATA_DIR="${PI_DATA_DIR:-/home/pi/bifrost-data}"
PI_LIB_DIR="${PI_LIB_DIR:-/home/pi/bifrost-library}"

log() { printf '[bifrost] %s\n' "$*"; }
die() { printf '[bifrost] ERROR: %s\n' "$*" >&2; exit 1; }

ensure_docker_cli_shim() {
  local dest="$1"
  local arch="${2:-arm64}"
  mkdir -p "$(dirname "$dest")"
  if [[ -x "$dest" ]]; then
    log "docker CLI shim already present: $dest"
    return 0
  fi
  log "Fetching static docker CLI ($arch) → $dest"
  local ver
  ver="$(curl -fsSL https://api.github.com/repos/docker/cli/releases/latest | sed -n 's/.*"tag_name": *"v\([^"]*\)".*/\1/p' | head -1)"
  [[ -n "$ver" ]] || ver="27.5.1"
  local url="https://download.docker.com/linux/static/stable/aarch64/docker-${ver}.tgz"
  if [[ "$arch" == "amd64" ]]; then
    url="https://download.docker.com/linux/static/stable/x86_64/docker-${ver}.tgz"
  fi
  local tmp
  tmp="$(mktemp -d)"
  curl -fsSL "$url" -o "$tmp/docker.tgz"
  tar -xzf "$tmp/docker.tgz" -C "$tmp"
  install -m 0755 "$tmp/docker/docker" "$dest"
  rm -rf "$tmp"
}

case "$TARGET" in
  pi)
    log "Deploying to $PI_HOST"
    command -v rsync >/dev/null || die "rsync required"
    command -v ssh >/dev/null || die "ssh required"

    # Keep library sources in repo; data stays on Pi.
    rsync -az --delete \
      --exclude 'data/' \
      --exclude 'library/data/' \
      --exclude 'library/bin/' \
      "$SRC/" "$PI_HOST:$PI_REMOTE_DIR/"

    # Sync library app sources into live library tree (preserve data + bin)
    ssh "$PI_HOST" "mkdir -p '$PI_LIB_DIR' '$PI_DATA_DIR' '$PI_LIB_DIR/data' '$PI_LIB_DIR/bin'"
    rsync -az \
      "$SRC/library/build_library.py" \
      "$SRC/library/Dockerfile" \
      "$SRC/library/entrypoint.sh" \
      "$PI_HOST:$PI_LIB_DIR/"

    # docker CLI shim (arm64 static) for container bind-mount
    if ! ssh "$PI_HOST" "test -x '$PI_LIB_DIR/bin/docker'"; then
      log "Installing docker CLI shim on Pi"
      ssh "$PI_HOST" "bash -s" <<EOF
set -euo pipefail
mkdir -p '$PI_LIB_DIR/bin'
ver=\$(curl -fsSL https://api.github.com/repos/docker/cli/releases/latest | sed -n 's/.*"tag_name": *"v\\([^"]*\\)".*/\\1/p' | head -1)
ver=\${ver:-27.5.1}
tmp=\$(mktemp -d)
curl -fsSL "https://download.docker.com/linux/static/stable/aarch64/docker-\${ver}.tgz" -o "\$tmp/docker.tgz"
tar -xzf "\$tmp/docker.tgz" -C "\$tmp"
install -m 0755 "\$tmp/docker/docker" '$PI_LIB_DIR/bin/docker'
rm -rf "\$tmp"
EOF
    fi

    ssh "$PI_HOST" "bash -s" <<EOF
set -euo pipefail
cd '$PI_REMOTE_DIR'
export BIFROST_DATA='$PI_DATA_DIR'
export BIFROST_LIBRARY='$PI_LIB_DIR'
docker compose build bifrost-mcp-library
docker compose up -d
docker ps --filter name=bifrost --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
EOF

    log "Checking public MCP endpoint..."
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 https://mcp.heil.haus/mcp || true)"
    log "https://mcp.heil.haus/mcp → HTTP $code"
    log "Done. Clients use: https://mcp.heil.haus/mcp"
    ;;

  local)
    log "Local compose up (dev)"
    ensure_docker_cli_shim "$SRC/library/bin/docker" "arm64"
    mkdir -p "$SRC/data" "$SRC/library/data"
    (cd "$SRC" && docker compose up -d --build)
    ;;

  *)
    die "usage: $0 [pi|local]"
    ;;
esac
