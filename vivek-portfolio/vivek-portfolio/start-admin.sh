#!/usr/bin/env bash
# Private admin panel - serves on 127.0.0.1 only (not on the internet).
# Usage:  ./start-admin.sh          (port 8080)
#         ./start-admin.sh 9000     (custom port)
set -e
cd "$(dirname "$0")"
PORT="${1:-8080}"
echo ""
echo "  Private admin panel:  http://127.0.0.1:$PORT/admin.html"
echo "  Public preview:      http://127.0.0.1:$PORT/"
echo ""
echo "  Ctrl+C se band karein."
echo ""
exec python3 -m http.server "$PORT" --bind 127.0.0.1
