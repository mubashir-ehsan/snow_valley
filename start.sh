#!/usr/bin/env bash
# Serve Snow Valley locally. ES modules require http:// rather than file://.
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8123}"

echo "Starting Snow Valley at http://localhost:${PORT}"
echo "Press Ctrl+C to stop."
python3 -m http.server "$PORT" --bind 127.0.0.1
