#!/bin/bash
# CapCut Automation Pro — One-time setup (Mac)
# Node.js check + install, phir dependencies install.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT/app" || exit 1

# Baaki .command files ko bhi double-clickable bana do (zip se exec bit ud jaata hai)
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

echo "============================================================"
echo "  CapCut Automation Pro — One Time Setup"
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
    if command -v brew >/dev/null 2>&1; then
        echo "Node.js nahi mila — Homebrew se install kiya ja raha hai..."
        brew install node || die "Homebrew se Node.js install nahi ho paya.
   https://nodejs.org/ se LTS version install karke setup.command dobara chalayen."
    else
        open "https://nodejs.org/" 2>/dev/null
        die "Node.js installed nahi hai.
   https://nodejs.org/ se LTS version install karein (page khul gaya hai),
   phir setup.command dobara double-click karein."
    fi
fi

command -v npm >/dev/null 2>&1 || die "npm nahi mila — Node.js dobara install karein (https://nodejs.org/)."

echo "✅ Node $(node -v)  •  npm $(npm -v)"
echo ""
echo "📦 Dependencies install ho rahi hain (npm install)... thoda time lagega."
npm install --no-audit --no-fund || die "npm install fail ho gaya. Internet connection check karke dobara try karein."

# Agar project folder Windows se copy hua ho to Electron ka Mac binary
# missing hota hai — check karke re-download karo.
if [ ! -d "node_modules/electron/dist/Electron.app" ]; then
    echo "⬇️  Electron ka Mac binary download ho raha hai..."
    rm -rf node_modules/electron/dist
    node node_modules/electron/install.js || die "Electron download nahi ho paya. Internet check karke dobara try karein."
fi

echo ""
echo "============================================================"
echo "  ✅ Setup complete! Ab app chalane ke liye start-local.command"
echo "     double-click karein."
echo "============================================================"
echo ""
echo "Koi bhi key dabakar window band karein..."
read -n 1 -s
