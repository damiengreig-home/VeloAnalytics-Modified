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

test('Manual W prime configuration uses joules consistently in the canonical editor', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  assert.match(editor, /manualWPrime: \["Manual W' capacity", 'J'\]/);
  assert.match(editor, /Number\(draft\.numberValue\)/);
  assert.match(read('src/services/metrics.ts'), /DEFAULT_FALLBACK_WPRIME = 15000; \/\/ 15kJ/);
  assert.doesNotMatch(read('src/App.tsx'), /useDataRecalculator\(/);
  assert.match(read('src/App.tsx'), /summary && activityProfileCurrent \?/);
});


test('Athlete parameters and current zones use accessible tables with scoped edit actions', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const athlete = read('src/components/pages/AthletePage.tsx');
  const parameterTable = editor.match(/<table aria-label="Effective parameters"[\s\S]*?<\/table>/)?.[0];
  const zoneTable = athlete.match(/<table aria-label=\{group\.label\}[\s\S]*?<\/table>/)?.[0];
  assert.ok(parameterTable);
  assert.ok(zoneTable);
  const headers = table => [...table.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]);
  assert.deepEqual(headers(parameterTable), ['Parameter', 'Value', 'Version']);
  assert.deepEqual(headers(zoneTable), ['Zone number', 'Zone title', 'Zone percent range']);
  assert.match(parameterTable, /begin\(kind, record\)/);
  assert.match(zoneTable, /editZone\(group\.kind, index\)/);
  assert.match(athlete, /date: p\.referenceDate/);
  assert.match(athlete, /title="Training Zone Configuration"/);
  assert.match(athlete, /label: 'Power Zone'/);
  assert.match(athlete, /label: 'Heart Rate Zone'/);
  assert.match(zoneTable, /aria-label="Actions"/);
  assert.doesNotMatch(parameterTable, /input\.provenance/);
  assert.match(editor, /snapshotForReferenceDate\(profile, date, defaults\)/);
  assert.match(editor, /focusZoneIndex: index/);
  assert.doesNotMatch(editor, /thresholdRunPaceSecPerKm|criticalSwimSpeedSecPer100m/);
  assert.match(editor, /profile\.records\.filter\(record => isEditable\(record\.kind\)\)/);
  assert.match(read('src/lib/athleteProfile.ts'), /thresholdRunPaceSecPerKm/);
  assert.match(read('src/lib/athleteProfile.ts'), /criticalSwimSpeedSecPer100m/);
});


test('Athlete configuration history is a separate controlled panel with a shared dated editor', () => {
  const page = read('src/components/pages/AthletePage.tsx');
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const app = read('src/App.tsx');
  const dashboard = read('src/hooks/useDashboardState.ts');
  const historyPanel = page.match(/<SettingPanel title="Configuration history"[\s\S]*?<\/SettingPanel>/)?.[0];
  assert.ok(historyPanel);
  assert.match(historyPanel, /panel=\{p\.configurationHistory\}/);
  assert.match(historyPanel, /<AthleteConfigurationHistory profile=\{p\.profile\} defaults=\{p\.defaults\} onEditRecord=\{editHistoryRecord\}/);
  assert.match(page, /function editHistoryRecord\(request: HistoryEditRequest\) \{\s*p\.physiology\.setExpanded\(true\);/);
  assert.match(editor, /onEditRecord\(record \? \{ recordId: record\.id \} : \{ baselineKind: kind, zoneIndex \}\)/);
  assert.match(editor, /profile\.records\.find\(r => r\.id === historyEditRequest\.recordId\)/);
  assert.match(editor, /setAsOf\(record\.from\)/);
  assert.match(editor, /makeDraft\(record\.kind, record\.from, record\.value, 'correct', record\)/);
  assert.doesNotMatch(editor.slice(editor.indexOf('export function AthleteProfileEditor(')), /visibleRecords\.map/);
  assert.match(dashboard, /const \[isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded\] = useState\(false\)/);
  assert.match(app, /\[isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded\],/);
  assert.match(app, /configurationHistory=\{\{ expanded: isAthleteConfigurationHistoryExpanded, setExpanded: setIsAthleteConfigurationHistoryExpanded \}\}/);
});


test('Configuration history uses three accessible tables with exact requested columns and retained edit actions', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const history = editor.slice(editor.indexOf('export function AthleteConfigurationHistory('), editor.indexOf('export function AthleteProfileEditor('));
  const headers = name => {
    const table = history.match(new RegExp('<table aria-label="' + name + '"[\\s\\S]*?</table>'))?.[0];
    assert.ok(table, name);
    return [...table.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]);
  };
  assert.deepEqual(headers('Parameter History'), ['Parameter', 'Value', 'Version', 'Start date', 'End date']);
  const zoneTable = history.match(/<table aria-label=\{group\.title\}[\s\S]*?<\/table>/)?.[0];
  assert.ok(zoneTable);
  assert.deepEqual([...zoneTable.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]), ['Zone number', 'Zone title', 'Zone percent range', 'Version', 'Start date', 'End date']);
  assert.match(history, /title: 'Power Zone History'/);
  assert.match(history, /title: 'Heart Rate Zone History'/);
  assert.match(history, /configurationHistoryRows\(visibleRecords, labels, baseline\)/);
  assert.match(history, /onEditRecord\(record \? \{ recordId: record\.id \} : \{ baselineKind: kind, zoneIndex \}\)/);
  assert.match(history, /editAction\(record, kind, parameter\)/);
  assert.match(history, /zoneActions\(record, kind, number, group\.title \+ ' zone ' \+ number\)/);
  assert.equal((history.match(/record \? record\.to : baselineEnd\(visibleRecords, kind\)/g) || []).length, 1);
  assert.match(history, /projectZoneHistory\(profile, defaults\)/);
});


test('Athlete editor fixes version or correction intent by entry point, never by date or selector', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const page = read('src/components/pages/AthletePage.tsx');
  assert.match(editor, /makeDraft\(kind, date, input\.value, 'new'\)/);
  assert.match(editor, /operation:'zone-new'/);
  assert.match(editor, /record\?\.value \?\? effective\?\.inputs\[kind\]\.value, 'new', record\)/);
  assert.match(editor, /makeDraft\(record\.kind, record\.from, record\.value, 'correct', record\)/);
  assert.match(editor, /prepareProfileEdit\(intent, from, record\)/);
  assert.match(editor, /save\(applyProfileEdit\(profile, draft, candidate\)\)/);
  assert.doesNotMatch(editor, /name="profileChangeType"|suggestedFrom/);
  assert.match(editor, /name="effectiveTo" type="date" readOnly/);
  assert.match(editor, /draft\.operation === 'correct' \|\| draft\.operation === 'baseline' \|\| draft\.operation === 'zone-correct' \? 'Save correction' : 'Save new version'/);
  assert.match(page, />Edit<\/button>/);
});


test('Athlete displays business versions instead of technical correction revisions', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  assert.match(editor, /record\?\.version \?\? BASELINE_VERSION/);
  assert.match(editor, /input\.version \?\? 'Not assigned'/);
  assert.match(editor, /without changing its version number/);
  assert.doesNotMatch(editor, />Revision<\/th>/);
  assert.doesNotMatch(editor, /revision \{record\.revision\}/);
});


test('configuration history baseline dates and all row edit actions are consistent', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const history = editor.slice(editor.indexOf('export function AthleteConfigurationHistory('),editor.indexOf('export function AthleteProfileEditor('));
  assert.match(history, /snapshotAtDate\(profile, \{ date: null, provenance: 'unknown' \}, defaults\)/);
  assert.equal((history.match(/record\?\.from \?\? BASELINE_START/g) || []).length, 2);
  assert.match(history, /<td className="px-3 py-2 text-right">\{editAction\(record, kind, parameter\)\}<\/td>/);
  assert.match(history, /<td className="px-3 py-2 text-right">\{zoneActions\(record, kind, number, group\.title \+ ' zone ' \+ number\)\}<\/td>/);
  assert.doesNotMatch(history, /\{provenance\}|>Edit \/ close<\/button>/);
  assert.match(editor, /save\(correctProfileBaseline\(profile, draft\.kind, value, draft\.expectedKey, defaults\)\)/);
  assert.match(read('src/lib/athleteProfileHistory.ts'), /BASELINE_START = '1900-01-01'/);
});


test('history supports confirmed dated deletion and derived baseline boundaries', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const history = editor.slice(editor.indexOf('export function AthleteConfigurationHistory('),editor.indexOf('export function AthleteProfileEditor('));
  assert.doesNotMatch(history, />Zone History<\/h4>/);
  assert.match(history, /window\.confirm\(/);
  assert.match(history, /onSaveProfile\(deleteProfileVersion\(profile, record\.id, record\.revision\)\)/);
  assert.match(history, /\{record && !isZones\(kind\) && <> \/ <button/);
  assert.match(history, /baselineEnd\(visibleRecords, kind\)/);
  assert.match(editor, /input\.version \?\? 'Not assigned' : BASELINE_VERSION/);
});


test('zone history routes creation, correction and confirmed deletion by numbered version identity',()=>{
  const editor=read('src/components/pages/AthleteProfileEditor.tsx');
  const history=editor.slice(editor.indexOf('export function AthleteConfigurationHistory('),editor.indexOf('export function AthleteProfileEditor('));
  assert.match(history,/onEditRecord\(record \? \{ zoneVersionId: record\.id \}/);
  assert.match(history,/onSaveProfile\(deleteAthleteZoneVersion\(profile, defaults, record\)\)/);
  assert.match(history,/Only this numbered-zone version will be removed/);
  assert.match(editor,/save\(correctAthleteZoneVersion\(profile,defaults,draft\.zoneRecord,draft\.from,draft\.zoneValue\)\)/);
  assert.match(editor,/save\(createAthleteZoneVersions\(profile,defaults,draft\.kind,draft\.from,draft\.originalZones,draft\.zones/);
  assert.match(history,/ranges\.map\(range/);
});
