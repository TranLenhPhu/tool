# CapCut Automation Pro

**By MegaShoeb**

Automate your CapCut video editing workflow. Apply cinematic animations, transitions, sound effects, and text overlays to all clips at once using SRT timing data.

## Features

- **SRT-Based Timeline** - Upload or paste SRT files to set clip timing
- **Cinematic Animations** - Ken Burns, Zoom In/Out, Drift, Push, Pull, Breathe effects
- **Transition Automation** - Copy and randomize transitions across clips
- **Sound Effect Placement** - Position audio clips with precise timestamps
- **Text Cloning** - Clone styled text layers with custom timing
- **AI Voice Tools** - TTS, Dubbing, Speech-to-Text, Sound FX, Voice Changer, Voice Isolate (powered by ElevenLabs)

---

## Installation

### Prerequisites

- **Node.js** (v18 or later) - Download from https://nodejs.org/
- **Git** (optional) - For cloning the repo

### Quick Start (Development Mode)

```bash
# Clone the repository
git clone https://github.com/megashoeb/capcut-automation-pro.git
cd capcut-automation-pro

# Install dependencies
npm install

# Run the app
npm start
```

**Or use the launcher scripts:**
- **Windows**: Double-click `run_app.bat`
- **macOS**: Double-click `run_app_mac.command`

---

## Building Installers

### Build for Windows (.exe installer)

```bash
# Install dependencies (if not done)
npm install

# Build .exe installer (NSIS)
npm run dist
```

The installer will be in the `dist/` folder:
```
dist/
  CapCut Automation by MegaShoeb Setup x.x.x.exe
```

**To build a portable .exe folder (no installer needed):**
```bash
npm run package-win
```
Output in `release-builds/` folder. Share the entire folder - users just run the `.exe` inside.

### Build for macOS (.app)

> You MUST build on a Mac. Windows cannot create .app files.

```bash
# On your MacBook, open Terminal in the project folder

# Install dependencies
npm install

# Option 1: Build .dmg installer
npm run dist

# Option 2: Build standalone .app (no installer)
npm run package-mac
```

**Option 1 output** (`npm run dist`):
```
dist/
  CapCut Automation by MegaShoeb-x.x.x.dmg
```

**Option 2 output** (`npm run package-mac`):
```
release-builds/
  CapCut Automation by MegaShoeb-darwin-x64/
    CapCut Automation by MegaShoeb.app
  CapCut Automation by MegaShoeb-darwin-arm64/
    CapCut Automation by MegaShoeb.app
```

Two builds are created: one for Intel Macs (x64) and one for Apple Silicon (arm64).

### Sharing the macOS App

1. Right-click the `.app` file and select **Compress** to create a `.zip`
2. Share the `.zip` file (do NOT send the .app directly - it will break)
3. Recipient unzips and drags to their Applications folder

**If the recipient sees "App is damaged" or "Unknown Developer":**
1. Drag app to Applications
2. Right-click (Control-click) the app
3. Select **Open**
4. Click **Open** in the dialog
5. This is only needed once

---

## Updating the App

### For Developers (updating the source code)

```bash
# Pull latest changes
git pull origin master

# Reinstall dependencies (if package.json changed)
npm install

# Run updated app
npm start

# Or rebuild installers
npm run dist
```

### Releasing a New Version

1. Update the version in `package.json`:
   ```json
   "version": "1.1.0"
   ```

2. Commit and push changes:
   ```bash
   git add -A
   git commit -m "Release v1.1.0 - description of changes"
   git push origin master
   ```

3. Create a GitHub Release with built files:
   ```bash
   # Build for your platform first
   npm run dist

   # Create a release with the built files
   gh release create v1.1.0 \
     "dist/CapCut Automation by MegaShoeb Setup 1.1.0.exe" \
     --title "v1.1.0" \
     --notes "What changed in this version"
   ```

4. For macOS builds, build on a Mac and upload the .dmg:
   ```bash
   gh release upload v1.1.0 "dist/CapCut Automation by MegaShoeb-1.1.0.dmg"
   ```

### For Users (getting the latest version)

**Option A: Download from GitHub Releases**
1. Go to https://github.com/megashoeb/capcut-automation-pro/releases
2. Download the latest `.exe` (Windows) or `.dmg` (macOS)
3. Install and replace the old version

**Option B: From source**
```bash
cd capcut-automation-pro
git pull origin master
npm install
npm start
```

---

## Project Structure

```
capcut-automation-pro/
  main.js          # Electron main process (file I/O, IPC handlers)
  preload.js       # Secure bridge between main and renderer
  renderer.js      # Frontend logic (UI, animations, API calls)
  index.html       # App UI layout
  styles.css       # Premium dark theme styling
  package.json     # Dependencies and build configuration
  run_app.bat      # Windows launcher script
  run_app_mac.command  # macOS launcher script
```

## Adding a Custom App Icon

To use your own icon:

1. Place icon files in the project root:
   - `icon.ico` - Windows icon (256x256 recommended)
   - `icon.icns` - macOS icon (use [CloudConvert](https://cloudconvert.com/png-to-icns) to convert PNG to ICNS)

2. Rebuild:
   ```bash
   npm run dist
   ```

The icons are already configured in `package.json` under the `build` section.

---

## Tech Stack

- **Electron** - Cross-platform desktop framework
- **Vanilla JS** - No frontend framework dependency
- **ElevenLabs API** - AI voice features (via proxy)

## License

ISC License
