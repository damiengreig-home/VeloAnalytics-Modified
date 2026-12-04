import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePowerModel } from '../src/lib/powerModelEvidence.ts';

test('manual overrides and activity estimates have separate provenance', () => {
  const m = resolvePowerModel('manual', 225, null, { cp: 245, wPrime: 17250 }, 'initial_processing');
  assert.deepEqual(m.estimated, { cp: 245, wPrime: 17250 });
  assert.deepEqual(m.applied, { cp: 225, wPrime: 17250, cpSource: 'manual', wPrimeSource: 'activity_estimate' });
  assert.equal(resolvePowerModel('estimated', 225, 10000, { cp: 245, wPrime: 17250 }, 'initial_processing').applied.cp, 245);
});
test('existing per-path fallback capacities are explicit defaults, never estimates', () => {
  const a = resolvePowerModel('estimated', null, null, null, 'initial_processing');
  const b = resolvePowerModel('estimated', null, null, { cp: NaN, wPrime: -1 }, 'legacy_recalculation');
  assert.deepEqual(a.estimated, { cp: null, wPrime: null });
  assert.equal(a.applied.wPrime, 15000);
  assert.equal(b.applied.wPrime, 20000);
  assert.equal(a.applied.wPrimeSource, 'default');
  assert.equal(b.applied.cpSource, 'default');
});
