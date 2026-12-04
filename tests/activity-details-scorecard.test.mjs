import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('approved scorecard and grouped metadata preserve exports and missing summary measures', () => {
  const source=readFileSync(new URL('../src/components/analysis/ActivityDetails.tsx',import.meta.url),'utf8');
  assert.match(source,/aria-label="Activity performance statistics"/);
  assert.match(source,/'Metric','Min','Avg','Max'/);
  assert.match(source,/xPower \(weighted power, W\)/);
  assert.match(source,/title="Activity information"/);
  assert.match(source,/title="Applied athlete configuration"/);
  assert.doesNotMatch(source,/Minimum statistics are not currently retained|Additional measure/);
  for(const action of ['exportOriginal','exportGPX','exportFullCSV','updateActivityName']) assert.ok(source.includes(action));
});

import { minimumObserved, localSourceTime } from '../src/lib/activityDetailStats.ts';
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
