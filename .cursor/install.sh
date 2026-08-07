#!/usr/bin/env bash
# Idempotent bootstrap for the MCP Gateway Template Cloud Agent environment.
# Runs after the repository is checked out. Safe to run repeatedly.
set -euo pipefail

MODULE="$(awk '/^module/ { print $2; exit }' go.mod)"
if [[ -z "${MODULE}" ]]; then
  echo "ERROR: could not read module path from go.mod" >&2
  exit 1
fi

echo "==> Go toolchain: $(go version)"
echo "==> Module: ${MODULE}"

# --- System packages: Docker engine (the product runs MCP servers as containers) ---
# fuse-overlayfs lets dockerd use an overlay graphdriver inside the Cloud Agent VM.
if ! command -v dockerd >/dev/null 2>&1; then
  echo "==> Installing Docker engine + fuse-overlayfs"
  export DEBIAN_FRONTEND=noninteractive
  sudo apt-get update -qq
  sudo apt-get install -y -qq docker.io fuse-overlayfs
fi
# Allow the agent user to talk to the daemon socket without sudo.
sudo usermod -aG docker "$(id -un)" 2>/dev/null || true
echo "==> Docker: $(docker --version)"

# --- golangci-lint pinned to the version used by the repo's lint stage (Dockerfile) ---
GOLANGCI_LINT_VERSION="v2.8.0"
GOBIN="$(go env GOPATH)/bin"
if ! "${GOBIN}/golangci-lint" version 2>/dev/null | grep -q "${GOLANGCI_LINT_VERSION#v}"; then
  echo "==> Installing golangci-lint ${GOLANGCI_LINT_VERSION}"
  curl -sSfL https://raw.githubusercontent.com/golangci/golangci-lint/master/install.sh \
    | sh -s -- -b "${GOBIN}" "${GOLANGCI_LINT_VERSION}"
fi
echo "==> $("${GOBIN}/golangci-lint" version)"

# --- Warm the build cache and install the CLI as a docker plugin ---
# Dependencies are vendored, so this needs no network for compilation.
echo "==> Building all packages (warms module/build cache)"
CGO_ENABLED=0 go build -mod=vendor ./...

echo "==> Building and installing the docker-mcp CLI plugin"
mkdir -p "${HOME}/.docker/cli-plugins"
CGO_ENABLED=0 go build -mod=vendor -trimpath \
  -ldflags "-s -w -X ${MODULE}/cmd/docker-mcp/version.Version=v0.0.0-dev" \
  -o "${HOME}/.docker/cli-plugins/docker-mcp" ./cmd/docker-mcp

echo "==> install.sh complete"
