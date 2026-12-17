import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Activity Analysis uses shared metric curves, splits and gradient calculations',()=>{
  const page=read('src/components/pages/ActivityPage.tsx');
  const panels=read('src/components/analysis/ActivityMetricAnalytics.tsx');
  assert.match(page,/<ActivityMetricAnalytics summary=\{summary\}/);
  assert.match(panels,/bestDurationCurve\(telemetry\.timeline, metric, telemetry\.powerAvailable\)/);
  assert.match(panels,/SPLIT_DURATIONS\.map\(seconds => number\(curves\[metric\]/);
  assert.match(panels,/title="Best Splits"/);
  assert.match(panels,/title="By Gradient"/);
  assert.match(panels,/metric === 'power' \|\| metric === 'heartRate'/);
  assert.match(panels,/inputs\.maxHR\.value/);
  assert.match(panels,/inputs\.cp\.value/);
  assert.match(panels,/Unclassified duration:/);
  assert.match(read('src/components/pages/ActivityHistoryPage.tsx'),/<PowerCurveAnalysis\b/);
});
test('Custom chart has one X, multiple Y fields and no secondary axes or associations',()=>{
  const source=read('src/components/analysis/CustomChart.tsx');
  assert.match(source,/Primary X/);
  assert.match(source,/Primary Y/);
  assert.match(source,/primaryY\.includes\(field\.key\)/);
  assert.doesNotMatch(source,/Secondary X|Secondary Y|Series associations/);
  assert.match(source,/assignFieldColours/);
});
