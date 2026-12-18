import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateLegacyAthleteProfile } from '../src/lib/athleteProfileStorage.ts';
import { migrateSingleReferenceCPProfile } from '../src/lib/referenceCriticalPowerMigrationProjection.ts';
import { snapshotForActivity, calculationSettings, profileInputsMatch, profileSemanticKey } from '../src/lib/athleteCalculationProfile.ts';
import { withGlobalZoneConfiguration } from '../src/lib/globalZoneConfiguration.ts';
import { resolvePowerModel } from '../src/lib/powerModelEvidence.ts';
import { referenceCPReceiptCompatibility } from '../src/lib/referenceCriticalPowerReceiptCompatibility.ts';

const zones = [{ name: 'Z1', percentMin: 0, percentMax: 999, color: '#94a3b8' }];
const defaults = { cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones };
const date = { basis: 'manual', localDate: '2025-01-01' };
function snapshots(config) {
  const legacy = withGlobalZoneConfiguration(migrateLegacyAthleteProfile(config, defaults), defaults, date.localDate);
  const migrated = migrateSingleReferenceCPProfile(legacy, defaults);
  return [snapshotForActivity(legacy, date, defaults), snapshotForActivity(migrated, date, defaults)];
}
function model(receipt, estimate = { cp: 210, wPrime: 14000 }, path = 'initial_processing') {
  const settings = calculationSettings(receipt, defaults);
  return resolvePowerModel(settings.cpMode, settings.manualCP, settings.manualWPrime, estimate, path);
}

test('schema-4 receipt identifies a single active reference CP and preserves mode and W-prime capacity', () => {
  const [old, next] = snapshots({ cp: 180, manualCP: 200, cpMode: 'manual', manualWPrime: 17500 });
  assert.equal(old.schemaVersion, 1);
  assert.equal(next.schemaVersion, 2);
  assert.deepEqual(next.inputs.manualCP, { value: null, provenance: 'unknown' });
  assert.equal(calculationSettings(next, defaults).manualCP, 180);
  assert.equal(model(next).applied.cp, 180);
  assert.equal(model(next).applied.wPrime, 17500);
  assert.deepEqual(model(next).estimated, { cp: 210, wPrime: 14000 });
  assert.notEqual(profileSemanticKey(old), profileSemanticKey(next));
  assert.ok(profileInputsMatch(next, next));
  assert.equal(profileInputsMatch(old, next), false, 'cross-version catalogue qualification remains guarded');
});

test('default and estimated sources cannot be relabelled configured manual CP', () => {
  const [, onlyOverride] = snapshots({ manualCP: 200, cpMode: 'manual' });
  assert.equal(calculationSettings(onlyOverride, defaults).cp, 250);
  assert.equal(calculationSettings(onlyOverride, defaults).manualCP, null);
  assert.equal(model(onlyOverride).applied.cpSource, 'activity_estimate');
  assert.equal(model(onlyOverride, null).applied.cpSource, 'default');
  const [, converted] = snapshots({ cp: 125, cpMode: 'manual' });
  assert.equal(calculationSettings(converted, defaults).manualCP, 250);
  assert.equal(converted.inputs.cp.sourceValue, 125);
});

test('cross-version eligibility requires matching actual resolved model inputs and source attribution', () => {
  for (const [config, expected] of [
    [{ cp: 180, manualCP: 180, cpMode: 'manual' }, true],
    [{ cp: 180, manualCP: 200, cpMode: 'manual' }, false],
    [{ cp: 180, manualCP: 200, cpMode: 'estimated' }, true],
    [{ manualCP: 200, cpMode: 'manual' }, false],
    [{ cp: 180, cpMode: 'manual' }, false],
    [{ cp: 125, manualCP: 250, cpMode: 'manual' }, true],
    [{ cp: 125, manualCP: 125, cpMode: 'manual' }, false],
  ]) {
    const [old, next] = snapshots(config);
    assert.equal(referenceCPReceiptCompatibility(old, next, model(old), defaults), expected, JSON.stringify(config));
  }
});

test('tampered receipts or model evidence fail eligibility; other effective input changes also fail', () => {
  const [old, next] = snapshots({ cp: 180, manualCP: 180, cpMode: 'manual' });
  const tampered = structuredClone(old);
  tampered.inputs.manualCP.value = 200;
  assert.equal(referenceCPReceiptCompatibility(tampered, next, model(old), defaults), false);
  const wrongVersion = { ...old, schemaVersion: 2 };
  assert.equal(referenceCPReceiptCompatibility(wrongVersion, next, model(old), defaults), false);
  const badModel = model(old);
  badModel.applied.cpSource = 'activity_estimate';
  assert.equal(referenceCPReceiptCompatibility(old, next, badModel, defaults), false);
  assert.equal(referenceCPReceiptCompatibility(old, next, { ...model(old), estimated: null }, defaults), false);
  assert.equal(referenceCPReceiptCompatibility(old, next, { ...model(old), estimated: { cp: NaN, wPrime: 14000 } }, defaults), false);
  const [, otherMass] = snapshots({ cp: 180, manualCP: 180, cpMode: 'manual', userWeight: 75 });
  assert.equal(referenceCPReceiptCompatibility(old, otherMass, model(old), defaults), false);
  const modified = structuredClone(next);
  modified.inputs.manualCP = { value: 180, provenance: 'legacy' };
  modified.key = JSON.stringify([2, modified.date, modified.inputs]);
  assert.equal(profileInputsMatch(modified, modified), false);
  assert.equal(referenceCPReceiptCompatibility(old, modified, model(old), defaults), false);
});
