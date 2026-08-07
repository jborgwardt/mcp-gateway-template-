#!/bin/sh
set -e
mkdir -p /data
echo "Building MCP library..."
python3 /app/build_library.py /data/servers.json
# rebuild every 6 hours in background
(
  while true; do
    sleep 21600
    python3 /app/build_library.py /data/servers.json || true
  done
) &
cd /data
exec python3 -m http.server 8000
