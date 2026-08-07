#!/usr/bin/env node
/**
 * MCP Gateway Web UI - Backend Proxy Server
 * 
 * This server acts as a bridge between the web UI and the Docker MCP CLI.
 * It exposes a REST API that the frontend can use to execute MCP commands.
 * 
 * Usage:
 *   node server.js [--port 3000] [--gateway-url ws://localhost:8080]
 * 
 * Then open http://localhost:3000 in your browser.
 */

const express = require('express');
const { execFileSync, spawn } = require('child_process');
const path = require('path');
const cors = require('cors');
const WebSocket = require('ws');

// Parse command line arguments
const args = require('minimist')(process.argv.slice(2));
const PORT = args.port || args.p || 3000;
const GATEWAY_URL = args['gateway-url'] || args.g || process.env.GATEWAY_URL || 'https://mcp.heil.haus/mcp';
const HOST = args.host || '127.0.0.1';
const MCP_COMMAND = args['mcp-command'] || process.env.MCP_COMMAND || 'docker';
const MCP_BASE_ARGS = MCP_COMMAND === 'docker' ? ['mcp'] : [];
const RUNTIME = args.runtime || process.env.MCP_RUNTIME || 'docker';

// Create Express app
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// Ensure Docker MCP CLI is available
function checkMcpCli() {
    try {
        execFileSync(MCP_COMMAND, [...MCP_BASE_ARGS, '--version'], { encoding: 'utf8' });
        return true;
    } catch (error) {
        return false;
    }
}

// Helper to execute MCP commands
function runMcpCommand(command, args = []) {
    return new Promise((resolve, reject) => {
        // Set environment for non-Docker Desktop usage
        const env = {
            ...process.env,
            DOCKER_MCP_IN_CONTAINER: '1'
        };

        if (RUNTIME === 'podman' && process.env.CONTAINER_HOST && !process.env.DOCKER_HOST) {
            env.DOCKER_HOST = process.env.CONTAINER_HOST;
        }

        const child = spawn(MCP_COMMAND, [...MCP_BASE_ARGS, command, ...args], { env });
        let stdout = '';
        let stderr = '';

        child.stdout.on('data', chunk => {
            stdout += chunk.toString();
        });

        child.stderr.on('data', chunk => {
            stderr += chunk.toString();
        });

        child.on('error', error => {
            reject({
                error: error.message,
                stdout,
                stderr
            });
        });

        child.on('close', code => {
            if (code !== 0) {
                return reject({
                    error: `${MCP_COMMAND} exited with code ${code}`,
                    stdout,
                    stderr
                });
            }
            
            try {
                // Try to parse as JSON
                const result = JSON.parse(stdout);
                resolve(result);
            } catch (e) {
                // Return raw output
                resolve({ output: stdout });
            }
        });
    });
}

// API Routes
// ----------

// GET /api/status - Check if gateway is accessible
app.get('/api/status', async (req, res) => {
    try {
        const cli = checkMcpCli();
        await runMcpCommand('version');
        res.json({ status: 'ok', cli, runtime: RUNTIME, gatewayUrl: GATEWAY_URL });
    } catch (error) {
        res.status(500).json({ 
            status: 'error', 
            message: 'Docker MCP CLI not found or not working',
            error: error.error
        });
    }
});

// GET /api/profiles - List all profiles
app.get('/api/profiles', async (req, res) => {
    try {
        const result = await runMcpCommand('profile', ['list', '--format', 'json']);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error, stderr: error.stderr });
    }
});

// POST /api/profiles - Create a new profile
app.post('/api/profiles', async (req, res) => {
    try {
        const { name, description } = req.body;
        
        if (!name) {
            return res.status(400).json({ error: 'Profile name is required' });
        }
        
        const result = await runMcpCommand('profile', ['create', '--name', name]);
        res.json({ success: true, name, result });
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// GET /api/profiles/:name - Get profile details
app.get('/api/profiles/:name', async (req, res) => {
    try {
        const { name } = req.params;
        const result = await runMcpCommand('profile', ['show', name, '--format', 'json']);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// DELETE /api/profiles/:name - Remove a profile
app.delete('/api/profiles/:name', async (req, res) => {
    try {
        const { name } = req.params;
        const result = await runMcpCommand('profile', ['remove', name]);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// GET /api/profiles/:name/servers - List servers in a profile
app.get('/api/profiles/:name/servers', async (req, res) => {
    try {
        const { name } = req.params;
        const result = await runMcpCommand('profile', ['server', 'ls', '--filter', `profile=${name}`, '--format', 'json']);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// POST /api/profiles/:name/servers - Add server to profile
app.post('/api/profiles/:name/servers', async (req, res) => {
    try {
        const { name } = req.params;
        const { server } = req.body;
        
        if (!server) {
            return res.status(400).json({ error: 'Server reference is required' });
        }
        
        const result = await runMcpCommand('profile', ['server', 'add', name, '--server', server]);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// DELETE /api/profiles/:name/servers/:serverName - Remove server from profile
app.delete('/api/profiles/:name/servers/:serverName', async (req, res) => {
    try {
        const { name, serverName } = req.params;
        const result = await runMcpCommand('profile', ['server', 'remove', name, serverName]);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// GET /api/catalog - List catalogs
app.get('/api/catalog', async (req, res) => {
    try {
        const result = await runMcpCommand('catalog', ['list', '--format', 'json']);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// GET /api/catalog/:catalog/servers - List servers in a catalog
app.get('/api/catalog/:catalog/servers', async (req, res) => {
    try {
        const { catalog } = req.params;
        const result = await runMcpCommand('catalog', ['server', 'ls', catalog, '--format', 'json']);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// GET /api/tools - List all tools
app.get('/api/tools', async (req, res) => {
    try {
        const result = await runMcpCommand('tools', ['ls', '--format', 'json']);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// POST /api/tools/:name/call - Call a tool
app.post('/api/tools/:name/call', async (req, res) => {
    try {
        const { name } = req.params;
        const { arguments: toolArgs = {} } = req.body;
        
        const args = ['call', name, ...Object.entries(toolArgs).map(([k, v]) => `${k}=${v}`)];
        const result = await runMcpCommand('tools', args);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.error, stderr: error.stderr });
    }
});

// POST /api/profiles/:name/tools/enable - Enable tools
app.post('/api/profiles/:name/tools/enable', async (req, res) => {
    try {
        const { name } = req.params;
        const { tools = [] } = req.body;
        
        const args = ['tools', name];
        args.push(...tools.map(t => `--enable=${t}`));

        const result = await runMcpCommand('profile', args);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// POST /api/profiles/:name/tools/disable - Disable tools
app.post('/api/profiles/:name/tools/disable', async (req, res) => {
    try {
        const { name } = req.params;
        const { tools = [] } = req.body;
        
        const args = ['tools', name];
        args.push(...tools.map(t => `--disable=${t}`));

        const result = await runMcpCommand('profile', args);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ error: error.error });
    }
});

// GET /api/config - Get configuration
app.get('/api/config', (req, res) => {
    res.json({
        gatewayUrl: GATEWAY_URL,
        port: PORT,
        runtime: RUNTIME
    });
});

// ============================================
// Gateway Proxy (WebSocket to HTTP bridge)
// ============================================

// This would connect to the actual MCP gateway streaming transport
// and bridge it to WebSocket for the frontend

const server = app.listen(PORT, HOST, () => {
    console.log(`
  MCP Gateway Web UI
  ==================
  Server running at: http://${HOST}:${PORT}
  Gateway URL: ${GATEWAY_URL}
  
  Press Ctrl+C to stop
`);
});

// WebSocket server for real-time gateway communication
const wss = new WebSocket.Server({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
    console.log('WebSocket client connected');
    
    ws.on('message', (message) => {
        console.log('Received:', message.toString());
        
        // In a real implementation, this would forward to the MCP gateway
        // and return responses
        
        try {
            const data = JSON.parse(message);
            
            // Handle different message types
            switch (data.type) {
                case 'list_profiles':
                    runMcpCommand('profile', ['list', '--format', 'json'])
                        .then(result => ws.send(JSON.stringify({ type: 'profiles', data: result })))
                        .catch(error => ws.send(JSON.stringify({ type: 'error', error: error.error })));
                    break;
                    
                case 'get_profile':
                    runMcpCommand('profile', ['show', data.profile, '--format', 'json'])
                        .then(result => ws.send(JSON.stringify({ type: 'profile', data: result })))
                        .catch(error => ws.send(JSON.stringify({ type: 'error', error: error.error })));
                    break;
                    
                case 'list_tools':
                    runMcpCommand('tools', ['ls', '--format', 'json'])
                        .then(result => ws.send(JSON.stringify({ type: 'tools', data: result })))
                        .catch(error => ws.send(JSON.stringify({ type: 'error', error: error.error })));
                    break;
                    
                default:
                    ws.send(JSON.stringify({ type: 'error', error: 'Unknown message type' }));
            }
        } catch (error) {
            ws.send(JSON.stringify({ type: 'error', error: 'Invalid message format' }));
        }
    });
    
    ws.on('close', () => {
        console.log('WebSocket client disconnected');
    });
});

// ============================================
// Serve Frontend
// ============================================

// Serve the main HTML file
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('\nShutting down...');
    server.close(() => {
        console.log('Server stopped');
        process.exit(0);
    });
    
    // Force shutdown after 5 seconds
    setTimeout(() => {
        console.log('Forcing shutdown');
        process.exit(1);
    }, 5000);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (error) => {
    console.error('Unhandled rejection:', error);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught exception:', error);
});
