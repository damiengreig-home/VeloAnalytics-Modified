import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('ordinary builds use the shared version-2 schema and only persistent historical scheduling', () => {
  const storage = read('src/services/storage.ts'), hook = read('src/hooks/useHistoricalMetricCurves.ts');
  const schema = read('src/services/historicalCurveSchema.ts'), runtime = read('src/lib/historicalRuntime.ts');
  assert.match(schema, /HISTORICAL_DB_VERSION = 2/);
  assert.match(storage, /return openHistoricalDatabase\(\)/);
  assert.match(hook, /return usePersistentHistoricalMetrics\(history, timezone, stale, true, query, requireCurrentProfile\)/);
  for (const source of [storage, hook, runtime]) assert.doesNotMatch(source, /PERSISTENT_HISTORY_ENABLED|VITE_HISTORICAL_CURVES_V2|useLegacyHistoricalMetricCurves|scanHistoricalMetrics/);
  assert.doesNotMatch(storage, /indexedDB\.open\(|DB_VERSION = 1/);
  assert.match(storage, /commitHistoricalSourceChanges\(db,/);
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
