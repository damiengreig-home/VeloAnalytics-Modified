import test from 'node:test';
import assert from 'node:assert/strict';
import { reusableSourceCurve, commitHistoricalSourceChanges } from '../src/services/historicalSourceTransactions.ts';

const previous = { id: 'a', sourceRevision: 'old', analyticalIdentity: 'same', date: '2026-01-01', status: 'ready', reason: null };
const curve = { id: 'a', sourceRevision: 'old', analyticalIdentity: 'same', date: '2026-01-01', methodVersion: 'covered-duration-v1', calculatedAt: '2026-01-01T00:00:00Z', curves: { power: [{ duration: 1, value: 200 }] } };
const write = { revision: 'new', identity: 'same' };

test('identical qualified analytical inputs reuse compact numerical results under a new source revision', () => {
  const result = reusableSourceCurve(previous, curve, write);
  assert.deepEqual(result, { ...curve, sourceRevision: 'new' });
  assert.equal(curve.sourceRevision, 'old');
  assert.equal(result.calculatedAt, curve.calculatedAt);
});

test('unknown, changed or stale identities cannot reuse compact curves', () => {
  assert.equal(reusableSourceCurve(undefined, curve, write), null);
  assert.equal(reusableSourceCurve(previous, undefined, write), null);
  assert.equal(reusableSourceCurve(previous, curve, { ...write, identity: null }), null);
  assert.equal(reusableSourceCurve(previous, curve, { ...write, identity: 'different' }), null);
  assert.equal(reusableSourceCurve(previous, { ...curve, sourceRevision: 'other' }, write), null);
  assert.equal(reusableSourceCurve(previous, { ...curve, analyticalIdentity: 'other' }, write), null);
  assert.equal(reusableSourceCurve(previous, { ...curve, methodVersion: 'obsolete' }, write), null);
});

test('invalid batch identities and invalid full replacement fail before database access', async () => {
  await assert.rejects(commitHistoricalSourceChanges(null, [{ kind: 'delete', id: 'a' }, { kind: 'delete', id: 'a' }]), /duplicate activity IDs/);
  await assert.rejects(commitHistoricalSourceChanges(null, [{ kind: 'delete', id: '' }]), /invalid.*activity IDs/i);
  await assert.rejects(commitHistoricalSourceChanges(null, [{ kind: 'delete', id: 'a' }], true), /only put operations/);
});
