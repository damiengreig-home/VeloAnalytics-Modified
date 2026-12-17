import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const product = 'VeloAnalytics Modified';
const identifier = 'com.damiengreig.veloanalytics.modified';

test('original licence is unchanged', () => {
  const hash = execFileSync('git', ['hash-object', '--path=LICENSE', 'LICENSE'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8',
  }).trim();
  assert.equal(hash, '7d137182ad888f52f0d97a4c689ba22fb54774bb');
});

test('header, browser title, metadata and desktop templates identify the fork', () => {
  assert.match(read('src/components/layout/Header.tsx'), /VELO<span[^>]*>ANALYTICS<\/span>\s*<span[^>]*>MODIFIED<\/span>/);
  assert.ok(read('index.html').includes('<title>' + product + '</title>'));
  assert.equal(json('metadata.json').name, product);
  const config = json('native-macos/src-tauri-templates/tauri.conf.json');
  assert.equal(config.productName, product);
  assert.equal(config.app.windows[0].title, product);
  assert.equal(config.identifier, identifier);
  assert.equal(config.mainBinaryName, 'veloanalytics-modified');
  assert.equal(config.bundle.resources['../LICENSE'], 'LICENSE');
  assert.equal(config.bundle.resources['../CHANGES.md'], 'CHANGES.md');
  assert.equal(json('package.json').name, 'veloanalytics-modified');
  assert.equal(json('package.json').version, config.version);
  assert.match(read('native-macos/src-tauri-templates/Cargo.toml'), /^name = "veloanalytics-modified"$/m);
});

test('mandatory attribution is available locally in README and both Help views', () => {
  const readme = read('README.md');
  const about = read('src/components/modals/AboutModal.tsx');
  for (const text of [
    'This software is based on VeloAnalytics, originally created by Bruce H. Kraus.',
    'https://github.com/NordicFlyer1/VeloAnalytics',
    'This is a Modified Version. See CHANGES.md for a description of changes.',
  ]) {
    assert.ok(readme.includes(text), text);
    assert.ok(about.includes(text), text);
  }
  assert.match(about, /Original source:\s*<a[^>]+href="https:\/\/github\.com\/NordicFlyer1\/VeloAnalytics"[^>]*>https:\/\/github\.com\/NordicFlyer1\/VeloAnalytics<\/a>/);
  assert.equal((about.match(/<ModifiedVersionNotice \/>/g) || []).length, 2);
  assert.ok(about.includes("import licenseContent from '../../../LICENSE?raw'"));
});

test('retired native snapshot and shortcut paths cannot publish or read telemetry in candidate source', () => {
  for (const path of [
    'native-macos/src-tauri-templates/lib.rs',
    'native-macos/TauriCommands.rs',
  ]) {
    const source = read(path);
    assert.match(source, /fn sync_siri_snapshot\(_snapshot: AppleSiriSnapshot\)[\s\S]*?Ok\(false\)/);
    assert.doesNotMatch(source, /siri_snapshot\.json|fs::write\(/);
  }
  const swift = read('native-macos/VeloAppIntents.swift');
  assert.match(swift, /func loadVeloSnapshot\(\) -> VeloSnapshot\?\s*\{\s*return nil\s*\}/);
  assert.doesNotMatch(swift, /:\s*AppIntent\b|:\s*AppShortcutsProvider\b|Data\(contentsOf:|NSWorkspace\.shared/);
  const native = read('native-macos/src-tauri-templates/lib.rs');
  assert.doesNotMatch(native, /\.invoke_handler\(/);
  const bridge = read('src/integrations/apple/appleBridge.ts');
  assert.match(bridge, /async function syncAppleSiriSnapshot\(_snapshot: AppleSiriSnapshot\): Promise<boolean>\s*\{\s*return false;\s*\}/);
  assert.doesNotMatch(bridge, /localStorage\.setItem|invokeFn\(/);
  assert.doesNotMatch(bridge, /https:\/\/veloanalytics\.app\//);
  assert.match(read('src/services/historicalCurveSchema.ts'), /HISTORICAL_DB_NAME = 'VeloAnalyticsDB'/);
  assert.match(read('src/services/storage.ts'), /return openHistoricalDatabase\(\)/);
});

test('release workflow is restricted and has no configured publication step', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /^  workflow_dispatch:$/m);
  assert.doesNotMatch(workflow, /^  (push|pull_request|pull_request_target|schedule):/m);
  assert.match(workflow, /^  contents: read$/m);
  assert.match(workflow, /github\.repository == 'damiengreig-home\/VeloAnalytics-Modified'/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /inputs\.confirm_build == 'BUILD'/);
  assert.match(workflow, /bun install --frozen-lockfile --ignore-scripts/);
  assert.match(workflow, /actions\/upload-artifact@[a-f0-9]{40}\b/);
  assert.doesNotMatch(workflow, /contents: write|tauri-apps\/tauri-action|releaseDraft|gh release|secrets\./);
});

test('development and preview bind to loopback by default', () => {
  const scripts = json('package.json').scripts;
  assert.match(scripts.dev, /--host localhost(?:\s|$)/);
  assert.match(scripts.preview, /--host localhost(?:\s|$)/);
  const config = read('vite.config.ts');
  assert.match(config, /preview:\s*\{\s*host: 'localhost'\s*\}/);
  assert.match(config, /server:\s*\{[\s\S]*?\bhost: 'localhost'/);
  assert.doesNotMatch(config, /\bhost:\s*(true|'0\.0\.0\.0')/);
});

test('manual build uses the installed Tauri CLI without npx fallback', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /npm run tauri -- init --ci/);
  assert.doesNotMatch(workflow, /\bnpx\b/);
});

test('manual build pins action references and explicit toolchain versions', () => {
  const workflow = read('.github/workflows/release.yml');
  const references = [...workflow.matchAll(/^\s+uses:\s+(\S+)/gm)].map((match) => match[1]);
  assert.equal(references.length, 5);
  for (const reference of references) {
    assert.match(reference, /^[\w.-]+\/[\w.-]+@[a-f0-9]{40}$/);
  }
  assert.match(workflow, /^\s+bun-version: '1\.4\.5'$/m);
  assert.match(workflow, /^\s+node-version: '24\.23\.0'$/m);
  assert.match(workflow, /^\s+toolchain: '1\.100\.1'$/m);
});

test('Bun is the sole dependency resolution authority', () => {
  const manifest = json('package.json');
  assert.equal(manifest.packageManager, 'bun@1.4.5');
  assert.ok(existsSync(new URL('../bun.lock', import.meta.url)));
  assert.ok(!existsSync(new URL('../package-lock.json', import.meta.url)));
  assert.ok(!Object.hasOwn(manifest.dependencies, 'vite'));
  assert.equal(manifest.devDependencies.vite, '^6.4.6');
  assert.equal(manifest.dependencies.ws, '^8.23.0');
  assert.ok(!Object.hasOwn(manifest, 'trustedDependencies'));
});

test('native build paths require the canonical lock and locked resolution', () => {
  const workflow = read('.github/workflows/release.yml');
  const scripts = json('package.json').scripts;
  const guard = read('scripts/check-native-lock.mjs');
  assert.ok(existsSync(new URL('../native-macos/src-tauri-templates/Cargo.lock', import.meta.url)));
  assert.ok(workflow.includes('cp native-macos/src-tauri-templates/Cargo.lock src-tauri/Cargo.lock'));
  assert.ok(workflow.includes('npm run tauri -- build -- --locked'));
  assert.match(workflow, /node scripts\/check-native-lock\.mjs[\s\S]*npm run tauri -- build -- --locked[\s\S]*node scripts\/check-native-lock\.mjs/);
  assert.ok(scripts['tauri:dev'].includes('tauri dev -- --locked'));
  assert.ok(scripts['tauri:build'].includes('tauri build -- --locked -j 1'));
  for (const name of ['tauri:dev', 'tauri:build', 'tauri:bundle']) {
    assert.ok(scripts[name].startsWith('node scripts/check-native-lock.mjs && '));
  }
  assert.ok(guard.includes("'Cargo.toml', 'Cargo.lock'"));
  assert.ok(guard.includes("'metadata', '--locked'"));
  assert.ok(guard.includes("'tauri/custom-protocol'"));
});

test('manual workflow avoids automatic setup caching and unpinned Rustup bootstrap', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.ok(workflow.includes('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1'));
  assert.ok(workflow.includes('actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce'));
  assert.ok(workflow.includes('actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9'));
  assert.match(workflow, /^\s+package-manager-cache: false$/m);
  assert.match(workflow, /^\s+no-cache: true$/m);
  assert.match(workflow, /run: command -v rustup[\s\S]*uses: dtolnay\/rust-toolchain@/);
});
