#!/usr/bin/env python3
"""Build a Bifrost-compatible MCP library JSON from:
- maximhq/bifrost community servers.json
- Docker Desktop MCP catalog (hub.docker.com/mcp / desktop.docker.com catalog)
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from typing import Any

BIFROST_COMMUNITY = (
    "https://raw.githubusercontent.com/maximhq/bifrost/dev/community/mcp-library/servers.json"
)
DOCKER_CATALOG = "https://desktop.docker.com/mcp/catalog/v3/catalog.json"

CAT_MAP = {
    "devops": "Developer Tools",
    "development": "Developer Tools",
    "tools": "Developer Tools",
    "productivity": "Productivity",
    "database": "Developer Tools",
    "ai": "AI Tools",
    "ai-ml": "AI Tools",
    "monitoring": "Analytics",
    "analytics": "Analytics",
    "search": "Search",
    "security": "Security",
    "communication": "Communication",
    "documentation": "Developer Tools",
    "finance": "Finance",
    "payments": "Finance",
    "design": "Design",
    "browser": "Developer Tools",
}


def fetch_json(url: str) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": "bifrost-library-builder/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def slugify(name: str) -> str:
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-") or "server"


def map_category(raw: str | None) -> str:
    if not raw:
        return "Developer Tools"
    return CAT_MAP.get(raw.lower(), raw.replace("-", " ").title())


def envs_from_docker(entry: dict) -> list[str]:
    names: list[str] = []
    for s in entry.get("secrets") or []:
        env = s.get("env")
        if env and env not in names:
            names.append(env)
    # also bare env keys that look like secrets ({{...}})
    for e in entry.get("env") or []:
        val = str(e.get("value") or "")
        if "{{" in val:
            # placeholder only; secrets list already has real env names
            continue
        n = e.get("name")
        # static envs not needed in envs list for Bifrost (user-provided only)
        _ = n
    return names


def docker_to_bifrost(key: str, entry: dict) -> dict | None:
    title = entry.get("title") or key
    desc = entry.get("description") or ""
    meta = entry.get("metadata") or {}
    tags = list(meta.get("tags") or [])
    if "docker" not in tags:
        tags.append("docker-mcp")
    publisher = meta.get("owner") or "Docker MCP Catalog"
    docs = entry.get("source") or entry.get("upstream") or entry.get("readme") or f"https://hub.docker.com/mcp/server/{key}"
    icon = entry.get("icon") or ""
    category = map_category(meta.get("category"))

    remote = entry.get("remote") or {}
    image = entry.get("image") or ""

    # Prefer remote HTTP/SSE when available
    if remote.get("url"):
        transport = (remote.get("transport_type") or "http").lower()
        conn_type = "sse" if "sse" in transport else "http"
        headers = remote.get("headers") or {}
        required = []
        for hname, hval in headers.items():
            # ${ENV} style
            m = re.search(r"\$\{([A-Z0-9_]+)\}", str(hval))
            if m:
                required.append(hname if hname != m.group(1) else hname)
            elif str(hval).startswith("$"):
                required.append(hname)
        # Bifrost wants required_header_keys as header names
        required_header_keys = list(headers.keys()) if headers else []
        auth = "headers" if required_header_keys else "none"
        out = {
            "name": title,
            "description": desc,
            "category": category,
            "connection_type": conn_type,
            "connection_url": remote["url"],
            "auth_type": auth,
            "docs_url": docs,
            "publisher": publisher,
            "tags": tags,
        }
        if icon:
            out["icon_url"] = icon
        if required_header_keys:
            out["required_header_keys"] = required_header_keys
        out["metadata"] = {"docker_key": key, "source": "docker-mcp-catalog"}
        return out

    if image:
        # STDIO via docker run
        args = ["run", "-i", "--rm"]
        # pass through secret envs
        secret_envs = envs_from_docker(entry)
        for e in secret_envs:
            args += ["-e", e]
        # static env from catalog (non-template)
        for e in entry.get("env") or []:
            name = e.get("name")
            val = e.get("value")
            if not name or val is None:
                continue
            if "{{" in str(val) or "${" in str(val):
                continue
            args += ["-e", f"{name}={val}"]
        args.append(image)

        out = {
            "name": title,
            "description": desc,
            "category": category,
            "connection_type": "stdio",
            "stdio_config": {
                "command": "docker",
                "args": args,
                "envs": secret_envs,
            },
            "auth_type": "none",
            "docs_url": docs,
            "publisher": publisher,
            "tags": tags,
        }
        if icon:
            out["icon_url"] = icon
        out["metadata"] = {"docker_key": key, "source": "docker-mcp-catalog", "image": image}
        return out

    return None


def main() -> int:
    servers: list[dict] = []
    seen_names: set[str] = set()

    # 1) Official Bifrost community catalog
    try:
        community = fetch_json(BIFROST_COMMUNITY)
        for s in community.get("servers") or []:
            name = s.get("name")
            if not name or name in seen_names:
                continue
            seen_names.add(name)
            servers.append(s)
        print(f"community: {len(community.get('servers') or [])}", file=sys.stderr)
    except Exception as e:
        print(f"community fetch failed: {e}", file=sys.stderr)

    # 2) Docker MCP catalog
    try:
        docker = fetch_json(DOCKER_CATALOG)
        reg = docker.get("registry") or {}
        added = 0
        for key, entry in reg.items():
            s = docker_to_bifrost(key, entry)
            if not s:
                continue
            # avoid name collisions with community
            base = s["name"]
            if base in seen_names:
                s["name"] = f"{base} (Docker)"
            if s["name"] in seen_names:
                s["name"] = f"{base} [{key}]"
            seen_names.add(s["name"])
            servers.append(s)
            added += 1
        print(f"docker: {added}/{len(reg)}", file=sys.stderr)
    except Exception as e:
        print(f"docker fetch failed: {e}", file=sys.stderr)

    out = {
        "$schema": "https://raw.githubusercontent.com/maximhq/bifrost/dev/community/mcp-library/schema.json",
        "lastUpdatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "servers": servers,
    }
    path = sys.argv[1] if len(sys.argv) > 1 else "/data/servers.json"
    with open(path, "w") as f:
        json.dump(out, f, indent=2)
    print(f"wrote {len(servers)} servers -> {path}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
