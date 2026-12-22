#!/bin/bash
# CapCut Automation Pro — one-click release (sirf developer ke liye, Mac)
# Version puchhe → changelog entry → version X.Y.txt → share zip → git push → GitHub release.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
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
echo "  Publish — naya release banao (sirf developer ke liye)"
echo "============================================================"
echo ""
read -p "Naya version number likho (jaise 1.1): " VER
[ -n "$VER" ] || die "Version number zaroori hai."
read -p "Is release me kya naya hai (ek line): " NOTE
[ -n "$NOTE" ] || NOTE="Minor updates"

# Purani version file hatao, nayi banao
rm -f version\ *.txt
echo "$NOTE" > "version $VER.txt"

# Changelog me entry add karo
{
    echo ""
    echo "## v$VER - $(date +%Y-%m-%d)"
    echo "- $NOTE"
} >> CHANGELOG.md

# Share zip rebuild (node_modules / .git / dist ke bina)
mkdir -p dist
rm -f dist/capcut-automation-pro.zip
zip -r -q dist/capcut-automation-pro.zip . \
    -x "app/node_modules/*" -x "node_modules/*" -x ".git/*" -x "dist/*" \
    -x ".DS_Store" -x "*/.DS_Store" \
    || die "Share zip nahi ban payi."
echo "📦 Share zip ban gayi: dist/capcut-automation-pro.zip"

# Git commit + push
git add -A
git commit -m "release: v$VER - $NOTE"
git push origin master || die "git push fail ho gaya. Internet / GitHub login check karein."

# GitHub release me zip replace (gh CLI installed ho to)
if command -v gh >/dev/null 2>&1; then
    gh release delete "v$VER" --yes >/dev/null 2>&1
    gh release create "v$VER" dist/capcut-automation-pro.zip --title "v$VER" --notes "$NOTE" \
        || echo "⚠️  GitHub release nahi ban paya — manually bana lein."
else
    echo ""
    echo "NOTE: gh CLI installed nahi hai — GitHub par release manually banakar"
    echo "dist/capcut-automation-pro.zip upload kar dein."
fi

echo ""
echo "✅ Done! Version $VER publish ho gaya."
echo ""
echo "Koi bhi key dabakar window band karein..."
read -n 1 -s
