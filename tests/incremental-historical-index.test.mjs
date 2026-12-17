import test from 'node:test';
import assert from 'node:assert/strict';
import { CURVE_METRICS, CURVE_DURATIONS } from '../src/lib/activityAnalytics.ts';
import { buildHistoricalChangePoints, rebuildHistoricalChangePoints } from '../src/lib/historicalCurveIndex.ts';
const day = n => new Date(Date.UTC(2024, 0, 1 + n)).toISOString().slice(0,10);
const row = (id, n, power) => ({ id, date: day(n), curves: Object.fromEntries(CURVE_METRICS.map((m, j) => [m, CURVE_DURATIONS.map((duration, k) => ({ duration, value: (k+j)%5 === 0 ? null : power+j+k }))])) });
const rows = Array.from({length: 120}, (_,i) => row(String(i), i*5, i%17));
const before = buildHistoricalChangePoints(rows);
function verify(next, dirty) {
  const result = rebuildHistoricalChangePoints(next, before, dirty);
  assert.deepEqual(result.points, buildHistoricalChangePoints(next));
  return result;
}
test('append computes only later cumulative dates and affected rolling dates', () => {
  const next = [...rows, row('new',600,99)];
  const result = verify(next, [day(600)]);
  assert.ok(result.cumulativeRecomputed < result.points.length);
  assert.ok(result.rollingRecomputed < result.points.length);
});
test('backdated insert and deletion of winning contributor match full index', () => {
  verify([...rows,row('backdated',47,999)], [day(47)]);
  verify(rows.filter(r => r.id !== '16'), [day(80)]);
});
test('date moves invalidate both old and new rolling windows', () => {
  const result = verify(rows.map(r => r.id === '24' ? {...r,date:day(371)} : r), [day(120),day(371)]);
  assert.ok(result.rollingRecomputed < result.points.length);
});
test('unchanged and empty populations reuse or remove change points', () => {
  const same = verify(rows, []);
  assert.equal(same.cumulativeRecomputed,0);
  assert.equal(same.rollingRecomputed,0);
  assert.deepEqual(rebuildHistoricalChangePoints([],before,rows.map(r=>r.date)).points,[]);
});
test('full rebuild ignores previous generations and handles earliest-date replacement', () => {
  const next = [row('earliest',-5,999), ...rows.slice(1)];
  verify(next, [day(-5),day(0)]);
  assert.deepEqual(rebuildHistoricalChangePoints(next,before,[],true).points,buildHistoricalChangePoints(next));
});
