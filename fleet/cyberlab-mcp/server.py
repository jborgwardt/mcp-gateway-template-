#!/usr/bin/env python3
"""
cyberlab-mcp — authorized lab-only offensive tools for Docker MCP Gateway.

Scope: 10.66.66.0/24 (fleet cyberlab network) ONLY.
Inspired by NetworkChuck MCP + Docker toolkit workflows.
"""

import ipaddress
import os
import re
import shutil
import subprocess
from mcp.server.fastmcp import FastMCP

LAB_NET = ipaddress.ip_network(os.environ.get("CYBERLAB_CIDR", "10.66.66.0/24"))
KALI_CONTAINER = os.environ.get("CYBERLAB_KALI_CONTAINER", "cyberlab-kali")

TARGETS = [
    {"name": "kali", "ip": "10.66.66.10", "role": "attack box (SSH host:2222)"},
    {"name": "juice-shop", "ip": "10.66.66.20", "role": "OWASP Juice Shop :3000"},
    {"name": "dvwa", "ip": "10.66.66.21", "role": "DVWA :80"},
    {"name": "webgoat", "ip": "10.66.66.22", "role": "WebGoat/WebWolf :8080/:9090"},
    {"name": "metasploitable2", "ip": "10.66.66.23", "role": "classic MS2 (may be flaky)"},
    {"name": "thinkphp", "ip": "10.66.66.24", "role": "Vulhub ThinkPHP :80"},
]

# Commands allowed when shelling into Kali via docker exec
KALI_CMD_ALLOW = re.compile(
    r"^(nmap|curl|wget|ping|msfconsole|msfvenom|sqlmap|nuclei|ffuf|gobuster|"
    r"nikto|hydra|john|hashcat|which|ls|cat|id|uname|ip|ss|netstat|"
    r"searchsploit|responder|impacket-|nxc|netexec|python3|echo|true)\b"
)

mcp = FastMCP(
    "cyberlab",
    instructions=(
        "Authorized cyberlab tools only. All network actions are restricted to "
        f"{LAB_NET}. Do not attempt scans or exploits outside this range. "
        "Targets are intentionally vulnerable containers on the user's own hardware."
    ),
)


def _assert_lab_host(host: str) -> str:
    host = host.strip()
    # strip URL scheme/path
    host = re.sub(r"^https?://", "", host)
    host = host.split("/")[0].split(":")[0]
    try:
        ip = ipaddress.ip_address(host)
    except ValueError as e:
        raise ValueError(f"host must be an IP in {LAB_NET}, got {host!r}") from e
    if ip not in LAB_NET:
        raise ValueError(f"REFUSED: {ip} is outside lab network {LAB_NET}")
    return str(ip)


def _run(cmd, timeout=120):
    try:
        p = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return f"TIMEOUT after {timeout}s: {' '.join(cmd)}"
    out = (p.stdout or "") + (p.stderr or "")
    return out.strip() or f"(exit {p.returncode}, no output)"


@mcp.tool()
def lab_targets() -> str:
    """List intentional cyberlab targets (IPs, roles) on the private lab network."""
    lines = [f"{t['name']:18} {t['ip']:16} {t['role']}" for t in TARGETS]
    return "\n".join(lines)


@mcp.tool()
def lab_status() -> str:
    """Check Docker status of cyberlab containers (requires docker CLI in container)."""
    if not shutil.which("docker"):
        return (
            f"docker=false lab_net={LAB_NET}\n"
            "note: docker CLI not available; use lab_targets + lab_nmap/lab_http"
        )
    ps = _run(
        [
            "docker",
            "ps",
            "-a",
            "--filter",
            "name=cyberlab-",
            "--format",
            "{{.Names}}\t{{.Status}}\t{{.Image}}",
        ],
        timeout=30,
    )
    return f"docker=true lab_net={LAB_NET}\n{ps}"


@mcp.tool()
def lab_nmap(
    target: str = "10.66.66.0/24",
    flags: str = "-sV -T4 --top-ports 50",
) -> str:
    """
    Run nmap against a lab IP or the lab CIDR only.

    Args:
        target: IP or CIDR inside 10.66.66.0/24 (default: whole lab)
        flags: nmap flags (dangerous host-discovery options outside lab are blocked by IP check)
    """
    if "/" in target:
        try:
            net = ipaddress.ip_network(target, strict=False)
        except ValueError as e:
            return f"invalid network: {e}"
        if not net.subnet_of(LAB_NET) and net != LAB_NET:
            return f"REFUSED: {net} is not within {LAB_NET}"
        tgt = str(net)
    else:
        try:
            tgt = _assert_lab_host(target)
        except ValueError as e:
            return str(e)

    # crude flag guardrails
    if re.search(r"(^|\s)-iL\b|/\s|/etc|/home|file:", flags):
        return "REFUSED: flags look like file-exfil / host-fs access"

    # Prefer Kali (same Docker net as targets). Direct nmap only works if this
    # container is attached to cyberlab_cyberlab.
    nmap_cmd = f"nmap {flags} {tgt}"
    if shutil.which("docker"):
        via_kali = _run(
            ["docker", "exec", KALI_CONTAINER, "bash", "-lc", nmap_cmd],
            timeout=180,
        )
        if "No such container" not in via_kali and "Error" not in via_kali[:40]:
            return via_kali
    if not shutil.which("nmap"):
        return "nmap not available (and kali docker exec failed)"
    return _run(["nmap", *flags.split(), tgt], timeout=180)



@mcp.tool()
def lab_http(target: str, port: int = 80, path: str = "/") -> str:
    """
    HTTP probe a lab target with curl (GET, headers only + short body).

    Args:
        target: lab IP
        port: TCP port
        path: URL path
    """
    try:
        ip = _assert_lab_host(target)
    except ValueError as e:
        return str(e)
    if not (1 <= port <= 65535):
        return "invalid port"
    if not path.startswith("/"):
        path = "/" + path
    url = f"http://{ip}:{port}{path}"
    return _run(
        ["curl", "-sS", "-m", "15", "-D", "-", "-o", "/tmp/body.txt", url],
        timeout=20,
    ) + "\n--- body (first 2k) ---\n" + _run(["head", "-c", "2000", "/tmp/body.txt"])


@mcp.tool()
def lab_kali_exec(command: str) -> str:
    """
    Run an allowlisted command inside cyberlab-kali via docker exec.

    Args:
        command: shell command starting with an allowlisted tool (nmap, msfconsole, sqlmap, …)
    """
    command = command.strip()
    if not command or not KALI_CMD_ALLOW.search(command):
        return (
            "REFUSED: command must start with an allowlisted lab tool "
            "(nmap, msfconsole, sqlmap, nuclei, ffuf, …)"
        )
    if re.search(r"[;&|`$]|&&|\|\|", command):
        return "REFUSED: no shell metacharacters (use a single simple command)"
    if not shutil.which("docker"):
        return "docker CLI not available — mount docker.sock to use lab_kali_exec"
    return _run(
        ["docker", "exec", KALI_CONTAINER, "bash", "-lc", command],
        timeout=180,
    )


@mcp.tool()
def lab_help() -> str:
    """How to use cyberlab-mcp safely with the fleet stack."""
    return f"""
cyberlab-mcp — fleet lab tools for MCP Gateway / Cursor

Lab network: {LAB_NET}
Kali container: {KALI_CONTAINER}

Typical flow:
1. lab_targets() or lab_status()
2. lab_nmap("10.66.66.0/24") or lab_nmap("10.66.66.20")
3. lab_http("10.66.66.20", port=3000)
4. lab_kali_exec("nmap -sV 10.66.66.21")  # needs docker.sock

Deploy stack: fleet/cyberlab (compose)
Profile: add server via fleet/cyberlab-mcp/server.yaml
""".strip()


if __name__ == "__main__":
    mcp.run(transport="stdio")
