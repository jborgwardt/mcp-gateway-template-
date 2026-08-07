# MCP Gateway Web UI

A simple web interface for managing Docker MCP Gateway profiles and servers.

## Overview

This web UI connects to a running MCP Gateway (using streaming transport) and provides:
- Profile management (create, list, delete)
- Server management (add, remove, configure)
- Tool discovery and management
- Cross-device consistency via shared configuration

## Quick Start

### 1. Run the Gateway

```bash
# On your Mac, Unraid server, or VPS
export DOCKER_MCP_IN_CONTAINER=1
docker mcp feature enable profiles
docker mcp gateway run --profile vohefett --port 8080 --transport streaming
```

### 2. Start the Web UI

Option A - Using Python's built-in server:
```bash
cd web-ui
python3 -m http.server 3000
# Open http://localhost:3000
```

Option B - Using Node.js:
```bash
npx serve . -p 3000
```

Option C - Docker:
```bash
docker run -p 3000:80 -v $(pwd)/web-ui:/usr/share/nginx/html nginx
```

### 3. Connect

Open the web UI in your browser and enter:
- Gateway URL: `ws://localhost:8080` (or your remote server)

## Features

### Profiles
- Create, edit, delete profiles
- Import/export profiles
- Sync profiles across devices

### Servers
- Add servers from catalog, OCI, or local files
- Remove servers from profiles
- Configure server settings
- Enable/disable tools

### Tool Management
- Browse available tools
- Enable/disable tools per server
- Call tools directly

## Configuration

Create a `config.json` file:

```json
{
  "gatewayUrl": "ws://localhost:8080",
  "defaultProfile": "vohefett",
  "profilesDir": "~/.docker/mcp/profiles"
}
```

## Deployment

### Mac
```bash
# Using OrbStack
orb start
export DOCKER_HOST=unix://$HOME/.orbstack/run/docker.sock
cd web-ui && python3 -m http.server 3000
```

### Linux/Unraid/VPS
```bash
# Using Docker CE
systemctl start docker
export DOCKER_MCP_IN_CONTAINER=1
cd web-ui && python3 -m http.server 3000
```

### iOS/Mobile
The web UI is responsive and works on mobile browsers. For a native app:
1. Wrap the web UI in a WebView
2. Use Capacitor or Cordova
3. Connect to your remote gateway

## Sync Across Devices

Use Git or a shared filesystem to sync profiles:

```bash
# On each device
git clone <your-profile-repo> ~/.docker/mcp/profiles
cd ~/.docker/mcp/profiles
# Make changes, commit, push
```

The web UI can be configured to watch for changes and reload automatically.

## Architecture

```
┌─────────────┐    ┌─────────────────┐    ┌─────────────┐
│   Browser    │───▶│  Web UI (HTML/JS) │───▶│  MCP Gateway │
│ (Mac/iOS)    │    │   (Static files)  │    │ (Streaming)  │
└─────────────┘    └─────────────────┘    └─────────────┘
                                            │
                                            ▼
                                    ┌─────────────┐
                                    │ Docker/Podman│
                                    │  Containers  │
                                    └─────────────┘
```

## API

The web UI communicates with the MCP Gateway using the streaming transport protocol.

### Connect
```javascript
const socket = new WebSocket('ws://localhost:8080');
```

### List Tools
```javascript
{
  "type": "list_tools",
  "profile": "vohefett"
}
```

### Call Tool
```javascript
{
  "type": "call_tool",
  "name": "github.list_repos",
  "arguments": {}
}
```

## Customization

Edit `index.html` and `app.js` to customize the UI:
- Add your own MCP servers
- Customize the tool list
- Add authentication
- Brand with your logo

## Security

- Use HTTPS for remote connections
- Enable authentication in the gateway
- Restrict which tools are available
- Use firewalls to limit access to your gateway

## License

MIT License - same as the parent project.
