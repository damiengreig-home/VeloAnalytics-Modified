import test from 'node:test';
import assert from 'node:assert/strict';
import { projectSingleReferenceCP } from '../src/lib/referenceCriticalPowerMigrationProjection.ts';

const fallback = (value, provenance = 'configured_baseline') => ({ value, provenance });
const record = (kind, id, from, to, value, version = 1, revision = 1) => ({ kind, id, from, to, value, version, revision, provenance: 'configured' });
const profile = (schemaVersion, records, fallbacks, extra = {}) => ({ schemaVersion, records, fallbacks, fallbackTimeZone: 'Australia/Perth', ...extra });

test('schema 4 projection retires only manual CP and preserves source evidence', () => {
  const oldOverride = record('manualCP', 'm1', '2025-01-01', '2025-02-01', 200, 3, 7);
  const reference = record('cp', 'c1', '2025-01-01', null, 180);
  const original = profile(1, [reference, oldOverride], { cp: fallback(125, 'legacy'), manualCP: fallback(190, 'legacy'), manualWPrime: fallback(18000), cpMode: fallback('manual') }, { versionHighWater: { manualCP: 9 } });
  const global = profile(3, [reference, {...oldOverride, to: null, version: 1, revision: 8}], original.fallbacks, { retiredZoneConfiguration: { referenceDate: '2025-03-01', source: profile(1, [], {}) } });
  const before = structuredClone({ original, global });
  const result = projectSingleReferenceCP(global, original);
  assert.equal(result.profile.schemaVersion, 4);
  assert.deepEqual(result.profile.records, [reference]);
  assert.equal(result.profile.fallbacks.manualCP, undefined);
  assert.deepEqual(result.profile.fallbacks.cp, original.fallbacks.cp);
  assert.deepEqual(result.profile.fallbacks.manualWPrime, original.fallbacks.manualWPrime);
  assert.deepEqual(result.profile.fallbacks.cpMode, original.fallbacks.cpMode);
  assert.deepEqual(result.profile.retiredZoneConfiguration, global.retiredZoneConfiguration);
  assert.equal(result.profile.retiredCriticalPower.sourceSchemaVersion, 1);
  assert.deepEqual(result.profile.retiredCriticalPower.records, [reference, oldOverride]);
  assert.deepEqual(result.profile.retiredCriticalPower.fallbacks.manualCP, original.fallbacks.manualCP);
  assert.equal(result.profile.retiredCriticalPower.versionHighWater.manualCP, 9);
  assert.deepEqual({ original, global }, before);
  result.profile.retiredCriticalPower.records[1].value = 999;
  assert.deepEqual({ original, global }, before);
});

test('orphan override is archived but not promoted to the active reference', () => {
  const legacy = profile(3, [], { cp: fallback(250, 'default'), manualCP: fallback(200, 'legacy') });
  const result = projectSingleReferenceCP(legacy, legacy);
  assert.deepEqual(result.profile.fallbacks.cp, fallback(250, 'default'));
  assert.equal(result.profile.fallbacks.manualCP, undefined);
  assert.equal(result.intervals[0].status, 'missing_reference');
});

test('projection refuses unsupported or already migrated source and non-global candidate', () => {
  const legacy = profile(3, [], {});
  assert.throws(() => projectSingleReferenceCP(profile(2, [], {}), legacy), /schema 3/);
  assert.throws(() => projectSingleReferenceCP(legacy, profile(4, [], {})), /legacy/);
});
