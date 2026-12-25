#!/bin/bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
if command -v python3 >/dev/null 2>&1 && [ -f "./iniciar.py" ]; then
  exec python3 ./iniciar.py
fi
if [ -f "./index.html" ]; then
  open "./index.html"
else
  echo "Error: no se encontró ./index.html junto al lanzador." >&2
  exit 1
fi
