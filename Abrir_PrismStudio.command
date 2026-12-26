#!/bin/bash
set -euo pipefail
SCRIPT_PATH="${BASH_SOURCE[0]:-$0}"
HOPS=0
while [ -L "$SCRIPT_PATH" ]; do
  HOPS=$((HOPS + 1))
  if [ "$HOPS" -gt 40 ]; then
    echo "Error: demasiados enlaces simbólicos al resolver el lanzador." >&2
    exit 1
  fi
  case "$SCRIPT_PATH" in
    -*) SCRIPT_PATH="./$SCRIPT_PATH" ;;
  esac
  SCRIPT_DIR="$(cd -P -- "$(dirname -- "$SCRIPT_PATH")" >/dev/null 2>&1 && pwd)"
  SCRIPT_TARGET="$(readlink "$SCRIPT_PATH")"
  case "$SCRIPT_TARGET" in
    /*) SCRIPT_PATH="$SCRIPT_TARGET" ;;
    *) SCRIPT_PATH="$SCRIPT_DIR/$SCRIPT_TARGET" ;;
  esac
done
SCRIPT_DIR="$(cd -P -- "$(dirname -- "$SCRIPT_PATH")" >/dev/null 2>&1 && pwd)"
cd -- "$SCRIPT_DIR"
if command -v python3 >/dev/null 2>&1 && [ -f "./iniciar.py" ]; then
  exec python3 ./iniciar.py
fi
if [ -f "./index.html" ]; then
  open "./index.html"
else
  echo "Error: no se encontró ./index.html junto al lanzador." >&2
  exit 1
fi
