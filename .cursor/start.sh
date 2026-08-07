#!/usr/bin/env bash
# Per-boot startup: bring up the Docker daemon needed to run MCP servers and
# the integration tests. Idempotent and safe to re-run.
set -euo pipefail

if docker info >/dev/null 2>&1; then
  echo "==> Docker daemon already running"
  exit 0
fi

echo "==> Starting dockerd (fuse-overlayfs storage driver)"
# iptables/ip6tables are disabled because the nested VM cannot manage host
# firewall chains; container->internet still works via the default bridge.
sudo nohup dockerd \
  --storage-driver=fuse-overlayfs \
  --iptables=false \
  --ip6tables=false \
  >/tmp/dockerd.log 2>&1 &

for _ in $(seq 1 30); do
  if sudo docker info >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! sudo docker info >/dev/null 2>&1; then
  echo "ERROR: dockerd did not become ready in time; see /tmp/dockerd.log" >&2
  tail -n 40 /tmp/dockerd.log >&2 || true
  exit 1
fi

# Make the socket usable by the agent user without sudo for this boot.
sudo chmod 666 /var/run/docker.sock || true
echo "==> Docker daemon ready"
