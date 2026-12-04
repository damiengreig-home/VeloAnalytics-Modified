import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('approved scorecard and grouped metadata preserve exports and missing summary measures', () => {
  const source=readFileSync(new URL('../src/components/analysis/ActivityDetails.tsx',import.meta.url),'utf8');
  assert.match(source,/aria-label="Activity performance statistics"/);
  assert.match(source,/'Metric','Average','Maximum','Minimum','Additional measure'/);
  assert.match(source,/title="Activity information"/);
  assert.match(source,/title="Applied athlete configuration"/);
  assert.match(source,/Minimum statistics are not currently retained/);
  for(const action of ['exportOriginal','exportGPX','exportFullCSV','updateActivityName']) assert.ok(source.includes(action));
});
