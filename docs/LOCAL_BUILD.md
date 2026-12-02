# Local Build Guide: VeloAnalytics Modified

This guide provides the necessary steps to compile and run VeloAnalytics Modified locally as a standalone native desktop application using Tauri and Rust.

---

## 1. Initial Machine Setup

You only need to perform these installations once per computer.

- **Node.js:** Use the reviewed workflow pin [24.23.0 LTS](https://nodejs.org/en/blog/release/v24.23.0). Earlier owner validation on 24.14.1 predates the [November 2026 security release](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases/); upgrade before candidate executable validation.
- **Bun:** Use version 1.4.5, matching the reviewed dependency-resolution evidence.
- **Rust Toolchain:** For native work use [Rust 1.100.1](https://blog.rust-lang.org/2026/11/27/Rust-1.100.1/) via the official [rustup installer](https://rustup.rs/). Verify the installer and toolchain before executing native builds. Native qualification remains outstanding.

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
3. With the pinned Node.js and Bun versions installed, install from the authoritative Bun lockfile after the dependency candidate is reviewed:
  ```bash
  bun install --frozen-lockfile --ignore-scripts
  ```
4. Run `npm run lint` and `npm run build` before desktop packaging. The Tauri CLI is already declared as a development dependency; do not install or upgrade it separately.

Bun is the owner-approved sole installation and lockfile authority. Do not use `npm install` or `npm ci`, regenerate the retired npm lockfile or grant lifecycle script trust. `npm run` invokes the installed local scripts only. The stale npm lockfile was removed with the audited Bun candidate at `5f44e6fbccb074dcd3e38268300540ca1d895098`. The JavaScript audit, fresh frozen installation and production web build passed; native lock and advisory qualification passed with the inactive chrono maintenance warning accepted under D7. Runtime and native packaging qualification are separate. See [dependency security review](DEPENDENCY_SECURITY.md). Review `bun audit --json` and its exit status against the exact lockfile before executable validation; an empty result is limited to registry coverage. No distribution or affected integration use before applicable security disposition. Development and preview bind to localhost by default.

---

## 3. Desktop Configuration (Tauri v2)

### Recommended: Pre-Configured Templates

This repository includes ready-to-use Tauri v2 configuration templates (`v2.0.1`, identical to those used by `.github/workflows/release.yml` for macOS Apple Silicon/Intel, Windows, and Linux builds) under `native-macos/src-tauri-templates/`. For a fresh local build, initialise `src-tauri` with the installed Tauri CLI (`npm run tauri -- init --ci --app-name "VeloAnalytics Modified" --window-title "VeloAnalytics Modified" --frontend-dist "../dist" --dev-url "http://localhost:3000" --before-dev-command "npm run dev" --before-build-command "npm run build"`). Review an existing generated directory rather than overwriting unknown local changes. Then copy the tracked templates and icons:

```bash
mkdir -p src-tauri/src src-tauri/capabilities
cp native-macos/src-tauri-templates/Cargo.toml src-tauri/Cargo.toml
cp native-macos/src-tauri-templates/Cargo.lock src-tauri/Cargo.lock
cp native-macos/src-tauri-templates/default.json src-tauri/capabilities/default.json
cp native-macos/src-tauri-templates/lib.rs src-tauri/src/lib.rs
cp native-macos/src-tauri-templates/main.rs src-tauri/src/main.rs
cp native-macos/src-tauri-templates/tauri.conf.json src-tauri/tauri.conf.json
cp native-macos/src-tauri-templates/Info.plist src-tauri/Info.plist
cp native-macos/src-tauri-templates/Entitlements.plist src-tauri/Entitlements.plist
mkdir -p src-tauri/icons
cp -r native-macos/icons/* src-tauri/icons/
```

Apple Siri, App Intents and native AI/voice commands are retired. See [native integration retirement](../native-macos/STEP-BY-STEP-GUIDE.md).

The native build scripts check the generated manifest and lock against the canonical templates and verify Cargo metadata with `--locked` and the production `tauri/custom-protocol` feature. Do not regenerate the native lock as part of a build. Select Rust 1.100.1 for the active shell. Native release qualification is separate; the canonical lock must be present before this procedure can succeed.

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
  npm run tauri:dev
  ```

- **Production Desktop Build (.dmg, .msi / .exe, or .AppImage / .deb):**
  ```bash
  npm run tauri:build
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
