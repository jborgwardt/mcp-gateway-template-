# cyberlab (fleet)

**Same compose** on Mac (`vohefett`), panzer (Unraid), and VPS.  
Attack box + intentionally vulnerable targets on Docker net `10.66.66.0/24`.

**Not** for pen-testing the Mac itself — use Unraid VMs / old physical PC / these containers as targets.

## Quick start (any host with Docker)

```bash
cd fleet/cyberlab
cp -n .env.example .env   # edit CYBERLAB_DATA / SSH port if needed
mkdir -p "${CYBERLAB_DATA:-./data}"/{kali-home,logs}

# Targets only (fast)
docker compose up -d juice-shop dvwa webgoat metasploitable2 vulhub-thinkphp

# Attack box (first build is long — Metasploit etc.)
docker compose build kali
docker compose up -d kali
```

Or from repo root:

```bash
./fleet/deploy-cyberlab.sh panzer   # SSH + sync + up
./fleet/deploy-cyberlab.sh mac      # local Docker Desktop
./fleet/deploy-cyberlab.sh vps      # when SSH works
```

## Attack box

| | |
|---|---|
| Container | `cyberlab-kali` |
| Lab IP | `10.66.66.10` |
| SSH | `ssh root@<host> -p 2222` |
| Default password | `cyberlab` (change it) |

### Tools

nmap, masscan, Metasploit, sqlmap, nuclei, ffuf, gobuster, nikto, hydra,
john, hashcat, Impacket, netexec, Responder, BloodHound.py, bettercap,
seclists/rockyou, exploit-db, pwntools, scapy, …

## Targets (lab net only)

| Name | IP | Notes |
|------|-----|--------|
| juice-shop | 10.66.66.20:3000 | OWASP Juice Shop |
| dvwa | 10.66.66.21 | DVWA |
| webgoat | 10.66.66.22 | WebGoat + WebWolf |
| metasploitable2 | 10.66.66.23 | classic MS2 |
| thinkphp | 10.66.66.24:80 | Vulhub ThinkPHP |

From Kali: `nmap -sV 10.66.66.0/24`

## Host-specific data paths

| Host | `CYBERLAB_DATA` |
|------|------------------|
| Mac | `./data` (default) |
| panzer | `/mnt/user/appdata/cyberlab` |
| VPS | `/root/cyberlab/data` |

## Scope

Lab network + machines **you own / authorize**.  
Do not aim these tools at random internet hosts from this box.
