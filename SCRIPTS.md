# Scripts Guide

## 📁 Folder structure

```
capcut-automation-pro/
├── windows/   → Windows users ke scripts (.bat)
├── mac/       → Mac users ke scripts (.command)
├── app/       → App ki main files (code) — isse chhedne ki zaroorat nahi
└── SCRIPTS.md, CHANGELOG.md, version X.Y.txt
```

Windows users → `windows/` folder | Mac users → `mac/` folder

## 🚀 User scripts

| Windows | Mac | Kaam |
|---|---|---|
| `setup.bat` | `setup.command` | One-time setup: Node.js check + install (Windows par winget se, Mac par Homebrew se) + dependencies install. Naya user bas isse shuru karta hai. |
| `start-local.bat` | `start-local.command` | App chalao — app ki apni desktop window khulti hai. Setup na hua ho to khud setup chala deta hai. |
| `update.bat` | `update.command` | Ek click me latest version: GitHub se zip download → overwrite → purani version file delete → "Ab aap version X.Y par ho". |

**Mac note:** Agar `.command` file double-click par "permission denied" de, to Terminal me
ek baar `bash setup.command` chala dein — uske baad sab files double-clickable ho jayengi.

## 🛠 Developer scripts (sirf developer ke liye)

| Windows | Mac | Kaam |
|---|---|---|
| `publish.bat` | `publish.command` | One-click release: version number puchhe → changelog entry → `version X.Y.txt` banaye → share zip rebuild (`dist/`) → git push → GitHub release me zip (gh CLI ho to). |
