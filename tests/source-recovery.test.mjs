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

test('D8 recovery, selection and batch publication wire the custody and qualification gates', () => {
  const hook=read('src/hooks/useActivityHistory.ts');
  const selection=hook.slice(hook.indexOf('const loadFromHistory'),hook.indexOf('const recalculateAffectedActivities'));
  const batch=hook.slice(hook.indexOf('const recalculateAffectedActivities'),hook.indexOf('const removeFromHistory'));
  const source=read('src/services/sourceRecovery.ts');
  const app=read('src/App.tsx');
  assert.match(source,/preserveReferenceCPReceipt\(previous, summary\.profileSnapshot, 'recalculated'\)/);
  assert.match(source,/retiredReferenceCPReceipt: archive/);
  assert.match(selection,/if \(!canQualifyActivityProfileDate[\s\S]*else if \(!profileInputsMatch/);
  assert.match(selection,/currentAtCompletion = !issue && canQualifyActivityProfileDate/);
  assert.match(hook,/!catalogueProfileCurrent\(h\.profileInputIdentity/);
  assert.match(app,/activityProfileCurrent = !!summary && canQualifyActivityProfileDate/);
  assert.match(selection,/if \(!persistProfileCatalogueRow[\s\S]*else \{\s*setHistory/);
  assert.match(batch,/if \(!persistProfileCatalogueRow[\s\S]*return 'Source receipt is current but catalogue persistence could not be verified[\s\S]*setHistory[\s\S]*return null;/);
});
