#!/usr/bin/env bash
# Deploy the SAME cyberlab stack to mac | panzer | vps
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/fleet/cyberlab"
TARGET="${1:-}"

usage() {
  echo "Usage: $0 <mac|panzer|vps> [--targets-only|--build-kali|--all]"
  echo "  default mode: --all (targets + build kali + up)"
  exit 1
}

[[ -n "$TARGET" ]] || usage
MODE="${2:---all}"

case "$TARGET" in
  mac)
    REMOTE=""
    DEST="$SRC"
    DATA_DEFAULT="$SRC/data"
    ;;
  panzer)
    REMOTE="root@192.168.1.25"
    DEST="/mnt/user/appdata/dockge/stacks/cyberlab"
    DATA_DEFAULT="/mnt/user/appdata/cyberlab"
    ;;
  vps)
    REMOTE="root@13.140.174.188"
    DEST="/root/cyberlab"
    DATA_DEFAULT="/root/cyberlab/data"
    ;;
  *)
    usage
    ;;
esac

run_remote() {
  if [[ -n "$REMOTE" ]]; then
    ssh -o BatchMode=yes -o ConnectTimeout=20 "$REMOTE" "$@"
  else
    bash -lc "$*"
  fi
}

echo "==> target=$TARGET mode=$MODE"

if [[ -n "$REMOTE" ]]; then
  echo "==> sync $SRC -> $REMOTE:$DEST"
  ssh -o BatchMode=yes -o ConnectTimeout=20 "$REMOTE" "mkdir -p '$DEST' '$DATA_DEFAULT/kali-home' '$DATA_DEFAULT/logs'"
  rsync -az --delete \
    --exclude data/ \
    --exclude .env \
    "$SRC/" "$REMOTE:$DEST/"
  ssh -o BatchMode=yes "$REMOTE" "cat > '$DEST/.env' <<EOF
CYBERLAB_DATA=$DATA_DEFAULT
CYBERLAB_SSH_PORT=2222
TZ=America/Chicago
EOF"
  COMPOSE_DIR="$DEST"
  DOCKER="docker"
  PRE="cd '$COMPOSE_DIR' && "
else
  mkdir -p "$DATA_DEFAULT/kali-home" "$DATA_DEFAULT/logs"
  if [[ ! -f "$DEST/.env" ]]; then
    cp "$DEST/.env.example" "$DEST/.env"
    # ensure data path in .env
    if ! grep -q '^CYBERLAB_DATA=' "$DEST/.env" 2>/dev/null; then
      echo "CYBERLAB_DATA=$DATA_DEFAULT" >>"$DEST/.env"
    fi
  fi
  COMPOSE_DIR="$DEST"
  PRE="cd '$COMPOSE_DIR' && "
fi

compose() {
  if [[ -n "$REMOTE" ]]; then
    ssh -o BatchMode=yes -o ConnectTimeout=30 "$REMOTE" "cd '$COMPOSE_DIR' && docker compose $*"
  else
    (cd "$COMPOSE_DIR" && docker compose "$@")
  fi
}

case "$MODE" in
  --targets-only)
    echo "==> pull + start targets"
    compose pull juice-shop dvwa webgoat metasploitable2 vulhub-thinkphp || true
    compose up -d juice-shop dvwa webgoat metasploitable2 vulhub-thinkphp
    ;;
  --build-kali)
    echo "==> build + start kali (long)"
    compose build kali
    compose up -d kali
    ;;
  --all)
    echo "==> targets"
    compose pull juice-shop dvwa webgoat metasploitable2 vulhub-thinkphp || true
    compose up -d juice-shop dvwa webgoat metasploitable2 vulhub-thinkphp
    echo "==> build kali (long first time)"
    compose build kali
    compose up -d kali
    ;;
  *)
    usage
    ;;
esac

echo "==> status"
compose ps
echo
echo "Kali SSH: ssh root@${TARGET/mac/127.0.0.1} -p 2222  (panzer/vps: use host IP)"
echo "password: cyberlab  — change it"
echo "Lab net: 10.66.66.0/24  | kali=.10 juice=.20 dvwa=.21 webgoat=.22 ms2=.23 thinkphp=.24"
