import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyAthleteProfile, validateAthleteProfile, resolveProfileValue, resolveActivityProfileDate,
  putProfileRecord, profileInputKey, bodyMassToKg, isProfileDate, zoneDefinitionError,
} from '../src/lib/athleteProfile.ts';

const cp = (id, from, to, value, revision = 1) => ({
  id, kind: 'cp', from, to, value, revision, provenance: 'configured',
});
const profile = (records, fallbacks = {}) =>
  validateAthleteProfile({ ...emptyAthleteProfile(), records, fallbacks });

test('half-open intervals resolve deterministically across boundary, gap and open end', () => {
  const p = profile([cp('b', '2025-07-01', null, 245), cp('a', '2025-01-01', '2025-06-01', 220)]);
  assert.equal(resolveProfileValue(p, 'cp', '2025-05-31').value, 220);
  assert.equal(resolveProfileValue(p, 'cp', '2025-06-01').provenance, 'unknown');
  assert.equal(resolveProfileValue(p, 'cp', '2025-07-01').value, 245);
  assert.equal(resolveProfileValue(p, 'cp', '2026-01-01').recordId, 'b');
  assert.deepEqual(p.records.map(r => r.id), ['a', 'b']);
});

test('legacy and default values are explicit fallbacks, not dated history', () => {
  const p = profile([cp('a', '2025-01-01', null, 220)], {
    cp: { value: 250, provenance: 'legacy' },
    maxHR: { value: 190, provenance: 'default' },
  });
  assert.deepEqual(resolveProfileValue(p, 'cp', '2024-12-31'), { value: 250, provenance: 'legacy' });
  assert.equal(resolveProfileValue(p, 'cp', '2025-01-01').provenance, 'configured');
  assert.equal(resolveProfileValue(p, 'maxHR', '2024-12-31').provenance, 'default');
  assert.equal(resolveProfileValue(p, 'cp', null).provenance, 'unknown');
  assert.equal(resolveProfileValue(p, 'manualWPrime', '2024-12-31').value, null);
});

test('invalid dates, values, duplicate IDs, overlaps and schemas fail closed', () => {
  for (const date of ['2025-02-29', '2025-04-31', '2025-1-01', '0000-01-01']) {
    assert.equal(isProfileDate(date), false);
  }
  assert.equal(isProfileDate('2024-02-29'), true);
  assert.throws(() => profile([cp('a', '2025-01-01', null, 0)]));
  assert.throws(() => profile([cp('a', '2025-01-01', null, Infinity)]));
  assert.throws(() => profile([cp('a', '2025-01-01', '2024-12-31', 220)]));
  assert.throws(() => profile([cp('a', '2025-01-01', null, 220), cp('b', '2025-02-01', null, 245)]));
  assert.throws(() => profile([cp('a', '2025-01-01', '2025-02-01', 220), cp('a', '2025-02-01', null, 245)]));
  assert.throws(() => validateAthleteProfile({ ...emptyAthleteProfile(), schemaVersion: 99 }));
  assert.throws(() => profile([{ ...cp('a', '2025-01-01', null, 220), provenance: 'estimated' }]));
  assert.throws(() => profile([], { cp: { value: 220, provenance: 'configured' } }));
});

test('date resolution uses attributable source or explicit fallback timezone', () => {
  const start = '2025-06-30T16:30:00Z';
  assert.deepEqual(resolveActivityProfileDate(start, { timeZone: 'Australia/Perth' }),
    { date: '2025-07-01', provenance: 'source_timezone', timeZone: 'Australia/Perth' });
  assert.equal(resolveActivityProfileDate(start, { fallbackTimeZone: 'UTC' }).date, '2025-06-30');
  assert.equal(resolveActivityProfileDate(start, { localDate: '2025-06-29', timeZone: 'UTC' }).date, '2025-06-29');
  assert.equal(resolveActivityProfileDate(start, {}).date, null);
  assert.equal(resolveActivityProfileDate('2025-06-30T16:30:00', { fallbackTimeZone: 'UTC' }).date, null);
  assert.equal(resolveActivityProfileDate(start, { timeZone: 'invalid', fallbackTimeZone: 'UTC' }).date, null);
});

test('record edits are validated and unrelated future inputs do not invalidate earlier calculations', () => {
  const original = profile([cp('a', '2025-01-01', '2025-07-01', 220)]);
  const next = putProfileRecord(original, cp('b', '2025-07-01', null, 245));
  assert.equal(profileInputKey(original, '2025-06-01', ['cp']), profileInputKey(next, '2025-06-01', ['cp']));
  assert.notEqual(profileInputKey(original, '2025-07-01', ['cp']), profileInputKey(next, '2025-07-01', ['cp']));
  assert.throws(() => putProfileRecord(next, cp('b', '2025-07-01', null, 250)));
  const corrected = putProfileRecord(next, cp('b', '2025-07-01', null, 250, 2));
  assert.equal(resolveProfileValue(corrected, 'cp', '2025-07-01').revision, 2);
  assert.equal(resolveProfileValue(next, 'cp', '2025-07-01').value, 245);
});

test('zone definitions retain units and are isolated from input and output mutation', () => {
  const value = [{ name: 'Z1', percentMin: 0, percentMax: 100, color: '#94a3b8' }];
  const p = profile([{ id: 'zones', kind: 'hrZoneDefinitions', from: '2025-01-01', to: null, value, revision: 1, provenance: 'configured' }]);
  value[0].percentMax = 99;
  const resolved = resolveProfileValue(p, 'hrZoneDefinitions', '2025-01-01');
  assert.equal(resolved.value[0].percentMax, 100);
  resolved.value[0].percentMax = 80;
  assert.equal(resolveProfileValue(p, 'hrZoneDefinitions', '2025-01-01').value[0].percentMax, 100);
  assert.equal(bodyMassToKg(100, 'lbs'), 45.359237);
  assert.throws(() => bodyMassToKg(-1, 'kg'));
});

test('validated profile round trips with unchanged effective inputs', () => {
  const p = profile([cp('a', '2025-01-01', null, 220)]);
  const restored = validateAthleteProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(restored, p);
  assert.equal(profileInputKey(restored, '2025-01-01', ['cp', 'maxHR']), profileInputKey(p, '2025-01-01', ['maxHR', 'cp']));
});

import { updateZoneLowerBoundary, appendZone, removeZone } from '../src/lib/zoneEditing.ts';

const zoneSet = (terminal = 100) => [
  { name: 'Z1', percentMin: 0, percentMax: 60, color: '#94a3b8' },
  { name: 'Z2', percentMin: 60, percentMax: 80, color: '#22c55e' },
  { name: 'Z3', percentMin: 80, percentMax: terminal, color: '#ef4444' },
];
test('editing a lower boundary adjusts only the preceding upper boundary without mutation', () => {
  const original = zoneSet();
  const next = updateZoneLowerBoundary(original, 1, 65);
  assert.equal(next[0].percentMax, 65);
  assert.equal(next[1].percentMin, 65);
  assert.equal(next[1].percentMax, 80);
  assert.deepEqual(next[2], original[2]);
  assert.deepEqual(original, zoneSet());
  assert.equal(zoneDefinitionError('hrZoneDefinitions', next), null);
});
test('zone boundary validation explains invalid ordering, blank inputs, gaps and terminal bounds', () => {
  const original = zoneSet();
  assert.match(zoneDefinitionError('hrZoneDefinitions', updateZoneLowerBoundary(original, 1, 85)), /Zone 2: upper boundary .* greater than lower boundary/);
  assert.match(zoneDefinitionError('hrZoneDefinitions', updateZoneLowerBoundary(original, 1, NaN)), /valid numeric boundary/);
  assert.match(zoneDefinitionError('hrZoneDefinitions', updateZoneLowerBoundary(original, 0, 1)), /Zone 1 must start at 0/);
  assert.match(zoneDefinitionError('hrZoneDefinitions', zoneSet(101)), /cannot exceed 100/);
  const gap = original.map(z => ({...z}));
  gap[1].percentMin = 61;
  assert.match(zoneDefinitionError('hrZoneDefinitions', gap), /preceding upper boundary \(60%\)/);
  assert.equal(zoneDefinitionError('hrZoneDefinitions', gap, true), null);
});
test('adding and removing zones preserves contiguous ranges and terminal bounds', () => {
  for (const [kind, terminal] of [['hrZoneDefinitions', 100], ['powerZoneDefinitions', 999]]) {
    const original = zoneSet(terminal);
    const added = appendZone(original);
    assert.equal(added.length, 4);
    assert.equal(added.at(-1).percentMax, terminal);
    assert.equal(zoneDefinitionError(kind, added), null);
    assert.deepEqual(removeZone(added, 3), original);
    for (let i = 0; i < original.length; i++) {
      const removed = removeZone(original, i);
      assert.equal(removed[0].percentMin, 0);
      assert.equal(removed.at(-1).percentMax, terminal);
      assert.equal(zoneDefinitionError(kind, removed), null);
    }
    assert.throws(() => removeZone([original[0]], 0), /At least one zone/);
  }
});
test('overlap failure identifies the conflicting intervals without changing the original profile', () => {
  const original = profile([cp('a', '2025-01-01', null, 220)]);
  assert.throws(() => putProfileRecord(original, cp('b', '2025-07-01', null, 250)),
    /2025-01-01 to open conflicts with 2025-07-01 to open/);
  assert.equal(original.records.length, 1);
});


import { configurationHistoryRows, baselineEnd } from '../src/lib/athleteProfileHistory.ts';
const historyLabels = {
  cp: ['Reference critical power', 'W'],
  bodyMassKg: ['Body mass', 'kg'],
  powerZoneDefinitions: ['Power zones', '% CP'],
  hrZoneDefinitions: ['Heart rate zones', '% maximum HR'],
};
test('parameter history sorts by displayed parameter and ascending start date without mutating records', () => {
  const records = [
    cp('cp-b', '2025-07-01', null, 245, 2),
    { ...cp('mass', '2025-02-01', null, 75), kind: 'bodyMassKg' },
    cp('cp-a', '2025-01-01', '2025-07-01', 220),
    { ...cp('hidden', '2025-01-01', null, 270), kind: 'thresholdRunPaceSecPerKm' },
  ];
  const before = structuredClone(records);
  const { parameterRows, zoneRows } = configurationHistoryRows(records, historyLabels);
  assert.deepEqual(parameterRows.map(row => row.record.id), ['mass', 'cp-a', 'cp-b']);
  assert.equal(parameterRows[2].record.revision, 2);
  assert.equal(parameterRows[2].record.to, null);
  assert.equal(parameterRows[0].unit, 'kg');
  assert.deepEqual(zoneRows, []);
  assert.deepEqual(records, before);
});
test('zone history flattens sets by type, numerical zone position and ascending start date', () => {
  const zones = (count, max) => Array.from({ length: count }, (_, index) => ({
    name: 'Z' + (index + 1), percentMin: index * max / count,
    percentMax: (index + 1) * max / count, color: '#94a3b8',
  }));
  const record = (id, kind, from, to, value) => ({
    id, kind, from, to, value, revision: 1, provenance: 'configured',
  });
  const records = [
    record('p2', 'powerZoneDefinitions', '2025-07-01', null, zones(10, 999)),
    record('h1', 'hrZoneDefinitions', '2025-01-01', null, zones(2, 100)),
    record('p1', 'powerZoneDefinitions', '2025-01-01', '2025-07-01', zones(2, 999)),
  ];
  const before = structuredClone(records);
  const { parameterRows, zoneRows } = configurationHistoryRows(records, historyLabels);
  assert.deepEqual(parameterRows, []);
  assert.equal(zoneRows.length, 14);
  assert.deepEqual(zoneRows.slice(0, 6).map(row => [row.record.id, row.number]), [
    ['h1', 1], ['h1', 2], ['p1', 1], ['p2', 1], ['p1', 2], ['p2', 2],
  ]);
  assert.deepEqual(zoneRows.slice(-2).map(row => row.number), [9, 10]);
  assert.equal(zoneRows[2].record.to, '2025-07-01');
  assert.equal(zoneRows.at(-1).record.to, null);
  assert.equal(zoneRows.at(-1).zone.percentMax, 999);
  assert.deepEqual(records, before);
});


import { createProfileVersion, prepareProfileEdit, applyProfileEdit, normaliseProfileTimeline, deleteProfileVersion } from '../src/lib/athleteProfileVersion.ts';
test('Type 2 transition preserves the original value, closes its interval and inserts a new version', () => {
  const original = profile([cp('old', '2025-01-01', null, 220), {...cp('hr', '2025-01-01', null, 190), kind:'maxHR'}]);
  const before = structuredClone(original);
  const next = createProfileVersion(original, 'old', 1, cp('new', '2025-07-01', null, 245));
  assert.deepEqual(original, before);
  assert.deepEqual(next.records.filter(r => r.kind === 'cp'), [
    { ...cp('old', '2025-01-01', '2025-07-01', 220, 2), version: 1 },
    { ...cp('new', '2025-07-01', null, 245), version: 2 },
  ]);
  assert.equal(resolveProfileValue(next, 'cp', '2025-06-30').value, 220);
  assert.equal(resolveProfileValue(next, 'cp', '2025-07-01').value, 245);
  assert.deepEqual(next.records.find(r => r.id === 'hr'), original.records.find(r => r.id === 'hr'));
});
test('Type 2 transition within a closed interval preserves the subsequent scheduled version and gap', () => {
  const original = profile([cp('old', '2025-01-01', '2025-07-01', 220), cp('scheduled', '2025-08-01', null, 260)]);
  const next = createProfileVersion(original, 'old', 1, cp('new', '2025-04-01', '2025-07-01', 240));
  assert.equal(resolveProfileValue(next, 'cp', '2025-03-31').value, 220);
  assert.equal(resolveProfileValue(next, 'cp', '2025-04-01').value, 240);
  assert.equal(resolveProfileValue(next, 'cp', '2025-07-01').provenance, 'unknown');
  assert.deepEqual(next.records.find(r => r.id === 'scheduled'), original.records.find(r => r.id === 'scheduled'));
});
test('Type 2 transition fails atomically on out-of-range start, stale revision, wrong identity or invalid successor', () => {
  const original = profile([cp('old', '2025-01-01', '2025-07-01', 220)]);
  const before = structuredClone(original);
  const good = cp('new', '2025-04-01', '2025-07-01', 240);
  for (const bad of [
    {...good, from: '2025-07-01'},
    {...good, from: '2024-12-31'}, {...good, id: 'old'}, {...good, revision: 2},
    {...good, to: null}, {...good, kind:'maxHR'}, {...good, value: 0},
  ]) assert.throws(() => createProfileVersion(original, 'old', 1, bad));
  assert.throws(() => createProfileVersion(original, 'old', 2, good), /revision conflict/);
  assert.deepEqual(original, before);
});
test('Type 2 zone transitions retain both complete sets and expose each interval as zone history rows', () => {
  const oldZones = zoneSet(999);
  const newZones = updateZoneLowerBoundary(oldZones, 1, 65);
  const record = (id, from, to, value) => ({ id, kind:'powerZoneDefinitions', from, to, value, revision:1, provenance:'configured' });
  const original = profile([record('old', '2025-01-01', null, oldZones)]);
  const next = createProfileVersion(original, 'old', 1, record('new', '2025-07-01', null, newZones));
  const {zoneRows} = configurationHistoryRows(next.records, historyLabels);
  assert.deepEqual(zoneRows.filter(r => r.number === 1).map(r => [r.record.from, r.record.to, r.zone.percentMax]), [
    ['2025-01-01','2025-07-01',60], ['2025-07-01',null,65],
  ]);
  assert.equal(zoneRows.length, 6);
  assert.deepEqual(resolveProfileValue(next, 'powerZoneDefinitions', '2025-06-30').value, oldZones);
  assert.deepEqual(resolveProfileValue(next, 'powerZoneDefinitions', '2025-07-01').value, newZones);
});


test('SCD correction and closure retain business version while concurrency revision changes', () => {
  const initial = profile([cp('a', '2025-01-01', null, 250, 4)]);
  const next = createProfileVersion(initial, 'a', 4, cp('b', '2025-07-01', null, 265));
  assert.deepEqual(next.records.map(r => [r.id, r.version, r.revision, r.value, r.from, r.to]), [
    ['a', 1, 5, 250, '2025-01-01', '2025-07-01'],
    ['b', 2, 1, 265, '2025-07-01', null],
  ]);
  const corrected = putProfileRecord(next, { ...next.records[0], value: 255, revision: 6 });
  assert.equal(corrected.records[0].version, 1);
  assert.equal(corrected.records[0].revision, 6);
  assert.equal(resolveProfileValue(corrected, 'cp', '2025-06-30').version, 1);
  assert.equal(resolveProfileValue(corrected, 'cp', '2025-07-01').version, 2);
  const closed = putProfileRecord(corrected, { ...corrected.records[1], to: '2026-01-01', revision: 2 });
  assert.equal(closed.records[1].version, 2);
  assert.equal(putProfileRecord(closed, cp('c', '2026-01-01', null, 280)).records[2].version, 3);
  assert.throws(() => putProfileRecord(corrected, { ...corrected.records[0], revision: 7, version: 9 }), /cannot be changed/);
  assert.throws(() => putProfileRecord(corrected, { ...corrected.records[0], revision: 6 }), /revision conflict/);
});
test('legacy business versions are allocated per kind by effective date, not edit counts', () => {
  const legacy = [
    cp('late', '2025-07-01', null, 265, 8),
    { ...cp('hr', '2025-01-01', null, 190, 12), kind: 'maxHR' },
    cp('early', '2025-01-01', '2025-07-01', 250, 3),
  ];
  const before = structuredClone(legacy);
  const migrated = profile(legacy);
  assert.deepEqual(migrated.records.map(r => [r.id, r.version, r.revision]), [
    ['early', 1, 3], ['late', 2, 8], ['hr', 1, 12],
  ]);
  assert.deepEqual(profile(JSON.parse(JSON.stringify(migrated.records))), migrated);
  assert.deepEqual(legacy, before);
  assert.throws(() => profile(migrated.records.map(r => ({ ...r, version: 1 }))), /Duplicate athlete profile version/);
  for (const version of [0, -1, 1.5, '1']) assert.throws(() => profile([{ ...legacy[0], version }]));
});
test('backdated insertion preserves previously allocated versions and effective date order', () => {
  const original = profile([cp('a', '2025-01-01', '2025-07-01', 220), cp('b', '2025-07-01', null, 250)]);
  const next = createProfileVersion(original, 'a', 1, cp('middle', '2025-04-01', '2025-07-01', 240));
  assert.deepEqual(next.records.map(r => [r.id, r.version]), [['a', 1], ['middle', 3], ['b', 2]]);
  assert.deepEqual(next.records.find(r => r.id === 'b'), original.records.find(r => r.id === 'b'));
});


test('zone-set correction retains the version and interval for every displayed zone row', () => {
  const initial = profile([{ id: 'zones', kind: 'powerZoneDefinitions', from: '2025-01-01', to: null,
    value: zoneSet(999), revision: 4, provenance: 'configured' }]);
  const split = createProfileVersion(initial, 'zones', 4, {
    id: 'zones-next', kind: 'powerZoneDefinitions', from: '2025-07-01', to: null,
    value: updateZoneLowerBoundary(zoneSet(999), 1, 65), revision: 1, provenance: 'configured',
  });
  const corrected = putProfileRecord(split, { ...split.records[0], revision: 6,
    value: updateZoneLowerBoundary(zoneSet(999), 1, 62) });
  const { zoneRows } = configurationHistoryRows(corrected.records, historyLabels);
  assert.deepEqual(zoneRows.filter(r => r.number === 1).map(r => [r.record.version, r.record.from, r.record.to, r.zone.percentMax]), [
    [1, '2025-01-01', '2025-07-01', 62], [2, '2025-07-01', null, 65],
  ]);
  assert.deepEqual(corrected.records[1], split.records[1]);
});


test('current configuration always prepares creation, including on the existing start date', () => {
  const p = profile([cp('a', '2025-01-01', null, 250)]);
  const record = p.records[0];
  assert.deepEqual(prepareProfileEdit('new', '2025-01-01', record),
    {id:'a', revision:1, operation:'version', from:'2025-01-01', to:''});
  assert.deepEqual(prepareProfileEdit('new', '2025-07-01', record),
    {id:'a', revision:1, operation:'version', from:'2025-07-01', to:''});
  assert.deepEqual(prepareProfileEdit('new', '2025-07-01'),
    {id:null, revision:0, operation:'add', from:'2025-07-01', to:''});
  assert.throws(() => prepareProfileEdit('correct', '2025-07-01'), /existing configuration history/);
});
test('history correction keeps business version and cannot insert a different record', () => {
  const p = profile([cp('a', '2025-01-01', null, 250)]);
  const plan = prepareProfileEdit('correct', '2025-07-01', p.records[0]);
  assert.deepEqual(plan, {id:'a', revision:1, operation:'correct', from:'2025-01-01', to:''});
  const corrected = applyProfileEdit(p, plan, cp('a','2025-01-01',null,255,2));
  assert.deepEqual(corrected.records.map(r => [r.id,r.version,r.value]), [['a',1,255]]);
  assert.throws(() => applyProfileEdit(p, plan, cp('b','2025-07-01',null,265)), /selected history record changed/);
  assert.throws(() => applyProfileEdit(corrected, plan, cp('a','2025-01-01',null,260,2)), /selected history record changed/);
});
test('current configuration save creates a new version and rejects earlier-date or replacement attempts', () => {
  const p = profile([cp('a','2025-01-01',null,250)]);
  const plan = prepareProfileEdit('new','2025-01-01',p.records[0]);
  assert.throws(() => applyProfileEdit(p, plan, cp('b','2024-12-31',null,265)), /Configuration History/);
  assert.throws(() => applyProfileEdit(p, plan, cp('a','2025-07-01',null,265,2)), /new record ID/);
  const next = applyProfileEdit(p, plan, cp('b','2025-07-01',null,265));
  assert.deepEqual(next.records.map(r => [r.id,r.version,r.value,r.from,r.to]), [
    ['a',1,250,'2025-01-01','2025-07-01'], ['b',2,265,'2025-07-01',null],
  ]);
  const add = prepareProfileEdit('new','2025-01-01');
  assert.throws(() => applyProfileEdit(p,add,cp('a','2025-01-01',null,265,2)), /new identity/);
});
test('current zone version and history correction remain distinct for the same set', () => {
  const old = {id:'z1', kind:'powerZoneDefinitions', from:'2025-01-01', to:null, revision:1, provenance:'configured',value:zoneSet(999)};
  const p = profile([old]);
  const plan = prepareProfileEdit('new','2025-01-01',p.records[0]);
  const next = applyProfileEdit(p,plan,{...old,id:'z2',from:'2025-07-01',value:updateZoneLowerBoundary(old.value,1,65)});
  const correction = prepareProfileEdit('correct','2025-07-01',next.records[0]);
  const corrected = applyProfileEdit(next,correction,{...next.records[0],revision:3,value:updateZoneLowerBoundary(old.value,1,62)});
  assert.deepEqual(corrected.records.map(r => [r.version,r.value[0].percentMax,r.from,r.to]), [
    [1,62,'2025-01-01','2025-07-01'], [2,65,'2025-07-01',null],
  ]);
});


test('same-day successors retain every prior version as an empty interval and resolve only the active version', () => {
  let p = profile([cp('a','2025-01-01',null,250)]);
  p = createProfileVersion(p,'a',1,cp('b','2025-01-01',null,265));
  p = createProfileVersion(p,'b',1,cp('c','2025-01-01',null,270));
  assert.deepEqual(p.records.map(r => [r.id,r.version,r.value,r.from,r.to]), [
    ['a',1,250,'2025-01-01','2025-01-01'], ['b',2,265,'2025-01-01','2025-01-01'], ['c',3,270,'2025-01-01',null],
  ]);
  assert.equal(resolveProfileValue(p,'cp','2025-01-01').recordId,'c');
  assert.equal(resolveProfileValue(p,'cp','2024-12-31').value,null);
  const fixed = putProfileRecord(p,{...p.records[0],revision:3,value:252});
  assert.equal(fixed.records[0].version,1);
  assert.equal(resolveProfileValue(fixed,'cp','2025-01-01').value,270);
  assert.deepEqual(validateAthleteProfile(JSON.parse(JSON.stringify(fixed))),fixed);
  assert.throws(() => createProfileVersion(fixed,'a',3,cp('d','2025-01-01','2025-01-01',275)));
});

test('empty history intervals cannot conceal overlap between effective versions', () => {
  assert.throws(() => profile([
    cp('a','2025-01-01',null,250), cp('empty','2025-03-01','2025-03-01',260),
    cp('b','2025-04-01',null,270),
  ]), /Overlapping/);
  const p = profile([cp('a','2025-01-01',null,250), cp('empty','2025-03-01','2025-03-01',260)]);
  assert.equal(resolveProfileValue(p,'cp','2025-03-01').recordId,'a');
});

test('same-day zone changes retain complete historical sets and only latest set resolves', () => {
  const z = {id:'z1',kind:'powerZoneDefinitions',from:'2025-01-01',to:null,revision:1,provenance:'configured',value:zoneSet(999)};
  const p = createProfileVersion(profile([z]),'z1',1,{...z,id:'z2',value:updateZoneLowerBoundary(z.value,1,65)});
  const {zoneRows} = configurationHistoryRows(p.records,historyLabels);
  assert.deepEqual(zoneRows.filter(r => r.number === 1).map(r => [r.record.version,r.record.from,r.record.to,r.zone.percentMax]), [
    [1,'2025-01-01','2025-01-01',60], [2,'2025-01-01',null,65],
  ]);
  assert.equal(resolveProfileValue(p,'powerZoneDefinitions','2025-01-01').value[0].percentMax,65);
});


test('continuous timeline closes gaps and opens only the final dated version, without modifying input', () => {
  const p = profile([cp('a','2025-01-01','2025-03-01',220),cp('b','2025-07-01','2025-08-01',250),
    {...cp('hidden','2025-01-01','2025-03-01',270),kind:'thresholdRunPaceSecPerKm'}]);
  const before = structuredClone(p);
  const next = normaliseProfileTimeline(p);
  assert.deepEqual(next.records.filter(r=>r.kind==='cp').map(r=>[r.id,r.to,r.revision]),[['a','2025-07-01',2],['b',null,2]]);
  assert.equal(next.records.find(r=>r.id==='hidden').to,'2025-03-01');
  assert.equal(baselineEnd(next.records,'cp'),'2025-01-01');
  assert.equal(baselineEnd(next.records,'maxHR'),null);
  assert.equal(resolveProfileValue(next,'cp','2025-04-01').value,220);
  assert.deepEqual(normaliseProfileTimeline(next),next);
  assert.deepEqual(p,before);
});
test('deletion reconnects middle and latest versions and compacts sequential business versions', () => {
  let p=profile([cp('a','2025-01-01','2025-04-01',220),cp('b','2025-04-01','2025-07-01',240),cp('c','2025-07-01',null,260)]);
  p=deleteProfileVersion(p,'b',1);
  assert.deepEqual(p.records.map(r=>[r.id,r.version,r.to]),[['a',1,'2025-07-01'],['c',2,null]]);
  p=deleteProfileVersion(p,'c',1);
  assert.deepEqual(p.records.map(r=>[r.id,r.version,r.to]),[['a',1,null]]);
  assert.equal(p.versionHighWater?.cp,undefined);
  assert.equal(resolveProfileValue(p,'cp','2025-08-01').value,220);
  assert.throws(()=>deleteProfileVersion(p,'a',1),/changed/);
  const next=createProfileVersion(p,'a',p.records[0].revision,cp('d','2025-09-01',null,275));
  assert.equal(next.records[1].version,2);
});
test('deletion of first/only dated record returns baseline coverage; same-day history remains coherent', () => {
  let p=profile([cp('a','2025-01-01','2025-01-01',220),cp('b','2025-01-01',null,250)],{cp:{value:200,provenance:'default'}});
  p=deleteProfileVersion(p,'b',1);
  assert.equal(p.records[0].to,null);
  assert.equal(resolveProfileValue(p,'cp','2025-01-01').value,220);
  p=deleteProfileVersion(p,'a',p.records[0].revision);
  assert.equal(baselineEnd(p.records,'cp'),null);
  assert.equal(resolveProfileValue(p,'cp','2025-01-01').value,200);
  assert.equal(putProfileRecord(p,cp('c','2025-01-01',null,260)).records[0].version,1);
});
test('historical start correction updates preceding end and preserves business versions', () => {
  const p=profile([cp('a','2025-01-01','2025-07-01',220),cp('b','2025-07-01',null,250)]);
  const plan=prepareProfileEdit('correct','2025-07-01',p.records[1]);
  const fixed=applyProfileEdit(p,plan,cp('b','2025-06-01',null,255,2));
  assert.deepEqual(fixed.records.map(r=>[r.id,r.version,r.from,r.to]),[['a',1,'2025-01-01','2025-06-01'],['b',2,'2025-06-01',null]]);
  assert.throws(()=>applyProfileEdit(p,plan,cp('b','2024-12-01',null,255,2)),/adjacent/);
  const backdated=applyProfileEdit(p,prepareProfileEdit('new','2024-01-01'),cp('early','2024-01-01',null,200));
  assert.equal(backdated.records[0].to,'2025-01-01');
  assert.equal(backdated.records[0].version,3);
});
test('whole-zone-set deletion is rejected pending independent zone-number history', () => {
  const z={id:'z1',kind:'powerZoneDefinitions',from:'2025-01-01',to:'2025-07-01',revision:1,provenance:'configured',value:zoneSet(999)};
  const p=profile([z,{...z,id:'z2',from:'2025-07-01',to:null,value:updateZoneLowerBoundary(z.value,1,65)},cp('cp','2025-01-01',null,250)]);
  const before=structuredClone(p);
  assert.throws(()=>deleteProfileVersion(p,'z2',1),/by zone number/);
  assert.deepEqual(p,before);
});


test('deleting the first of several versions extends only baseline coverage', () => {
  const p=profile([cp('a','2025-01-01','2025-07-01',220),cp('b','2025-07-01',null,250)],{cp:{value:200,provenance:'default'}});
  const next=deleteProfileVersion(p,'a',1);
  assert.equal(baselineEnd(next.records,'cp'),'2025-07-01');
  assert.equal(resolveProfileValue(next,'cp','2025-05-01').value,200);
  assert.deepEqual(next.records,[{...p.records[1],version:1}]);
  assert.throws(()=>normaliseProfileTimeline(profile([cp('ancient','1899-12-31',null,220)])),/baseline date/);
});


test('previously reserved version numbers are compacted without changing calculation identity', () => {
  const p=validateAthleteProfile({...emptyAthleteProfile(),versionHighWater:{cp:9},records:[
    {...cp('a','2025-01-01','2025-07-01',220),version:2},
    {...cp('b','2025-07-01',null,250),version:7},
  ]});
  const next=normaliseProfileTimeline(p);
  assert.deepEqual(next.records.map(r=>[r.id,r.version,r.revision]),[['a',1,1],['b',2,1]]);
  assert.equal(next.versionHighWater,undefined);
  assert.deepEqual(normaliseProfileTimeline(next),next);
});
