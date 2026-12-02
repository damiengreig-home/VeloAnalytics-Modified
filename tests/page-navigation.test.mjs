import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveNavigation, navigationSearch } from '../src/lib/navigation.ts';

test('navigation defaults to history and recognises each valid page', () => {
  assert.deepEqual(resolveNavigation(''), { page: 'activity-history', openPmc: false });
  for (const page of ['athlete', 'activity', 'activity-history']) {
    assert.deepEqual(resolveNavigation('?page=' + page), { page, openPmc: false });
  }
  assert.deepEqual(resolveNavigation('?page=invalid'), { page: 'activity-history', openPmc: false });
});

test('PMC takes precedence while retired invocations remain inert', () => {
  assert.deepEqual(resolveNavigation('?page=athlete&action=pmc'), { page: 'activity-history', openPmc: true });
  for (const action of ['coach', 'siri', 'readiness']) {
    assert.deepEqual(resolveNavigation('?page=athlete&action=' + action), { page: 'athlete', openPmc: false });
  }
});

test('navigation preserves unrelated parameters and consumes the retained PMC action', () => {
  const search = navigationSearch('?action=pmc&other=keep', 'activity');
  assert.equal(new URLSearchParams(search).get('other'), 'keep');
  assert.equal(new URLSearchParams(search).has('action'), false);
  assert.deepEqual(resolveNavigation(search), { page: 'activity', openPmc: false });
  assert.equal(new URLSearchParams(navigationSearch('?action=siri', 'athlete')).get('action'), 'siri');
});

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('page composition keeps the activity lifecycle in the application shell', () => {
  const app = read('src/App.tsx');
  for (const hook of ['useActivityHistory', 'useMetricsWorker', 'useSharedSettings']) {
    assert.equal((app.match(new RegExp(hook + '\\(', 'g')) || []).length, 1, hook);
  }
  for (const page of ['AthletePage', 'ActivityPage', 'ActivityHistoryPage']) {
    assert.match(app, new RegExp('<' + page + '\\b'));
  }
  const history = read('src/components/pages/ActivityHistoryPage.tsx');
  for (const panel of ['HistorySidebar', 'PmcAnalysis', 'TrainingLoadAnalysis', 'VolumeTrendsAnalysis', 'PowerCurveAnalysis']) {
    assert.match(history, new RegExp('<' + panel + '\\b'));
  }
  assert.match(app, /summary: null/);
});

test('navigation and history selection retain explicit identity and success checks', () => {
  const app = read('src/App.tsx');
  assert.match(app, /await loadFromHistory\(id\)/);
  assert.match(app, /if \(!loaded\)/);
  assert.match(read('src/hooks/useActivityHistory.ts'), /loadGenerationRef\.current !== generation/);
  assert.match(read('src/components/layout/HistorySidebar.tsx'), /h\.id === currentActivityId/);
  assert.match(read('src/hooks/usePageNavigation.ts'), /addEventListener\('popstate'/);
});

test('historical filters and comparison remain independent of the activity page', () => {
  const app = read('src/App.tsx');
  assert.match(app, /const \[historySearch, setHistorySearch\] = useState/);
  assert.match(app, /const \[volumeMetric, setVolumeMetric\] = useState/);
  assert.match(read('src/components/layout/Header.tsx'), /aria-current=/);
});

test('Athlete equipment collection and panel expansion use distinct props', () => {
  const app = read('src/App.tsx');
  const athlete = read('src/components/pages/AthletePage.tsx');
  assert.equal((athlete.match(/^\s*equipment:\s*Equipment\[\];$/gm) || []).length, 1);
  assert.doesNotMatch(athlete, /^\s*equipment:\s*Panel;/m);
  assert.match(athlete, /^\s*equipmentPanel:\s*Panel;/m);
  assert.match(athlete, /panel=\{p\.equipmentPanel\}/);
  assert.match(athlete, /p\.equipment\.map\(/);
  const invocation = app.match(/<AthletePage\b[\s\S]*?\/>/);
  assert.ok(invocation);
  assert.equal((invocation[0].match(/\bequipment\s*=/g) || []).length, 1);
  assert.equal((invocation[0].match(/\bequipmentPanel\s*=/g) || []).length, 1);
  assert.match(invocation[0], /equipment=\{settings\.equipment\}/);
  assert.match(invocation[0], /equipmentPanel=\{\{ expanded: isAthleteEquipmentExpanded, setExpanded: setIsAthleteEquipmentExpanded \}\}/);
});
 
test('Activity equipment selector has a stable identity, accessible name and focus indication', () => {
  const source = read('src/components/analysis/SummaryCards.tsx');
  // The first greater-than character can belong to a JSX arrow function.
  const selector = source.match(/<select\b[\s\S]*?<\/select>/);
  assert.ok(selector);
  // Bind the checks to the selector's own attributes, not a child option.
  const opening = selector[0].match(/^<select\b[\s\S]*?\bclassName="([^"]*)"\s*>/);
  assert.ok(opening);
  assert.match(opening[0], /id="activity-equipment"/);
  assert.match(opening[0], /name="activityEquipment"/);
  assert.match(opening[0], /aria-label="Equipment used"/);
  assert.ok(opening[1].split(/\s+/).includes('focus-visible:outline'));
});

test('Manual W prime configuration uses joules consistently without changing storage', () => {
  const settings = read('src/components/modals/SettingsModal.tsx');
  const field = settings.slice(settings.indexOf('id="settings-manual-wprime"'));
  const control = field.slice(0, field.indexOf('</div>'));
  assert.match(control, />J<\/span>/);
  assert.match(control, /setManualWPrime\(e\.target\.value \? parseInt\(e\.target\.value\) : null\)/);
  assert.match(read('src/components/pages/AthletePage.tsx'), /p\.manualWPrime \+ ' J'/);
  assert.match(read('src/services/metrics.ts'), /DEFAULT_FALLBACK_WPRIME = 15000; \/\/ 15kJ/);
});
