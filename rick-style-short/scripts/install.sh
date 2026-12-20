#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "==> Setting up rick-style-short (CPU-Only Linux Edition) in: $ROOT_DIR"

echo "==> Installing lightweight Python packages (no GPU/torch bloat)..."
python3 -m pip install -r "$ROOT_DIR/requirements.txt" || echo "Warning: pip install encountered an issue."

echo "==> Installing Node.js 3D engine (three + playwright-core)..."
if command -v npm >/dev/null 2>&1; then
  (cd "$ROOT_DIR/engine" && npm install)
  (cd "$ROOT_DIR/engine" && npx playwright-core install chromium) || echo "Warning: run 'npx playwright-core install-deps chromium' if shared libs are missing."
else
  echo "ERROR: Node.js 18+ required. Install Node.js first."
fi

echo "==> Checking FFmpeg..."
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Warning: ffmpeg missing. Install via your package manager (apt/pacman/dnf)."
fi

echo "==> Profiling machine & locking CPU-safe defaults..."
python3 "$ROOT_DIR/scripts/profile_vm.py"

echo ""
echo "Ready! Quick test (uses < 1 GB RAM, 2-core CPU safe):"
echo "  python3 tools/check_story.py --story scripts/example_story.json"
echo "  python3 scripts/build_video.py --story scripts/example_story.json --mode still --tts edge"
