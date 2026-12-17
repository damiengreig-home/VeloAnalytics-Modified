import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogueIdentity, reconcileActivity, canClaim, ownsJob } from '../src/lib/historicalJobState.ts';
const entry = { id: 'a', date: '2026-01-01', profileIdentity: 'profile', exclusion: null };
const ready = { id: 'a', date: entry.date, profileIdentity: 'profile', sourceRevision: 'rev1', analyticalIdentity: 'hash', status: 'ready', reason: null };
const curve = { id: 'a', date: entry.date, sourceRevision: 'rev1', analyticalIdentity: 'hash', methodVersion: 'covered-duration-v1' };
const reconcile = (e = entry, exists = true, state = ready, c = curve) => reconcileActivity(e, exists, state, c, () => 'new');
test('catalogue identity is order and presentation independent but qualification sensitive', () => {
  const other = { ...entry, id: 'b' };
  assert.equal(catalogueIdentity([entry, other]), catalogueIdentity([other, { ...entry, name: 'renamed', bikeId: 'new' }]));
  assert.notEqual(catalogueIdentity([entry]), catalogueIdentity([{ ...entry, date: '2026-01-02' }]));
  assert.notEqual(catalogueIdentity([entry]), catalogueIdentity([{ ...entry, exclusion: 'stale' }]));
  assert.throws(() => catalogueIdentity([entry, entry]), /Invalid catalogue/);
});
test('reconciliation preserves current qualified curves and rejects outdated revision or qualification', () => {
  assert.equal(reconcile().status, 'ready');
  assert.equal(reconcile(entry, true, ready, { ...curve, sourceRevision: 'old' }).status, 'pending');
  assert.equal(reconcile({ ...entry, date: '2026-01-02' }).status, 'pending');
  assert.equal(reconcile({ ...entry, profileIdentity: 'new' }).status, 'pending');
  assert.equal(reconcile(entry, true, ready, { ...curve, methodVersion: 'old' }).status, 'pending');
});
test('stale, manual, missing and unresolved records are excluded rather than synthesised', () => {
  for (const exclusion of ['stale', 'manual', 'unresolvedDate']) assert.equal(reconcile({ ...entry, exclusion }).reason, exclusion);
  assert.equal(reconcile(entry, false).reason, 'missingSource');
  assert.equal(reconcile({ ...entry, profileIdentity: null }).reason, 'unresolvedDate');
  assert.equal(reconcileActivity(entry, true, undefined, undefined, () => 'legacy').sourceRevision, 'legacy');
});
test('leases reject another owner, obsolete revisions, expired and superseded tokens', () => {
  const pending = { ...ready, status: 'pending', lease: { token: 't', owner: 'w', expiresAt: 100 } };
  const ticket = { id: 'a', date: entry.date, profileIdentity: 'profile', sourceRevision: 'rev1', sourceEpoch: 1, catalogueIdentity: 'cat', token: 't', owner: 'w' };
  assert.equal(canClaim(pending, 99), false);
  assert.equal(canClaim(pending, 100), true);
  assert.equal(ownsJob(pending, ticket, 99), true);
  assert.equal(ownsJob(pending, ticket, 100), false);
  assert.equal(ownsJob(pending, { ...ticket, owner: 'other' }, 99), false);
  assert.equal(ownsJob({ ...pending, sourceRevision: 'new' }, ticket, 99), false);
  assert.equal(ownsJob({ ...pending, lease: { ...pending.lease, token: 'new' } }, ticket, 99), false);
  assert.equal(ownsJob(undefined, ticket, 99), false);
  assert.equal(canClaim({ ...pending, lease: undefined, status: 'failed' }, 99), false);
  assert.equal(canClaim({ ...pending, lease: undefined, status: 'failed' }, 99, true), true);
});
