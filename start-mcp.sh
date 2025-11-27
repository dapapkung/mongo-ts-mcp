#!/bin/bash

# MongoDB MCP Server Startup Script
# This script ensures the correct Node.js environment and starts the TypeScript server

# Navigate to project directory (get script's directory)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR" || exit 1

# Try to use nvm if available, otherwise use system node
if [ -f "$HOME/.nvm/nvm.sh" ]; then
    # Load nvm
    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
    
    # Use Node 22.4.1 if available, otherwise use default
    if nvm list | grep -q "v22.4.1"; then
        nvm use 22.4.1 >&2
    fi
fi

# Log startup info to stderr (doesn't interfere with MCP protocol)
echo "[MCP-MONGODB] Starting MongoDB MCP Server..." >&2
echo "[MCP-MONGODB] Working directory: $(pwd)" >&2
echo "[MCP-MONGODB] Node version: $(node --version)" >&2
echo "[MCP-MONGODB] npm version: $(npm --version)" >&2

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "[MCP-MONGODB] WARNING: node_modules not found. Running npm install..." >&2
    npm install >&2
fi

# Start the MCP server with tsx (no build needed!)
exec npx tsx src/index.ts
