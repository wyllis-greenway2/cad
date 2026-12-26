#!/usr/bin/env bash
# The 3D step of the scan trial: camera positions and points from the newest scan in scans/ (`q_photo_to_cad`).
#   bash prototypes/scan-3d/run.sh              the newest saved scan
#   bash prototypes/scan-3d/run.sh scans/<name>  that one
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"

scan="${1:-}"
if [ -z "$scan" ]; then
  # (scan.json is written last, so a folder that has it is a whole scan; the names are dates, so the last is the newest)
  for f in "$root"/scans/*/scan.json; do [ -e "$f" ] && scan="$(dirname "$f")"; done
fi
if [ -z "$scan" ]; then echo "No saved scan in $root/scans/. Save one from Scan 2 first."; exit 1; fi

venv="$here/.venv"
if ! "$venv/bin/python" -c "import pycolmap" 2>/dev/null; then
  echo "First run: getting COLMAP (about 150 MB, kept in prototypes/scan-3d/.venv)…"
  rm -rf "$venv"
  if ! python3 -m venv "$venv"; then
    rm -rf "$venv"
    echo; echo "Python's venv is missing. Install it, then run this again:"; echo "  sudo apt install python3-venv"; exit 1
  fi
  "$venv/bin/pip" install --quiet pycolmap==4.2.1
fi

echo "Scan: $scan"
exec "$venv/bin/python" "$here/reconstruct.py" "$scan"
