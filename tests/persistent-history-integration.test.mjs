import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('qualification build routes storage and historical UI to the same version switch', () => {
  const storage = read('src/services/storage.ts'), hook = read('src/hooks/useHistoricalMetricCurves.ts');
  assert.match(storage, /if \(PERSISTENT_HISTORY_ENABLED\) return openHistoricalDatabase\(\)/);
  assert.match(hook, /enabled && !PERSISTENT_HISTORY_ENABLED/);
  assert.match(hook, /PERSISTENT_HISTORY_ENABLED \? persistent : legacy/);
  assert.match(storage, /notifyHistoricalSourceChange\(\)/);
});
test('persistent query and source scheduling use separate effect dependencies and no historical telemetry reader', () => {
  const hook = read('src/hooks/usePersistentHistoricalMetrics.ts');
  assert.match(hook, /coordinateHistoricalHistory\(latest\.current\.entries/);
  assert.match(hook, /\[enabled, key, paused, retryCount\]/);
  assert.match(hook, /\[enabled, key, queryKey, generationId, revision\?\.sourceEpoch, revision\?\.catalogueIdentity\]/);
  assert.doesNotMatch(hook, /readActivityMetricData|scanHistoricalMetrics/);
  assert.match(hook, /requireCurrentProfile\(\)/);
});
test('activity queries are keyed by qualified activity date and Performance uses its own period', () => {
  const app = read('src/App.tsx'), chart = read('src/components/analysis/ActivityMetricAnalytics.tsx');
  assert.match(app, /const historicalDate = summary\?\.profileSnapshot\?\.date\.date/);
  assert.match(app, /kind: 'activity', date: historicalDate/);
  assert.match(app, /kind: 'performance', period: performance\.period/);
  assert.match(chart, /persisted\?\.allTimeBest/);
  assert.match(chart, /recentPeriod\(date!\)/);
});
