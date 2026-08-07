// MCP Gateway Web UI - Fleet Control
// Connects to Docker MCP Gateway via streaming transport

// ============================================
// State Management
// ============================================

const state = {
    connected: false,
    socket: null,
    // Default: Pi Bifrost MCP gateway (public). Override in Settings or localStorage.
    gatewayUrl: localStorage.getItem('gatewayUrl') || 'https://mcp.heil.haus/mcp',
    currentProfile: localStorage.getItem('currentProfile') || 'vohefett',
    profiles: [],
    servers: [],
    tools: [],
    devices: [],
    catalog: [],
    autoSync: localStorage.getItem('autoSync') === 'true',
    storageType: localStorage.getItem('storageType') || 'local'
};

// ============================================
// Utility Functions
// ============================================

function showPage(pageName) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(page => {
        page.style.display = 'none';
    });
    
    // Show selected page
    const page = document.getElementById(`${pageName}Page`);
    if (page) {
        page.style.display = 'block';
    }
    
    // Update nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.page === pageName) {
            item.classList.add('active');
        }
    });
    
    // Refresh page content
    if (pageName === 'profiles') loadProfiles();
    if (pageName === 'servers') loadServers();
    if (pageName === 'tools') loadTools();
    if (pageName === 'devices') loadDevices();
}

function showModal(modalId) {
    document.getElementById(modalId).style.display = 'flex';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease-out reverse';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function setStatus(status, type = 'disconnected') {
    const indicator = document.getElementById('statusIndicator');
    const text = document.getElementById('statusText');
    
    indicator.className = 'status-indicator';
    if (type !== 'disconnected') {
        indicator.classList.add(type);
    }
    
    text.textContent = status;
    
    // Update connection panel visibility
    const connectionPanel = document.getElementById('connectionPanel');
    const pages = document.querySelectorAll('.page');
    
    if (type === 'connected') {
        connectionPanel.style.display = 'none';
        pages.forEach(p => p.style.display = 'none');
        showPage('profiles');
    } else {
        // Only show connection panel if we're not on a page that works offline
        if (state.connected) {
            connectionPanel.style.display = 'none';
        } else {
            connectionPanel.style.display = 'block';
            pages.forEach(p => p.style.display = 'none');
        }
    }
}

// ============================================
// WebSocket Connection
// ============================================

function connect() {
    const url = document.getElementById('gatewayUrl').value || state.gatewayUrl;
    const profile = document.getElementById('profileSelect').value || state.currentProfile;
    
    if (!url) {
        showToast('Please enter a gateway URL', 'error');
        return;
    }
    
    // Update state
    state.gatewayUrl = url;
    state.currentProfile = profile;
    localStorage.setItem('gatewayUrl', url);
    localStorage.setItem('currentProfile', profile);
    
    setStatus('Connecting...', 'connecting');
    
    // Clean up existing connection
    if (state.socket) {
        state.socket.close();
    }
    
    try {
        // Note: MCP streaming transport typically uses HTTP/SSE, not raw WebSocket
        // For now, we'll use a simple HTTP-based approach
        // Real implementation would need to handle MCP's streaming transport protocol
        
        // For demo purposes, we'll simulate a connection
        // In production, you'd connect to the actual gateway streaming endpoint
        
        // Try to connect via the Docker MCP CLI first to verify gateway is running
        verifyGatewayConnection(url, profile);
        
    } catch (error) {
        console.error('Connection error:', error);
        setStatus('Connection failed', 'error');
        showToast(`Failed to connect: ${error.message}`, 'error');
    }
}

async function verifyGatewayConnection(url, profile) {
    try {
        new URL(url);
        await apiRequest('/api/status');
        state.connected = true;
        setStatus('Connected', 'connected');
        showToast('Connected to gateway', 'success');
        await loadProfiles();
    } catch (error) {
        setStatus('Connection failed', 'error');
        showToast(error.message || 'Invalid URL or connection refused', 'error');
    }
}

function disconnect() {
    if (state.socket) {
        state.socket.close();
        state.socket = null;
    }
    state.connected = false;
    setStatus('Disconnected', 'disconnected');
    showToast('Disconnected from gateway');
}

// ============================================
// CLI Command Proxy
// ============================================

async function apiRequest(path, options = {}) {
    const response = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...options
    });

    const text = await response.text();
    let data = {};

    if (text) {
        try {
            data = JSON.parse(text);
        } catch (error) {
            data = { output: text };
        }
    }

    if (!response.ok) {
        throw new Error(data.error || data.message || `Request failed: ${response.status}`);
    }

    return data;
}

async function runMcpCommand(command, args = []) {
    console.log('Running MCP command:', 'docker mcp', command, ...args);

    if (command === 'profile' && args[0] === 'list') {
        return apiRequest('/api/profiles');
    }

    if (command === 'profile' && args[0] === 'show') {
        return apiRequest(`/api/profiles/${encodeURIComponent(args[1])}`);
    }

    if (command === 'profile' && args[0] === 'create') {
        const name = args[args.indexOf('--name') + 1];
        return apiRequest('/api/profiles', {
            method: 'POST',
            body: JSON.stringify({ name })
        });
    }

    if (command === 'profile' && args[0] === 'server' && args[1] === 'add') {
        const profile = args[2];
        const server = args[args.indexOf('--server') + 1];
        return apiRequest(`/api/profiles/${encodeURIComponent(profile)}/servers`, {
            method: 'POST',
            body: JSON.stringify({ server })
        });
    }

    if (command === 'profile' && args[0] === 'server' && args[1] === 'ls') {
        const filter = args.find(arg => arg.startsWith('profile='));
        const profile = filter ? filter.split('=')[1] : state.currentProfile;
        return apiRequest(`/api/profiles/${encodeURIComponent(profile)}/servers`);
    }

    if (command === 'catalog' && args[0] === 'server' && args[1] === 'ls') {
        const catalog = args[2] || 'mcp/docker-mcp-catalog:latest';
        return apiRequest(`/api/catalog/${encodeURIComponent(catalog)}/servers`);
    }

    if (command === 'tools' && args[0] === 'ls') {
        return apiRequest('/api/tools');
    }

    if (command === 'profile' && args[0] === 'tools') {
        const profile = args[1];
        const enable = args.filter(arg => arg.startsWith('--enable=')).map(arg => arg.slice('--enable='.length));
        const disable = args.filter(arg => arg.startsWith('--disable=')).map(arg => arg.slice('--disable='.length));

        if (enable.length > 0) {
            return apiRequest(`/api/profiles/${encodeURIComponent(profile)}/tools/enable`, {
                method: 'POST',
                body: JSON.stringify({ tools: enable })
            });
        }

        if (disable.length > 0) {
            return apiRequest(`/api/profiles/${encodeURIComponent(profile)}/tools/disable`, {
                method: 'POST',
                body: JSON.stringify({ tools: disable })
            });
        }
    }

    throw new Error(`Unsupported command: docker mcp ${command} ${args.join(' ')}`);
}

function normalizeProfiles(result) {
    return Array.isArray(result) ? result : (result.profiles || []);
}

function getServerSnapshot(server) {
    return server.snapshot && server.snapshot.server ? server.snapshot.server : server;
}

function getServerName(server) {
    const snapshot = getServerSnapshot(server);
    return snapshot.name || server.name || server.id || server.image || 'unknown';
}

function getServerTitle(server) {
    const snapshot = getServerSnapshot(server);
    return snapshot.title || snapshot.name || server.name || server.id || 'Unknown server';
}

function getServerDescription(server) {
    const snapshot = getServerSnapshot(server);
    return snapshot.description || server.description || '';
}

function normalizeServers(result) {
    if (Array.isArray(result)) {
        return result.flatMap(profile => profile.servers || []);
    }
    return result.servers || [];
}

function normalizeCatalogServers(result) {
    return (result.servers || []).map(server => getServerSnapshot(server));
}

function normalizeTools(result) {
    return Array.isArray(result) ? result : (result.tools || []);
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function jsArg(value) {
    return escapeHtml(JSON.stringify(String(value ?? '')));
}

// ============================================
// Profile Management
// ============================================

async function loadProfiles() {
    if (!state.connected) {
        setStatus('Not connected', 'error');
        return;
    }
    
    const profileGrid = document.getElementById('profileGrid');
    profileGrid.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const result = await runMcpCommand('profile', ['list', '--format', 'json']);
        const profiles = normalizeProfiles(result);
        
        state.profiles = profiles;
        
        if (profiles.length === 0) {
            profileGrid.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">📁</div>
                    <div class="empty-state-title">No profiles found</div>
                    <p>Create your first profile to get started</p>
                </div>
            `;
            return;
        }
        
        const profileSelect = document.getElementById('profileSelect');
        profileSelect.innerHTML = profiles.map(profile => {
            const id = profile.id || profile.name;
            const label = profile.name || profile.id;
            return `<option value="${escapeHtml(id)}" ${id === state.currentProfile ? 'selected' : ''}>${escapeHtml(label)}</option>`;
        }).join('');

        profileGrid.innerHTML = profiles.map(profile => {
            const id = profile.id || profile.name;
            const label = profile.name || profile.id;
            return `
            <div class="profile-card ${id === state.currentProfile ? 'active' : ''}" 
                 onclick="selectProfile(${jsArg(id)})">
                <div class="profile-name">${escapeHtml(label)}</div>
                <div class="profile-meta">${escapeHtml(profile.description || `${(profile.servers || []).length} servers`)}</div>
            </div>
        `;
        }).join('');
        
    } catch (error) {
        profileGrid.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <div class="empty-state-title">Failed to load profiles</div>
                <p>${error.message}</p>
            </div>
        `;
    }
}

function selectProfile(profileName) {
    state.currentProfile = profileName;
    localStorage.setItem('currentProfile', profileName);
    
    // Update UI
    document.querySelectorAll('.profile-card').forEach(card => {
        card.classList.remove('active');
        if (card.textContent.includes(profileName)) {
            card.classList.add('active');
        }
    });
    
    // Load servers for this profile
    loadServers();
    
    showToast(`Switched to profile: ${profileName}`);
}

function showNewProfileModal() {
    document.getElementById('newProfileName').value = '';
    document.getElementById('newProfileDescription').value = '';
    showModal('newProfileModal');
}

async function createProfile() {
    const name = document.getElementById('newProfileName').value.trim();
    const description = document.getElementById('newProfileDescription').value.trim();
    
    if (!name) {
        showToast('Please enter a profile name', 'error');
        return;
    }
    
    try {
        // Create the profile
        await runMcpCommand('profile', ['create', '--name', name]);
        
        if (description) {
            // Set description (if supported)
            // await runMcpCommand('profile', ['config', name, '--set', 'description=' + description]);
        }
        
        closeModal('newProfileModal');
        showToast(`Profile '${name}' created!`, 'success');
        loadProfiles();
        
    } catch (error) {
        showToast(`Failed to create profile: ${error.message}`, 'error');
    }
}

function filterProfiles() {
    const query = document.getElementById('profileSearch').value.toLowerCase();
    const cards = document.querySelectorAll('.profile-card');
    
    cards.forEach(card => {
        const name = card.querySelector('.profile-name').textContent.toLowerCase();
        const description = card.querySelector('.profile-meta').textContent.toLowerCase();
        const visible = name.includes(query) || description.includes(query);
        card.style.display = visible ? '' : 'none';
    });
}

// ============================================
// Server Management
// ============================================

async function loadServers() {
    if (!state.connected || !state.currentProfile) {
        return;
    }
    
    const serverList = document.getElementById('serverList');
    serverList.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        // Get servers in current profile
        const result = await runMcpCommand('profile', ['show', state.currentProfile, '--format', 'json']);
        const servers = normalizeServers(result);
        
        state.servers = servers;
        
        if (servers.length === 0) {
            serverList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">🔧</div>
                    <div class="empty-state-title">No servers in this profile</div>
                    <p>Add servers from the catalog or create custom ones</p>
                </div>
            `;
            return;
        }
        
        // Get catalog for more details
        const catalog = await loadCatalog();
        
        serverList.innerHTML = servers.map(server => {
            const serverName = getServerName(server);
            const catalogServer = catalog.find(s => s.name === serverName);
            const description = catalogServer ? catalogServer.description : getServerDescription(server) || 'No description';
            
            return `
                <div class="server-item" onclick="selectServer(${jsArg(serverName)})">
                    <div class="server-icon">${getServerIcon(serverName)}</div>
                    <div class="server-info">
                        <div class="server-name">${escapeHtml(getServerTitle(server))}</div>
                        <div class="server-description">${escapeHtml(description)}</div>
                    </div>
                    <div class="server-status running"></div>
                </div>
            `;
        }).join('');
        
    } catch (error) {
        serverList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <div class="empty-state-title">Failed to load servers</div>
                <p>${error.message}</p>
            </div>
        `;
    }
}

async function loadCatalog() {
    if (state.catalog.length > 0) {
        return state.catalog;
    }
    
    try {
        const result = await runMcpCommand('catalog', ['server', 'ls', 'mcp/docker-mcp-catalog:latest', '--format', 'json']);
        state.catalog = normalizeCatalogServers(result);
        return state.catalog;
    } catch (error) {
        return [];
    }
}

function getServerIcon(name) {
    const icons = {
        github: '🐙',
        slack: '💬',
        notion: '📝',
        filesystem: '📁',
        weather: '☀️',
        docker: '🐳',
        cyberlab: '🛡️'
    };
    return icons[name.toLowerCase()] || '🔧';
}

function showAddServerModal() {
    loadCatalog().then(() => {
        const catalogSelect = document.getElementById('catalogServer');
        catalogSelect.innerHTML = '<option value="">Select a server from catalog...</option>';
        
        state.catalog.forEach(server => {
            const option = document.createElement('option');
            option.value = `catalog://mcp/docker-mcp-catalog/${server.name}`;
            option.textContent = `${server.title || server.name} - ${server.description || ''}`;
            catalogSelect.appendChild(option);
        });
    });
    
    showModal('addServerModal');
}

function updateServerType() {
    const type = document.getElementById('serverType').value;
    
    document.getElementById('catalogGroup').style.display = type === 'catalog' ? '' : 'none';
    document.getElementById('ociGroup').style.display = type === 'oci' ? '' : 'none';
    document.getElementById('localGroup').style.display = type === 'local' ? '' : 'none';
}

async function addServer() {
    const type = document.getElementById('serverType').value;
    let serverRef;
    
    switch (type) {
        case 'catalog':
            serverRef = document.getElementById('catalogServer').value;
            break;
        case 'oci':
            serverRef = document.getElementById('ociImage').value.trim();
            break;
        case 'local':
            serverRef = document.getElementById('localFile').value.trim();
            break;
    }
    
    if (!serverRef) {
        showToast('Please specify a server reference', 'error');
        return;
    }
    
    try {
        await runMcpCommand('profile', ['server', 'add', state.currentProfile, '--server', serverRef]);
        
        closeModal('addServerModal');
        showToast('Server added!', 'success');
        loadServers();
        
    } catch (error) {
        showToast(`Failed to add server: ${error.message}`, 'error');
    }
}

function selectServer(serverName) {
    // Show server details or navigate to tools page filtered by this server
    showPage('tools');
    document.getElementById('toolSearch').value = `server:${serverName}`;
    filterTools();
}

function filterServers() {
    const query = document.getElementById('serverSearch').value.toLowerCase();
    const items = document.querySelectorAll('.server-item');
    
    items.forEach(item => {
        const name = item.querySelector('.server-name').textContent.toLowerCase();
        const description = item.querySelector('.server-description').textContent.toLowerCase();
        const visible = name.includes(query) || description.includes(query);
        item.style.display = visible ? '' : 'none';
    });
}

// ============================================
// Tool Management
// ============================================

async function loadTools() {
    if (!state.connected || !state.currentProfile) {
        return;
    }
    
    const toolGrid = document.getElementById('toolGrid');
    toolGrid.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    
    try {
        const result = await runMcpCommand('tools', ['ls', '--format', 'json']);
        const tools = normalizeTools(result);
        
        state.tools = tools;
        
        if (tools.length === 0) {
            toolGrid.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">⚡</div>
                    <div class="empty-state-title">No tools available</div>
                    <p>Add servers to see their tools here</p>
                </div>
            `;
            return;
        }
        
        toolGrid.innerHTML = tools.map(tool => `
            <div class="tool-item" data-tool-name="${escapeHtml(tool.name)}">
                <div class="tool-icon">🔧</div>
                <div class="tool-name">${escapeHtml(tool.title || tool.name)}</div>
                <div class="tool-enabled" onclick="toggleTool(${jsArg(tool.name)})"></div>
            </div>
        `).join('');
        
    } catch (error) {
        toolGrid.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <div class="empty-state-title">Failed to load tools</div>
                <p>${error.message}</p>
            </div>
        `;
    }
}

async function toggleTool(toolName) {
    // Find the tool element and toggle its state
    const toolItem = document.querySelector(`.tool-item[data-tool-name="${CSS.escape(toolName)}"]`);
    if (!toolItem) {
        showToast(`Tool not found: ${toolName}`, 'error');
        return;
    }

    const enabledIndicator = toolItem.querySelector('.tool-enabled, .tool-disabled');
    
    if (enabledIndicator.classList.contains('tool-enabled')) {
        enabledIndicator.className = 'tool-disabled';
        await runMcpCommand('profile', ['tools', state.currentProfile, `--disable=${toolName}`]);
        showToast(`Disabled: ${toolName}`);
    } else {
        enabledIndicator.className = 'tool-enabled';
        await runMcpCommand('profile', ['tools', state.currentProfile, `--enable=${toolName}`]);
        showToast(`Enabled: ${toolName}`);
    }
}

function refreshTools() {
    loadTools();
    showToast('Refreshing tools...');
}

function filterTools() {
    const query = document.getElementById('toolSearch').value.toLowerCase();
    const items = document.querySelectorAll('.tool-item');
    
    items.forEach(item => {
        const name = item.querySelector('.tool-name').textContent.toLowerCase();
        const visible = name.includes(query) || 
                       (query.includes('server:') && name.includes(query.split(':')[1]));
        item.style.display = visible ? '' : 'none';
    });
}

// ============================================
// Device Sync
// ============================================

function loadDevices() {
    // In a real implementation, this would query connected devices
    // For now, show static info
    
    const devicesList = document.getElementById('devicesList');
    
    devicesList.innerHTML = `
        <div class="server-list">
            <div class="server-item">
                <div class="server-icon">💻</div>
                <div class="server-info">
                    <div class="server-name">Mac (Local)</div>
                    <div class="server-description">OrbStack Runtime</div>
                </div>
                <span class="device-badge mac">Mac</span>
            </div>
            <div class="server-item">
                <div class="server-icon">🖥️</div>
                <div class="server-info">
                    <div class="server-name">Panzer (Unraid)</div>
                    <div class="server-description">Docker CE</div>
                </div>
                <span class="device-badge unraid">Unraid</span>
            </div>
            <div class="server-item">
                <div class="server-icon">🌐</div>
                <div class="server-info">
                    <div class="server-name">VPS</div>
                    <div class="server-description">Remote Gateway Instance</div>
                </div>
                <span class="device-badge vps">VPS</span>
            </div>
        </div>
    `;
}

function toggleAutoSync() {
    state.autoSync = !state.autoSync;
    localStorage.setItem('autoSync', state.autoSync);
}

function setStorage(type) {
    state.storageType = type;
    localStorage.setItem('storageType', type);
    showToast(`Storage set to: ${type}`);
}

// ============================================
// Settings
// ============================================

function loadSettings() {
    document.getElementById('settingsGatewayUrl').value = state.gatewayUrl;
    document.getElementById('settingsDefaultProfile').value = state.currentProfile;
    document.getElementById('settingsPort').value = '8080';
    document.getElementById('autoSync').checked = state.autoSync;
}

// ============================================
// Form Handling
// ============================================

document.getElementById('connectForm').addEventListener('submit', (e) => {
    e.preventDefault();
    connect();
});

document.getElementById('serverType').addEventListener('change', updateServerType);

// Initialize
function init() {
    // Load settings
    loadSettings();
    
    // Set up navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            showPage(item.dataset.page);
        });
    });
    
    // Update server type display
    updateServerType();
    
    // Show initial page based on connection state
    if (state.connected) {
        showPage('profiles');
    } else {
        document.getElementById('connectionPanel').style.display = 'block';
    }
}

// Start the app
init();
