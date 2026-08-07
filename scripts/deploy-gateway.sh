#!/usr/bin/env bash
# Deploy Docker MCP Gateway on macOS, Linux, or Unraid
# Supports OrbStack (macOS), Colima (macOS), Docker CE (Linux/Unraid), or podman
# Usage: ./deploy-gateway.sh [profile] [runtime] [port]

set -euo pipefail

# ---- Configuration ----
GATEWAY_REPO="${GATEWAY_REPO:-https://github.com/jborgwardt/mcp-gateway-template-}"
PROFILE_NAME="${1:-vohefett}"
RUNTIME="${2:-auto}"
GATEWAY_PORT="${3:-8080}"
INSTALL_DIR="${INSTALL_DIR:-$HOME/.mcp-gateway}"
DATA_DIR="${DATA_DIR:-$HOME/.docker/mcp}"

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ---- Logging ----
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_header() {
    echo -e "\n${BLUE}=== $1 ===${NC}"
}

# ---- Platform Detection ----
detect_platform() {
    case "$(uname -s)" in
        Darwin)  echo "macos" ;;
        Linux)   
            if grep -qi "unraid" /etc/os-release 2>/dev/null || \
               [ -f /etc/unraid-version ] 2>/dev/null; then
                echo "unraid"
            else
                echo "linux"
            fi ;;
        *)      echo "unknown" ;;
    esac
}

detect_arch() {
    case "$(uname -m)" in
        x86_64) echo "amd64" ;;
        aarch64|arm64) echo "arm64" ;;
        *) echo "amd64" ;;
    esac
}

# ---- Runtime Detection & Installation ----
ensure_runtime() {
    local runtime="$1"
    local platform="$2"
    
    if [ "$runtime" = "auto" ]; then
        # Auto-select based on platform
        if [ "$platform" = "macos" ]; then
            # Check for existing runtimes
            if command -v orb >/dev/null 2>&1; then
                runtime="orbstack"
            elif command -v colima >/dev/null 2>&1; then
                runtime="colima"
            elif command -v podman >/dev/null 2>&1; then
                runtime="podman"
            else
                runtime="orbstack"  # Default for macOS
            fi
        else
            # Linux/Unraid
            if command -v podman >/dev/null 2>&1; then
                runtime="podman"
            elif command -v docker >/dev/null 2>&1; then
                runtime="docker"
            else
                runtime="docker"  # Default for Linux
            fi
        fi
    fi
    
    echo "$runtime"
}

install_orbstack() {
    if command -v orb >/dev/null 2>&1; then
        log_info "OrbStack already installed"
        return 0
    fi
    
    log_header "Installing OrbStack"
    log_info "Downloading OrbStack..."
    curl -fsSL https://orbstack.dev/download | bash
    
    log_info "Starting OrbStack..."
    orb --version
}

install_colima() {
    if command -v colima >/dev/null 2>&1; then
        log_info "Colima already installed"
        return 0
    fi
    
    log_header "Installing Colima"
    
    if ! command -v brew >/dev/null 2>&1; then
        log_error "Homebrew required for Colima. Install it first."
        return 1
    fi
    
    brew install colima docker
    colima --version
}

install_docker() {
    if command -v docker >/dev/null 2>&1; then
        log_info "Docker already installed"
        return 0
    fi
    
    log_header "Installing Docker CE"
    
    local platform="$1"
    
    if [ "$platform" = "macos" ]; then
        log_error "Docker CE not available for macOS. Use OrbStack or Colima."
        return 1
    fi
    
    # Linux installation
    curl -fsSL https://get.docker.com | sh
    
    # Add user to docker group
    if [ "$platform" = "linux" ] && ! groups | grep -q docker; then
        sudo usermod -aG docker $USER
        log_warn "You need to log out and back in for docker group changes to take effect."
    fi
    
    docker --version
}

install_podman() {
    if command -v podman >/dev/null 2>&1; then
        log_info "Podman already installed"
        return 0
    fi
    
    log_header "Installing Podman"
    
    local platform="$1"
    
    if [ "$platform" = "macos" ]; then
        brew install podman
    else
        # Linux
        if command -v dnf >/dev/null 2>&1; then
            sudo dnf -y install podman
        elif command -v apt-get >/dev/null 2>&1; then
            sudo apt-get update && sudo apt-get install -y podman
        elif command -v yum >/dev/null 2>&1; then
            sudo yum install -y podman
        else
            curl -fsSL https://get.podman.io | sh
        fi
    fi
    
    podman --version
}

verify_runtime() {
    local runtime="$1"
    
    case "$runtime" in
        orbstack|orb)
            if ! command -v orb >/dev/null 2>&1; then
                log_error "OrbStack not found. Install it first."
                return 1
            fi
            if ! orb status >/dev/null 2>&1; then
                log_info "Starting OrbStack..."
                orb start
            fi
            ;;
        colima)
            if ! command -v colima >/dev/null 2>&1; then
                log_error "Colima not found. Install it first."
                return 1
            fi
            if ! colima status >/dev/null 2>&1; then
                log_info "Starting Colima..."
                colima start
            fi
            ;;
        docker)
            if ! command -v docker >/dev/null 2>&1; then
                log_error "Docker not found. Install it first."
                return 1
            fi
            if ! docker info >/dev/null 2>&1; then
                log_error "Docker daemon not running. Start it first."
                return 1
            fi
            ;;
        podman)
            if ! command -v podman >/dev/null 2>&1; then
                log_error "Podman not found. Install it first."
                return 1
            fi
            if ! podman info >/dev/null 2>&1; then
                log_info "Starting Podman machine..."
                podman machine start || true
            fi
            if ! podman info >/dev/null 2>&1; then
                log_error "Podman is installed but not running."
                return 1
            fi
            ;;
        *)
            log_error "Unknown runtime: $runtime"
            return 1
            ;;
    esac
    
    return 0
}

configure_runtime_env() {
    local runtime="$1"

    case "$runtime" in
        orbstack|orb)
            export DOCKER_HOST="unix://$HOME/.orbstack/run/docker.sock"
            ;;
        colima)
            export DOCKER_HOST="unix://$HOME/.colima/docker.sock"
            ;;
        podman)
            if [ -n "${CONTAINER_HOST:-}" ]; then
                export DOCKER_HOST="$CONTAINER_HOST"
            else
                local podman_socket
                podman_socket="$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}' 2>/dev/null || true)"
                if [ -n "$podman_socket" ]; then
                    export DOCKER_HOST="unix://$podman_socket"
                else
                    unset DOCKER_HOST
                fi
            fi
            ;;
    esac
}

# ---- Gateway Installation ----
install_gateway_cli() {
    local install_dir="$1"
    
    mkdir -p "$install_dir/bin"
    
    if [ -f "$install_dir/bin/docker-mcp" ]; then
        log_info "Gateway CLI already installed"
        return 0
    fi
    
    log_header "Installing Docker MCP Gateway CLI"
    
    # Build from source
    if [ -d "$ROOT" ]; then
        log_info "Building from local source..."
        cd "$ROOT"
        make docker-mcp
        cp cmd/docker-mcp/docker-mcp "$install_dir/bin/docker-mcp"
    else
        log_info "Cloning and building from GitHub..."
        local tmp_dir=$(mktemp -d)
        git clone --depth 1 "$GATEWAY_REPO" "$tmp_dir"
        cd "$tmp_dir"
        make docker-mcp
        cp cmd/docker-mcp/docker-mcp "$install_dir/bin/docker-mcp"
        rm -rf "$tmp_dir"
    fi
    
    chmod +x "$install_dir/bin/docker-mcp"
    "$install_dir/bin/docker-mcp" --version
}

setup_environment() {
    local runtime="$1"
    local install_dir="$2"
    local profile="$3"
    
    log_header "Setting up environment"
    
    # Add to PATH
    if ! grep -q "$install_dir/bin" "$HOME/.zshrc" 2>/dev/null; then
        echo "export PATH=\"$install_dir/bin:\$PATH\"" >> "$HOME/.zshrc"
        log_info "Added to ~/.zshrc"
    fi
    
    if ! grep -q "$install_dir/bin" "$HOME/.bashrc" 2>/dev/null; then
        echo "export PATH=\"$install_dir/bin:\$PATH\"" >> "$HOME/.bashrc"
        log_info "Added to ~/.bashrc"
    fi
    
    # Export for current session
    export PATH="$install_dir/bin:$PATH"
    
    configure_runtime_env "$runtime"
    
    # Gateway environment
    export DOCKER_MCP_IN_CONTAINER=1
    
    # Enable profiles
    "$install_dir/bin/docker-mcp" feature enable profiles 2>/dev/null || true
    
    # Create profile if it doesn't exist
    if ! "$install_dir/bin/docker-mcp" profile list 2>/dev/null | grep -q "$profile"; then
        log_info "Creating profile: $profile"
        "$install_dir/bin/docker-mcp" profile create --name "$profile"
    fi
}

# ---- Service Management ----
create_systemd_service() {
    local runtime="$1"
    local profile="$2"
    local port="$3"
    local install_dir="$4"
    
    if [ "$(detect_platform)" = "macos" ]; then
        log_warn "Systemd not available on macOS. Use launchd or run manually."
        return 0
    fi
    
    log_header "Creating systemd service"
    
    local service_file="/etc/systemd/system/mcp-gateway.service"
    
    cat > /tmp/mcp-gateway.service <<EOF
[Unit]
Description=Docker MCP Gateway
After=network.target
Requires=network.target

[Service]
Type=simple
Environment=DOCKER_MCP_IN_CONTAINER=1
Environment=PATH=$install_dir/bin:/usr/local/bin:/usr/bin
ExecStart=$install_dir/bin/docker-mcp gateway run --profile $profile --port $port --transport streaming
Restart=always
RestartSec=5
User=$USER

[Install]
WantedBy=multi-user.target
EOF
    
    sudo mv /tmp/mcp-gateway.service "$service_file"
    sudo systemctl daemon-reload
    sudo systemctl enable mcp-gateway.service
    sudo systemctl start mcp-gateway.service
    
    log_info "Service installed and started"
}

start_gateway() {
    local runtime="$1"
    local profile="$2"
    local port="$3"
    local install_dir="$4"
    
    log_header "Starting MCP Gateway"
    
    export DOCKER_MCP_IN_CONTAINER=1
    export PATH="$install_dir/bin:$PATH"
    
    configure_runtime_env "$runtime"
    
    log_info "Starting gateway on port $port with profile '$profile'..."
    log_info "Access at: http://localhost:$port"
    log_info "Transport: streaming"
    log_info "Press Ctrl+C to stop"
    
    "$install_dir/bin/docker-mcp" gateway run --profile "$profile" --port "$port" --transport streaming
}

# ---- Profile Sync ----
sync_profiles() {
    local profile="$1"
    local data_dir="$2"
    local install_dir="$3"
    
    log_header "Syncing profiles"
    
    # Export current profile
    if [ -f "$install_dir/bin/docker-mcp" ]; then
        "$install_dir/bin/docker-mcp" profile export "$profile" "$data_dir/profiles/$profile.yaml"
        log_info "Exported profile: $profile"
    fi
    
    # If you have a Git repo for profiles, you could push here
    # git -C "$data_dir" add profiles/
    # git -C "$data_dir" commit -m "Update profiles"
    # git -C "$data_dir" push
}

# ---- Main ----
main() {
    local platform
    local runtime
    local arch
    
    platform=$(detect_platform)
    arch=$(detect_arch)
    
    log_header "MCP Gateway Deployment"
    log_info "Platform: $platform"
    log_info "Architecture: $arch"
    
    # Get runtime (auto-detect or specify)
    runtime=$(ensure_runtime "$RUNTIME" "$platform")
    log_info "Runtime: $runtime"
    
    # Verify or install runtime
    if ! verify_runtime "$runtime"; then
        case "$runtime" in
            orbstack|orb) install_orbstack ;;
            colima) install_colima ;;
            docker) install_docker "$platform" ;;
            podman) install_podman "$platform" ;;
        esac
        
        if ! verify_runtime "$runtime"; then
            log_error "Failed to install/verify runtime: $runtime"
            exit 1
        fi
    fi
    
    # Create directories
    mkdir -p "$INSTALL_DIR/bin" "$DATA_DIR/profiles" "$DATA_DIR/logs"
    
    # Install gateway CLI
    ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
    install_gateway_cli "$INSTALL_DIR"
    
    # Setup environment
    setup_environment "$runtime" "$INSTALL_DIR" "$PROFILE_NAME"
    
    # Sync profiles
    sync_profiles "$PROFILE_NAME" "$DATA_DIR" "$INSTALL_DIR"
    
    # Create systemd service (Linux only)
    if [ "$platform" != "macos" ]; then
        create_systemd_service "$runtime" "$PROFILE_NAME" "$GATEWAY_PORT" "$INSTALL_DIR"
    fi
    
    # Print summary
    log_header "Deployment Complete!"
    echo ""
    echo "  Runtime:     $runtime"
    echo "  Profile:     $PROFILE_NAME"
    echo "  Gateway:    $INSTALL_DIR/bin/docker-mcp"
    echo "  Data:       $DATA_DIR"
    echo "  Port:       $GATEWAY_PORT"
    echo ""
    
    if [ "$platform" = "macos" ]; then
        echo "  To start manually:"
        echo "    $INSTALL_DIR/bin/docker-mcp gateway run --profile $PROFILE_NAME --port $GATEWAY_PORT --transport streaming"
    else
        echo "  Service:    mcp-gateway.service (systemd)"
        echo "  Status:     sudo systemctl status mcp-gateway.service"
        echo "  Logs:       journalctl -u mcp-gateway.service -f"
    fi
    echo ""
    echo "  Web UI:     http://localhost:$GATEWAY_PORT"
    echo ""
    
    # Start gateway (unless systemd is handling it)
    if [ "$platform" = "macos" ]; then
        start_gateway "$runtime" "$PROFILE_NAME" "$GATEWAY_PORT" "$INSTALL_DIR"
    fi
}

main "$@"
