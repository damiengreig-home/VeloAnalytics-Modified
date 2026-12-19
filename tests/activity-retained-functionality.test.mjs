import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { hasRouteCoordinates } from '../src/lib/routeCoordinates.ts';
import { formatLapValue, lapWork } from '../src/lib/activityDetailStats.ts';

test('route coordinates accept zero axes and reject missing or impossible positions', () => {
  for (const point of [{ latitude: 0, longitude: 115 }, { latitude: -32, longitude: 0 }]) {
    assert.equal(hasRouteCoordinates(point), true);
  }
  for (const point of [undefined, {}, { latitude: 0 }, { latitude: 91, longitude: 42 },
    { latitude: -32, longitude: Infinity }, { latitude: NaN, longitude: 42 },
    { latitude: -32, longitude: -181 }]) {
    assert.equal(hasRouteCoordinates(point), false);
  }
});

test('lap values distinguish measured zero from missing observations and work', () => {
  assert.equal(formatLapValue(0), '0');
  assert.equal(formatLapValue(0, 1), '0.0');
  assert.equal(formatLapValue(undefined), '—');
  assert.equal(formatLapValue(NaN, 0, ''), '');
  assert.equal(formatLapValue(lapWork({ duration: 120 })), '—');
  assert.equal(formatLapValue(lapWork({ avgPower: 0, duration: 120 })), '0');
  assert.equal(formatLapValue(lapWork({ avgPower: 175, duration: 120 })), '21');
});

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('activating another recording clears the previous name draft', () => {
  const app = read('src/App.tsx');
  const start = app.indexOf('const onForegroundActivityActivated');
  const end = app.indexOf('}, [cancelPendingLoad, navigate]);', start);
  assert.ok(start >= 0 && end > start);
  const activation = app.slice(start, end);
  assert.match(activation, /setIsEditingName\(false\)/);
  assert.match(activation, /setEditedName\(''\)/);
});

test('original exports keep recovered bytes local to the export and its source record', () => {
  const source = read('src/hooks/useExportActions.ts');
  assert.doesNotMatch(source, /setOriginalFile/);
  assert.match(source, /cacheActivityOriginalFile\(currentActivityId, stored/);
});
