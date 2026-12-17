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
  assert.match(read('src/components/pages/ActivityHistoryPage.tsx'),/<MetricCurve\b/);
});
test('Custom chart has one X, multiple Y fields and no secondary axes or associations',()=>{
  const source=read('src/components/analysis/CustomChart.tsx');
  assert.match(source,/Primary X/);
  assert.match(source,/Primary Y/);
  assert.match(source,/primaryY\.includes\(field\.key\)/);
  assert.doesNotMatch(source,/Secondary X|Secondary Y|Series associations/);
  assert.match(source,/assignFieldColours/);
});

test('shared Metric Curve retains CP and suppresses duplicate all-time/period series in all-time scope',()=>{
  const panels=read('src/components/analysis/ActivityMetricAnalytics.tsx');
  const app=read('src/App.tsx');
  assert.match(panels,/name: 'All Time Best'/);
  assert.match(panels,/name: '90 Day Best'/);
  assert.match(panels,/const primary = period \?/);
  assert.match(panels,/name: 'Period Best'/);
  assert.match(panels,/: \[\{ key: 'best', name: 'Best'/);
  assert.match(panels,/const cpLine = metric === 'power' && validThreshold/);
  assert.match(panels,/<ReferenceLine y=\{reference!\}/);
  assert.match(panels,/if \(historical\.pending\) return \[\]/);
  assert.match(app,/currentReference: \{ cp, maxHR, date: settings\.referenceDate \}/);
  const hook=read('src/hooks/useHistoricalMetricCurves.ts');
  assert.match(hook,/usePersistentHistoricalMetrics\(history, timezone, stale, true, query, requireCurrentProfile\)/);
  assert.doesNotMatch(hook,/readActivityMetricData|scanHistoricalMetrics/);
  const worker=read('src/workers/historicalCurves.worker.ts');
  assert.match(worker,/profileInputsMatch\(/);
  assert.match(worker,/profileSemanticKey\(/);
  assert.doesNotMatch(hook,/saveActivityData|commitActivityProfileRefresh|loadFromHistory/);
});

test('metric and PMC chart labels have fixed font weight and no animated blurred tooltip; metric series order is explicit', () => {
  const metric=read('src/components/analysis/ActivityMetricAnalytics.tsx');
  const pmc=read('src/components/analysis/PmcAnalysis.tsx');
  for(const source of [metric,pmc]) {
    assert.match(source,/isAnimationActive=\{false\} useTranslate3d=\{false\}/);
    assert.match(source,/itemStyle=\{\{ fontWeight: 400 \}\}/);
    assert.match(source,/labelStyle=\{\{ [^}]*fontWeight: 400/);
    assert.match(source,/backgroundColor: 'var\(--app-bg\)'/);
    assert.doesNotMatch(source,/backdropFilter|WebkitBackdropFilter/);
  }
  assert.match(metric,/const series = \[\.\.\.historicalSeries, \.\.\.\(curves/);
  assert.match(metric,/<Tooltip[^>]*itemSorter=\{seriesOrder\}/);
  assert.match(metric,/<Legend[^>]*itemSorter=\{seriesOrder\}/);
  assert.match(metric,/key: 'allTime'[\s\S]*?key: 'recent'/);
});
test('gradient values omit statistic suffixes but retain definition in the note',()=>{
  const source=read('src/components/analysis/ActivityMetricAnalytics.tsx');
  assert.match(source,/label: 'Grade \(%\)', values: groups\.map\(g => g\.grade === null \? '—' : number\(g\.grade, 1\)\)/);
  assert.match(source,/average for Flat, maximum for Ascent and minimum for Descent/);
});
