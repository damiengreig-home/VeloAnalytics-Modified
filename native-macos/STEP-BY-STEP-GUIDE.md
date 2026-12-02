# VeloAnalytics Modified macOS & Siri Build Guide

This is the unified step-by-step guide for compiling and running the **VeloAnalytics Modified** native macOS desktop application using **Tauri & Rust**, incorporating **Siri Voice, Type to Siri, and macOS Spotlight** integration via native Apple App Intents.

---

## Architecture Overview

VeloAnalytics Modified is intended to connect with macOS and Siri using an ultra-low-latency 3-step local relay:

1. **React Web Application:**  
   Computes your readiness, recovery, power metrics, sleep, and rolling 7-day and 28-day training blocks.
2. **Tauri / Rust Bridge (`sync_siri_snapshot`):**  
   Whenever readiness or rides are calculated, Tauri writes a formatted JSON snapshot to your Mac's Application Support folder:  
   `~/Library/Application Support/com.damiengreig.veloanalytics.modified/siri_snapshot.json`
3. **Apple Siri / App Intents (`VeloAppIntents.swift`):**  
   The intended Swift integration reads the fork-specific local snapshot. Native registration and runtime behaviour are unqualified.  
   - The fork does not read or write original application snapshot directories.
   - The distinct `veloanalytics-modified://` scheme is reserved but not registered or verified in this package. The native coach intent opens the fork by bundle identity without forwarding private prompts. Coach drawer routing remains unqualified.

---

## Ready-to-Use Configuration Templates

All pre-configured desktop template files are provided in:
`native-macos/src-tauri-templates/`

| Target Path on Your Mac | Source in Repository | Purpose |
| :--- | :--- | :--- |
| `src-tauri/Cargo.toml` | `native-macos/src-tauri-templates/Cargo.toml` | Crates config (`dirs-next`, `serde`, `tauri-plugin-fs`, `tauri-plugin-http`) |
| `src-tauri/Cargo.lock` | `native-macos/src-tauri-templates/Cargo.lock` | Reviewed native resolution |
| `src-tauri/capabilities/default.json` | `native-macos/src-tauri-templates/default.json` | Filesystem, Garmin HTTP, and loopback local AI (`Apple FM` / `oMLX` / `Ollama` / `LM Studio`) permissions |
| `src-tauri/src/lib.rs` | `native-macos/src-tauri-templates/lib.rs` | Rust command writing `siri_snapshot.json` & HTTP plugin init |
| `src-tauri/src/main.rs` | `native-macos/src-tauri-templates/main.rs` | Standard entry point delegating to `app_lib::run()` |
| `src-tauri/tauri.conf.json` | `native-macos/src-tauri-templates/tauri.conf.json` | Window dimensions, bundle identifier, and macOS config |
| `src-tauri/Info.plist` | `native-macos/src-tauri-templates/Info.plist` | Microphone and speech recognition usage descriptions |
| `src-tauri/Entitlements.plist` | `native-macos/src-tauri-templates/Entitlements.plist` | Hardware audio input and networking sandbox entitlements |
| Xcode Project File | `native-macos/VeloAppIntents.swift` | Native Swift App Intents & Siri phrases |

---

## Mac-Only Feature: Apple Foundation Models (`Apple FM` / `fm serve`)

Because `native-macos/src-tauri-templates/default.json` permits loopback HTTP connections (`127.0.0.1` and `localhost`) via `tauri-plugin-http`, the macOS desktop build talks directly to Apple's `fm serve` CLI (`http://127.0.0.1:1976`) without WKWebView cross-site `403` rejections.

- **Requirements:** Apple Silicon Mac, **macOS 27 or later**, Apple Intelligence enabled.
- **Usage:** Run `fm serve` in Terminal, then select **Apple FM** in **Settings > Intelligence** and choose **`system`** (offline on-device) or **`pcc`** (Apple Private Cloud Compute). See [docs/INTELLIGENCE.md](../docs/INTELLIGENCE.md) for full details.

---

## Step-by-Step Instructions

### Step 1: Clone or Pull Repository to Your Mac

In your terminal:
```bash
git status --short
# Use the intended fork revision; do not overwrite local changes.
```

### Step 2: Copy Verified Tauri Files

Follow the [local build guide](../docs/LOCAL_BUILD.md) for pinned toolchains and frozen Bun installation with lifecycle scripts disabled. Use only a security-qualified native dependency resolution before running the native build. Copy the verified configuration files into your local `src-tauri` directory:

```bash
# From your project root:
cp native-macos/src-tauri-templates/Cargo.toml src-tauri/Cargo.toml
cp native-macos/src-tauri-templates/Cargo.lock src-tauri/Cargo.lock
cp native-macos/src-tauri-templates/default.json src-tauri/capabilities/default.json
cp native-macos/src-tauri-templates/lib.rs src-tauri/src/lib.rs
cp native-macos/src-tauri-templates/main.rs src-tauri/src/main.rs
cp native-macos/src-tauri-templates/tauri.conf.json src-tauri/tauri.conf.json
cp native-macos/src-tauri-templates/Info.plist src-tauri/Info.plist
cp native-macos/src-tauri-templates/Entitlements.plist src-tauri/Entitlements.plist
```

### Step 3: Test in Local Development Mode

Start your desktop development server:
```bash
npm run tauri:dev
```

1. Load your activities or sample rides in the app.
2. Verify in your terminal that the snapshot was written:
  ```bash
  cat "$HOME/Library/Application Support/com.damiengreig.veloanalytics.modified/siri_snapshot.json"
  ```
  You will see your live `readinessScore`, `stressBalance`, `latestRide`, and training block totals.

---

## Integrating Siri (Option 2: Native App Intents)

### Option 2A: Native Xcode Build
1. Open the macOS Xcode project generated by Tauri (or add the target):
  ```bash
  # Ensure Xcode command line tools are selected
  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
  ```
2. In Xcode, drag `native-macos/VeloAppIntents.swift` into your Xcode project navigator (check *"Copy items if needed"*).
3. Under your Target's **Signing & Capabilities**, click `+ Capability` and add **App Intents**.
4. Build the app (`Cmd + R` or `npm run tauri:build`).

### Option 2B: Instant macOS Shortcuts Integration (No Xcode Needed)
If you prefer not to open Xcode, you can connect with Siri immediately using the built-in macOS Shortcuts app:
1. Open **Shortcuts.app** (`Cmd + Space` -> `Shortcuts`).
2. Click **`+` (New Shortcut)** and name it **"Velo Readiness"**.
3. Add these 3 actions:
  - **Get File from Folder:**  
    Navigate to `Library/Application Support/com.damiengreig.veloanalytics.modified/siri_snapshot.json` (uncheck "Show Document Picker").
  - **Get Dictionary Value:**  
    Set key to `readinessScore`.
  - **Speak Text:**  
    `"Your Velo Readiness is (Dictionary Value) out of 100."`
4. Say: *"Hey Siri, Velo Readiness"* or type `Velo Readiness` into Spotlight.

---

## Spoken Siri Commands Supported

Once registered, you can use any of these phrases:

- *"Hey Siri, what is my Velo Readiness?"*
- *"Hey Siri, what was my last ride?"*
- *"Hey Siri, how much did I ride this week?"*
- *"Hey Siri, check my 28-day training load"*
- *"Hey Siri, open Velo Coach"*

---

## Building the Final macOS App for Release

> **Important macOS Rule:** Always ensure your project folder path has **no spaces or parentheses** (e.g. `~/Documents/VeloAnalyticsBuild/VeloAnalytics`), which avoids macOS linker string-table offset errors.

To build the full release macOS `.app` and `.dmg` bundle with a single command:

```bash
npm run tauri:build
```

*(This automatically runs Vite build and passes `-j 1` to Cargo so all macros link smoothly on Apple Silicon).*

If your binary is already compiled and you just want to re-bundle the `.app` and `.dmg`:
```bash
npm run tauri:bundle
```

The standalone application will be located at:
`src-tauri/target/release/bundle/macos/VeloAnalytics Modified.app`
and the installer `.dmg` at:
`src-tauri/target/release/bundle/dmg/VeloAnalytics Modified_*.dmg`

For local packaging inspection only (distribution requires separate owner authority and qualification):
```bash
cd src-tauri/target/release/bundle/macos/
ditto -c -k --sequesterRsrc --keepParent "VeloAnalytics Modified.app" VeloAnalytics-Modified.zip
```
