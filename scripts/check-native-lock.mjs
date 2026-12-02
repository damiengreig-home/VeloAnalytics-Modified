import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');

function verifyFiles() {
  for (const file of ['Cargo.toml', 'Cargo.lock']) {
    const canonical = read('native-macos/src-tauri-templates/' + file);
    const generated = read('src-tauri/' + file);
    if (canonical !== generated) {
      throw new Error('Native ' + file + ' differs from the reviewed template. Review changes before rebuilding.');
    }
  }
}

try {
  verifyFiles();
  const rust = spawnSync('rustc', ['--version'], { encoding: 'utf8', cwd: fileURLToPath(root) });
  if (rust.error || rust.status !== 0 || !/^rustc 1\.100\.1(?:\s|$)/.test(rust.stdout)) {
    throw new Error('Expected active Rust 1.100.1 toolchain.');
  }
  const resolution = spawnSync('cargo', [
    'metadata', '--locked', '--format-version', '1',
    '--manifest-path', 'src-tauri/Cargo.toml', '--features', 'tauri/custom-protocol',
  ], { cwd: fileURLToPath(root), stdio: ['ignore', 'ignore', 'inherit'] });
  if (resolution.error) throw resolution.error;
  if (resolution.status !== 0) throw new Error('Locked native dependency resolution failed.');
  verifyFiles();
  console.log('Native manifest and lock integrity: PASS');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
