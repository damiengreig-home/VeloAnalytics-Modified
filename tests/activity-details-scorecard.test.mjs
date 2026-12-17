import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('approved scorecard and grouped metadata preserve exports and missing summary measures', () => {
  const source=readFileSync(new URL('../src/components/analysis/ActivityDetails.tsx',import.meta.url),'utf8');
  assert.match(source,/aria-label="Activity performance statistics"/);
  assert.match(source,/'Metric','Min','Avg','Max'/);
  assert.match(source,/xPower \(W\)/);
  assert.match(source,/title="Activity Information"/);
  assert.match(source,/title="Activity Duration"/);
  assert.match(source,/title="Distance & Elevation"/);
  assert.match(source,/title="Training Load & Energy"/);
  assert.match(source,/title="Athlete Configuration"/);
  assert.doesNotMatch(source,/>Performance statistics<\/h4>/);
  assert.match(source,/Power per Kilo \(W\/KG\)/);
  assert.match(source,/Torque \(N·m\)/);
  assert.match(source,/Grade \(%\)/);
  assert.match(source,/Elevation \(M\)/);
  assert.match(source,/Temperature \(°C\)/);
  assert.doesNotMatch(source,/Minimum statistics are not currently retained|Additional measure/);
  for(const action of ['exportOriginal','exportGPX','exportFullCSV','updateActivityName']) assert.ok(source.includes(action));
});

import { minimumObserved, localSourceTime, localInstantTime } from '../src/lib/activityDetailStats.ts';
test('minimum preserves valid zeros and ignores missing/invalid samples',()=>{
  const rows=[{}, {power:0,heartRate:0},{power:100,heartRate:120},{power:NaN,heartRate:130}];
  assert.equal(minimumObserved(rows,'power'),0);
  assert.equal(minimumObserved(rows,'heartRate'),120);
  assert.equal(minimumObserved(rows,'speed'),undefined);
});
test('source time respects configured timezone',()=>{
  const evidence={basis:'fit_session',instant:'2026-12-03T23:30:00Z'};
  assert.equal(localSourceTime(evidence,'Australia/Perth'),'07:30:00');
  assert.equal(localSourceTime(evidence,null),'Unavailable');
});

test('explicit end instant formatting uses configured local timezone and withholds missing evidence',()=>{
  assert.equal(localInstantTime('2026-12-04T01:30:00Z','Australia/Perth'),'09:30:00');
  assert.equal(localInstantTime(null,'Australia/Perth'),'Unavailable');
  assert.equal(localInstantTime('2026-12-04T01:30:00Z',null),'Unavailable');
});

test('active duration and ratio values omit observed suffix while preserving coverage disclosure',()=>{
  const source=readFileSync(new URL('../src/components/analysis/ActivityDetails.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(source,/activeSuffix|\(Observed\)/);
  assert.match(source,/\['Active Duration', duration\(active\)\]/);
  assert.match(source,/\['Active Ratio', activeRatio === null \? '—' : numeric\(activeRatio,'%',1\)\]/);
  assert.match(source,/Cadence coverage:/);
  assert.match(source,/uncovered intervals are not counted as inactive/);
});
