#!/bin/bash
# CapCut Automation Pro — app ko locally chalao (Mac)
# Setup na hua ho to khud setup.command chala deta hai.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT/app" || exit 1
chmod +x "$SCRIPT_DIR"/*.command 2>/dev/null

# Finder .command files ko bare PATH ke saath chalata hai — Node ko dhoondo
export PATH="/usr/local/bin:/opt/homebrew/bin:/opt/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
[ -d "$HOME/.volta/bin" ] && export PATH="$HOME/.volta/bin:$PATH"
[ -d "$HOME/Library/Application Support/fnm" ] && \
    export PATH="$HOME/Library/Application Support/fnm/aliases/default/bin:$PATH"

die() {
    echo ""
    echo "❌ $1"
    echo ""
    echo "Koi bhi key dabakar window band karein..."
    read -n 1 -s
    exit 1
}

if ! command -v node >/dev/null 2>&1 || [ ! -d "node_modules/electron/dist/Electron.app" ]; then
    echo "Pehli baar chal raha hai — one-time setup chalaya ja raha hai..."
    bash "$SCRIPT_DIR/setup.command" </dev/null || exit 1
    command -v node >/dev/null 2>&1 || die "Setup ke baad bhi Node.js nahi mila."
fi

echo "✅ Node $(node -v)"
echo "🚀 App start ho raha hai... app ki apni window khulegi."
echo "   Is Terminal window ko khula rehne dein — band karne se app band ho jayega."
echo ""

npm start || die "App error ke saath band ho gaya. Upar scroll karke error dekhein."
