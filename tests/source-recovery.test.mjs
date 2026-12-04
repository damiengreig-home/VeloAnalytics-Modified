import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
test('original recovery reparses stored bytes and reuses guarded derivative transaction', () => {
  const hook = read('src/hooks/useActivityHistory.ts');
  const batch = hook.slice(hook.indexOf('const recalculateAffectedActivities'), hook.indexOf('const removeFromHistory'));
  assert.match(batch, /reconstructStoredFile\(stored, activity\.originalFileName\)/);
  assert.match(batch, /recoverOriginalFit\(original,/);
  assert.match(batch, /commitActivityProfileRefresh\(id,/);
  assert.doesNotMatch(batch, /deleteActivityData\(|addToHistory\(|setCurrentActivityId\(/);
  const source = read('src/services/sourceRecovery.ts');
  assert.match(source, /normalizeFitData\(raw, bytes\)/);
  assert.match(source, /processActivityData\(parsed\.points,/);
  assert.match(source, /!resolved\.profileSnapshot\.date\.date/);
});
