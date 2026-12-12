#!/usr/bin/env bash
# Start the Blender MCP socket bridge (headless Blender on 127.0.0.1:9876).
set -euo pipefail
cd "$(dirname "$0")/.."
exec /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender_socket.py
