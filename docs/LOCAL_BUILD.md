# Local Build Guide: VeloAnalytics Modified

This guide provides the necessary steps to compile and run VeloAnalytics Modified locally as a standalone native desktop application using Tauri and Rust.

---

## 1. Initial Machine Setup

You only need to perform these installations once per computer.

- **Node.js:** Download and install the active LTS version from [nodejs.org](https://nodejs.org).
- **Rust Toolchain:** Install Rust via [rustup.rs](https://rustup.rs) or run:
  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  ```

### Platform Prerequisites

Depending on your operating system, install the platform build tools:

| System | Requirement | Command / Resource |
| :--- | :--- | :--- |
| **macOS** | Apple Command Line Tools | `xcode-select --install` |
| **Windows** | Microsoft C++ Build Tools | [Tauri Windows Prerequisites](https://tauri.app/v1/guides/getting-started/prerequisites#windows) |
| **Linux** | build-essential, webkit2gtk, libssl | [Tauri Linux Prerequisites](https://tauri.app/v1/guides/getting-started/prerequisites#linux) |

---

## 2. Project Preparation

1. Open your terminal (macOS/Linux) or PowerShell (Windows).
2. Navigate to your project folder:
  ```bash
  cd path/to/VeloAnalytics-Modified
  ```
3. With Node.js 22 and Bun installed, install from the existing Bun lockfile:
  ```bash
  bun install --frozen-lockfile
  ```
4. Run `npm run lint` and `npm run build` before desktop packaging. The Tauri CLI is already declared as a development dependency; do not install or upgrade it separately.

The inherited npm lockfile has dependency declarations that differ from package.json; only its package identity is updated by VA-GOV-001. Do not use `npm ci` or regenerate either lockfile outside the reviewed VA-SEC-023 remediation. The Bun workspace declarations match package.json. The existing resolved graph contains known vulnerabilities; do not distribute builds or use affected integrations before security disposition. Development and preview bind to localhost by default; do not override this while remediation is pending.

---

## 3. Desktop Configuration (Tauri v2)

### Recommended: Pre-Configured Templates

This repository includes ready-to-use Tauri v2 configuration templates (`v2.0.1`, identical to those used by `.github/workflows/release.yml` for macOS Apple Silicon/Intel, Windows, and Linux builds) under `native-macos/src-tauri-templates/`. For a fresh local build, initialise `src-tauri` with the installed Tauri CLI (`npm run tauri -- init --ci --app-name "VeloAnalytics Modified" --window-title "VeloAnalytics Modified" --frontend-dist "../dist" --dev-url "http://localhost:3000" --before-dev-command "npm run dev" --before-build-command "npm run build"`). Review an existing generated directory rather than overwriting unknown local changes. Then copy the tracked templates and icons:

```bash
mkdir -p src-tauri/src src-tauri/capabilities
cp native-macos/src-tauri-templates/Cargo.toml src-tauri/Cargo.toml
cp native-macos/src-tauri-templates/default.json src-tauri/capabilities/default.json
cp native-macos/src-tauri-templates/lib.rs src-tauri/src/lib.rs
cp native-macos/src-tauri-templates/main.rs src-tauri/src/main.rs
cp native-macos/src-tauri-templates/tauri.conf.json src-tauri/tauri.conf.json
cp native-macos/src-tauri-templates/Info.plist src-tauri/Info.plist
cp native-macos/src-tauri-templates/Entitlements.plist src-tauri/Entitlements.plist
mkdir -p src-tauri/icons
cp -r native-macos/icons/* src-tauri/icons/
```

> **Note:** For a complete walkthrough including native macOS Siri `AppIntents`, see `native-macos/STEP-BY-STEP-GUIDE.md`.

### Alternative: Manual Initialization
If initializing from scratch with `npm run tauri -- init`:
- **Window title:** `VeloAnalytics Modified`
- **Frontend distribution (Assets):** `../dist`
- **Dev server URL:** `http://localhost:3000` *(Vite runs on port 3000)*
- **Build command:** `npm run build`
- **Dev command:** `npm run dev`
- **Identifier:** `com.damiengreig.veloanalytics.modified` in `tauri.conf.json`

---

## 4. Launch & Build Commands

These commands build locally and do not create a GitHub Release. The manual fork workflow is build-only; it requires explicit `BUILD` confirmation on `main`, retains temporary artefacts and cannot publish releases using its read-only repository token. Native packaging and installer names remain unverified. See [desktop installation](DESKTOP_INSTALL.md) for migration precautions.

- **Development Mode (Live Reload):**
  ```bash
  npm run tauri -- dev
  ```

- **Production Desktop Build (.dmg, .msi / .exe, or .AppImage / .deb):**
  ```bash
  npm run tauri -- build
  ```

> **Note:** The initial build will take several minutes to download and compile Rust crates. Subsequent incremental builds complete substantially faster.

---

## 5. Customizing App Icons

To generate platform-specific icons from a master asset:
1. Place a high-resolution square PNG (1024×1024) in your root folder named `app-icon.png`.
2. Run the Tauri icon generator:
  ```bash
  npm run tauri -- icon app-icon.png
  ```
3. Tauri will automatically generate and place all required icon sizes across macOS, Windows, and Linux directories.
