#!/usr/bin/env bash
set -euo pipefail

PLUGIN_NAME="multi-ai-usage-dashboard"
REPO_SLUG="fengshadu-star/multi-ai-usage-dashboard"
TARGET_DIR="${HOME}/.gemini/config/plugins/${PLUGIN_NAME}"

echo "============================================================"
echo "  Multi-AI Usage Dashboard One-Click Installer"
echo "============================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[Error] Node.js not found. Please install Node.js 22.5+ from https://nodejs.org/"
  exit 1
fi

NODE_VER=$(node -v | sed 's/^v//')
MAJOR=$(echo "$NODE_VER" | cut -d. -f1)
MINOR=$(echo "$NODE_VER" | cut -d. -f2)
if [ "$MAJOR" -lt 22 ] || { [ "$MAJOR" -eq 22 ] && [ "$MINOR" -lt 5 ]; }; then
  echo "[Error] Node.js v$NODE_VER detected. Node.js >= 22.5.0 is required (for node:sqlite)."
  exit 1
fi
echo "[OK] Node.js v$NODE_VER"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || pwd)"
TMP_DIR=""
cleanup() {
  if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

if [ -f "${SCRIPT_DIR}/plugin.json" ]; then
  SOURCE_DIR="$SCRIPT_DIR"
  echo "[Info] Installing from local folder: $SOURCE_DIR"
else
  TMP_DIR=$(mktemp -d)
  echo "[Info] Downloading latest package from GitHub ($REPO_SLUG)..."
  curl -fsSL "https://github.com/${REPO_SLUG}/archive/refs/heads/main.zip" -o "${TMP_DIR}/repo.zip"
  unzip -q "${TMP_DIR}/repo.zip" -d "$TMP_DIR"
  SOURCE_DIR=$(find "$TMP_DIR" -maxdepth 1 -mindepth 1 -type d | head -n 1)
fi

mkdir -p "$TARGET_DIR"
cp -R "${SOURCE_DIR}/." "$TARGET_DIR/"
rm -rf "${TARGET_DIR}/.git"

cd "$TARGET_DIR"
if [ ! -d "node_modules/@modelcontextprotocol/sdk" ]; then
  echo "[Info] Installing production dependencies..."
  npm install --omit=dev
fi
if [ ! -f "dist/app.html" ]; then
  if [ ! -d "node_modules/esbuild" ]; then
    npm install
  fi
  node src/build.mjs
fi

echo ""
echo "============================================================"
echo "  Installed successfully to: $TARGET_DIR"
echo "  Restart Antigravity (or enable in Customizations -> Plugins)"
echo "  and ask: 打开多 AI 用量看板"
echo "============================================================"
