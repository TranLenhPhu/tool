#!/bin/bash
# CapCut Automation Pro — ek click me latest version le aao (Mac)
# GitHub se zip download → overwrite → purani version file delete.

REPO="soubickdas-lab/capcut-automation-pro"
BRANCH="master"

# Script khud ko /tmp me copy karke wahan se chalta hai — taaki update ke
# dauran yeh file overwrite hone par script beech me kharab na ho.
if [ "$(basename "$0")" != "capcut-update-runner.sh" ]; then
    SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
    ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
    cp "$0" /tmp/capcut-update-runner.sh
    chmod +x /tmp/capcut-update-runner.sh
    exec /tmp/capcut-update-runner.sh "$ROOT"
fi

ROOT="$1"
cd "$ROOT" || exit 1

die() {
    echo ""
    echo "❌ $1"
    echo ""
    echo "Koi bhi key dabakar window band karein..."
    read -n 1 -s
    exit 1
}

echo "============================================================"
echo "  CapCut Automation Pro — Update"
echo "============================================================"
echo ""
echo "⬇️  GitHub se latest version download ho raha hai..."

TMP="$(mktemp -d)"
curl -L --fail -o "$TMP/update.zip" "https://codeload.github.com/$REPO/zip/refs/heads/$BRANCH" \
    || die "Download fail ho gaya. Internet connection check karein."

unzip -q "$TMP/update.zip" -d "$TMP" || die "Zip extract nahi ho paya."

# Purani version file delete karo
rm -f "$ROOT"/version\ *.txt

# Nayi files copy karo (node_modules aur .git ko chhod kar)
rsync -a --exclude node_modules --exclude .git \
    "$TMP/capcut-automation-pro-$BRANCH/" "$ROOT/" || die "Files copy nahi ho payi."

rm -rf "$TMP"
chmod +x "$ROOT"/mac/*.command 2>/dev/null

# Dependencies update karo (agar package.json badla ho)
export PATH="/usr/local/bin:/opt/homebrew/bin:/opt/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
command -v npm >/dev/null 2>&1 && (cd "$ROOT/app" && npm install --no-audit --no-fund >/dev/null 2>&1)

echo ""
VER_FILE="$(ls "$ROOT"/version\ *.txt 2>/dev/null | head -1)"
if [ -n "$VER_FILE" ]; then
    VER_NAME="$(basename "$VER_FILE")"
    echo "✅ Update complete! Ab aap \"${VER_NAME%.txt}\" par ho."
else
    echo "✅ Update complete!"
fi
echo ""
echo "Koi bhi key dabakar window band karein..."
read -n 1 -s
