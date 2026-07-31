FROM python:3.12-slim-bookworm

ENV DEBIAN_FRONTEND=noninteractive \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Self-describing Docker MCP metadata (io.docker.server.metadata)
LABEL io.docker.server.metadata="name: cyberlab-mcp\ntitle: Cyberlab (authorized range)\ntype: server\ndescription: Lab-only tools for 10.66.66.0/24 — nmap, HTTP probe, Kali exec allowlist.\nimage: local/cyberlab-mcp:latest\nvolumes:\n  - /var/run/docker.sock:/var/run/docker.sock\nmetadata:\n  category: security\n  tags: [cyberlab, pentest, authorized, nmap]\n"

RUN apt-get update && apt-get install -y --no-install-recommends \
      nmap curl ca-certificates iproute2 docker.io \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py .

# stdio MCP server (Docker MCP Gateway will wrap this)
CMD ["python", "-u", "server.py"]
