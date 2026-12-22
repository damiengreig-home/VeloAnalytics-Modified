import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveNavigation, navigationSearch, PAGES } from '../src/lib/navigation.ts';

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
  assert.match(app, /<HistorySidebar\b/);
  assert.doesNotMatch(history, /<HistorySidebar\b/);
  for (const panel of ['PmcAnalysis', 'TrainingLoadAnalysis', 'VolumeTrendsAnalysis', 'MetricCurve']) {
    assert.match(history, new RegExp('<' + panel + '\\b'));
  }
  assert.match(app, /curve=\{\{ historical: historicalMetrics, today: performance.today, period: performance.period/);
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

test('equipment configuration is owned exclusively by Settings while activity assignment remains available', () => {
  const app = read('src/App.tsx');
  const athlete = read('src/components/pages/AthletePage.tsx');
  const modal = read('src/components/modals/SettingsModal.tsx');
  const dashboard = read('src/hooks/useDashboardState.ts');
  const equipment = modal.slice(modal.indexOf("activeTab === 'equipment'"), modal.indexOf("activeTab === 'garmin'"));
  assert.doesNotMatch(athlete, /equipmentPanel|p\.equipment|title="Equipment"/);
  const invocation = app.match(/<AthletePage\b[\s\S]*?\/>/)?.[0];
  assert.ok(invocation);
  assert.doesNotMatch(invocation, /\bequipment=|\bequipmentPanel=|\bactiveBikeId=/);
  assert.match(equipment, /equipment\.map\(\(bike\)/);
  assert.match(equipment, /addBike\(/);
  assert.match(equipment, /updateBike\(bike\.id/);
  assert.match(equipment, /removeBike\(bike\.id\)/);
  assert.match(equipment, /setActiveBikeId\(bike\.id\)/);
  assert.doesNotMatch(app + dashboard, /isAthleteEquipmentExpanded|isAthleteZonesExpanded/);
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


test('Athlete parameters and Settings zones use accessible tables with group-level zone editing', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const athlete = read('src/components/pages/AthletePage.tsx');
  const parameterTable = editor.match(/<table aria-label="Effective parameters"[\s\S]*?<\/table>/)?.[0];
  const zones = read('src/components/modals/TrainingZoneConfiguration.tsx');
  const zoneTable = zones.match(/<table aria-label=\{group\.label\}[\s\S]*?<\/table>/)?.[0];
  assert.ok(parameterTable);
  assert.ok(zoneTable);
  const headers = table => [...table.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]);
  assert.deepEqual(headers(parameterTable), ['Parameter', 'Value', 'Version']);
  assert.deepEqual(headers(zoneTable), ['Zone number', 'Zone title', 'Zone percent range']);
  assert.match(parameterTable, /begin\(kind, record\)/);
  assert.doesNotMatch(zoneTable, /<button\b|aria-label="Actions"/);
  assert.doesNotMatch(zones, /function editZone\(/);
  assert.match(zones, /setExpanded\(previous => \(\{ \.\.\.previous, \[kind\]: previous\[kind\] === undefined \? 0 : undefined \}\)\)/);
  assert.match(zones, /onClick=\{\(\) => toggleEditor\(group\.kind\)\}/);
  assert.match(zones, /className="[^"]*text-orange-500[^"]*">\s*Edit \{group\.label\}s/);
  assert.match(zoneTable, /table-fixed/);
  assert.deepEqual([...zoneTable.matchAll(/<col className="w-\[(\d+)%\]" \/>/g)].map(m => Number(m[1])), [22,48,30]);
  assert.match(zones, /aria-label="Training Zone Configuration"/);
  assert.match(zones, /label: 'Power Zone'/);
  assert.match(zones, /label: 'Heart Rate Zone'/);
  assert.doesNotMatch(athlete, /TrainingZoneEditor|Training Zone Configuration/);
  assert.match(parameterTable, /profile\.schemaVersion === 4 && kind === 'cp'[\s\S]*referenceCPProvenance\(input\.provenance\)/);
  assert.match(parameterTable, /parameterKinds\.filter\(kind => isEditable\(profile, kind\)\)/);
  assert.match(zones, /<TrainingZoneEditor\b/);
  assert.doesNotMatch(editor, /thresholdRunPaceSecPerKm|criticalSwimSpeedSecPer100m/);
  assert.match(editor, /profile\.records\.filter\(record => isEditable\(profile, record\.kind\)\)/);
  assert.match(read('src/lib/athleteProfile.ts'), /thresholdRunPaceSecPerKm/);
  assert.match(read('src/lib/athleteProfile.ts'), /criticalSwimSpeedSecPer100m/);
});


test('Athlete configuration history is a separate controlled panel with a shared dated editor', () => {
  const page = read('src/components/pages/AthletePage.tsx');
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const app = read('src/App.tsx');
  const dashboard = read('src/hooks/useDashboardState.ts');
  const historyPanel = page.match(/<SettingPanel title="Parameter History"[\s\S]*?<\/SettingPanel>/)?.[0];
  assert.ok(historyPanel);
  assert.match(historyPanel, /panel=\{p\.configurationHistory\}/);
  assert.match(historyPanel, /<AthleteConfigurationHistory profile=\{p\.profile\} defaults=\{p\.defaults\} onEditRecord=\{editHistoryRecord\}/);
  assert.match(page, /function editHistoryRecord\(request: HistoryEditRequest\) \{\s*p\.physiology\.setExpanded\(true\);/);
  assert.match(editor, /onEditRecord\(record \? \{ recordId: record\.id \} : \{ baselineKind: kind \}\)/);
  assert.match(editor, /profile\.records\.find\(r => r\.id === historyEditRequest\.recordId\)/);
  assert.doesNotMatch(editor, /setAsOf\(/);
  assert.match(editor, /const effective = snapshotForReferenceDate\(profile, referenceDate, defaults\)/);
  assert.match(editor, /makeDraft\(record\.kind, record\.from, record\.value, 'correct', record\)/);
  assert.doesNotMatch(editor.slice(editor.indexOf('export function AthleteProfileEditor(')), /visibleRecords\.map/);
  assert.match(dashboard, /const \[isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded\] = useState\(true\)/);
  assert.match(app, /\bisAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded\b/);
  assert.match(app, /configurationHistory=\{\{ expanded: isAthleteConfigurationHistoryExpanded, setExpanded: setIsAthleteConfigurationHistoryExpanded \}\}/);
});


test('Parameter History retains accessible columns and contains no zone history', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const history = editor.slice(editor.indexOf('export function AthleteConfigurationHistory('), editor.indexOf('export function AthleteProfileEditor('));
  const table = history.match(/<table aria-label="Parameter History"[\s\S]*?<\/table>/)?.[0];
  assert.ok(table);
  assert.deepEqual([...table.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]), ['Parameter', 'Value', 'Version', 'Start date', 'End date']);
  assert.match(history, /configurationHistoryRows\(visibleRecords, Object\.fromEntries\(parameterKinds\.filter\(kind => isEditable\(profile, kind\)\)/);
  assert.match(history, /editAction\(record, kind, parameter\)/);
  assert.doesNotMatch(history, /Power Zone History|Heart Rate Zone History|zoneActions|projectZoneHistory/);
  assert.equal((history.match(/record \? record\.to : baselineEnd\(visibleRecords, kind\)/g) || []).length, 1);
});

test('Athlete editor fixes version or correction intent by entry point, never by date or selector', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const page = read('src/components/pages/AthletePage.tsx');
  assert.match(editor, /record\?\.value \?\? effective\.inputs\[kind\]\.value, 'new', record\)/);
  assert.match(editor, /makeDraft\(record\.kind, record\.from, record\.value, 'correct', record\)/);
  assert.match(editor, /prepareProfileEdit\(intent, from, record\)/);
  assert.match(editor, /save\(applyProfileEdit\(profile, draft, candidate\)\)/);
  assert.doesNotMatch(editor, /name="profileChangeType"|suggestedFrom/);
  assert.match(editor, /name="effectiveTo" type="date" readOnly/);
  assert.match(editor, /draft\.operation === 'correct' \|\| draft\.operation === 'baseline' \? 'Save correction' : 'Save new version'/);
  assert.match(editor, />Edit<\/button>/);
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
  assert.match(history, /\{record && <> \/ <button/);
  assert.match(history, /baselineEnd\(visibleRecords, kind\)/);
  assert.match(editor, /input\.version \?\? 'Not assigned' : BASELINE_VERSION/);
});


test('global zone editing is separate from the effective-dated parameter editor',()=>{
  const editor=read('src/components/pages/TrainingZoneEditor.tsx');
  const parameters=read('src/components/pages/AthleteProfileEditor.tsx');
  const page=read('src/components/pages/AthletePage.tsx');
  assert.match(editor,/onChange\(updateZoneLowerBoundary\(zones, position, lower\)\)/);
  assert.doesNotMatch(editor,/Save zone configuration|>Cancel<\/button>|onSubmit=/);
  assert.doesNotMatch(editor,/effectiveFrom|effectiveTo|type="date"|Version/);
  assert.doesNotMatch(parameters,/createAthleteZoneVersions|correctAthleteZoneVersion|deleteAthleteZoneVersion|zoneVersionId|zone-global/);
  assert.doesNotMatch(page,/Global percentage ranges apply to every activity/);
  assert.match(read('src/components/modals/TrainingZoneConfiguration.tsx'),/Global percentage ranges apply to every activity/);
});

test('Athlete current parameters always use the current reference date without inspection controls', () => {
  const editor = read('src/components/pages/AthleteProfileEditor.tsx');
  const settings = read('src/hooks/useCanonicalAthleteSettings.ts');
  assert.doesNotMatch(editor, /athlete-as-of|athlete-timezone|setAsOf|timezoneError|Inspect profile as of|Fallback activity timezone/);
  assert.match(editor, /const effective = snapshotForReferenceDate\(profile, referenceDate, defaults\)/);
  assert.match(editor, /makeDraft\(kind, referenceDate,/);
  assert.match(editor, /makeDraft\(record\.kind, record\.from, record\.value, 'correct', record\)/);
  assert.match(settings, /const referenceDate = profileReferenceDate\(\);/);
});

test('general Settings owns the explicit activity timezone and writes through canonical profile persistence', () => {
  const modal = read('src/components/modals/SettingsModal.tsx');
  const app = read('src/App.tsx');
  const hook = read('src/hooks/useCanonicalAthleteSettings.ts');
  const general = modal.slice(modal.indexOf("activeTab === 'general'"), modal.indexOf("activeTab === 'zones'"));
  assert.match(general, /<label htmlFor="fallback-activity-timezone"[^>]*>Local Timezone<\/label>/);
  assert.match(general, /<select id="fallback-activity-timezone"/);
  assert.doesNotMatch(general, /onClick=\{saveActivityTimeZone\}|>Save<\/button>/);
  assert.doesNotMatch(general, /<input id="fallback-activity-timezone"/);
  assert.match(general, /<option value="">Not configured<\/option>/);
  assert.match(general, /timeZoneOptions\.map\(zone => <option key=\{zone\} value=\{zone\}/);
  assert.match(modal, /activityTimeZoneOptions\(fallbackActivityTimeZone\)/);
  assert.match(general, /Saved timezone: \{fallbackActivityTimeZone/);
  assert.match(modal, /onSaveProfileSettingsDraft\(openedProfile, powerDraft, hrDraft, activityTimeZoneDraft, cadenceDraft, openedCadence\)/);
  assert.match(app, /fallbackActivityTimeZone=\{settings\.athleteProfile\.fallbackTimeZone\}/);
  assert.match(app, /onSaveProfileSettingsDraft=\{settings\.saveProfileSettingsDraft\}/);
  assert.match(hook, /const current = requireCurrentProfile\(\);/);
  assert.match(hook, /applyProfileSettingsDraft\(current, opened, power, hr, timezone\)/);
  assert.match(hook, /if \(candidate !== current\) commitAthleteProfile\(candidate\)/);
  assert.doesNotMatch(read('src/components/pages/AthleteProfileEditor.tsx'), /Fallback activity timezone|Inspect profile as of/);
});

test('Local Timezone is staged until the shared Save Settings action', () => {
  const modal = read('src/components/modals/SettingsModal.tsx');
  assert.match(modal, /onClick=\{handleSaveSettings\}[\s\S]*?>\s*Save Settings\s*<\/button>/);
  assert.match(modal, /function handleSaveSettings\(\) \{[\s\S]*?onSaveProfileSettingsDraft\(openedProfile, powerDraft, hrDraft, activityTimeZoneDraft, cadenceDraft, openedCadence\);[\s\S]*?setShowSettings\(false\);[\s\S]*?catch \(error\) \{[\s\S]*?setProfileSaveError\(message\);/);
  assert.match(modal, /onChange=\{e => setActivityTimeZoneDraft\(e\.target\.value\)\}/);
  assert.match(modal, /if \(showSettings\) \{\s*setActivityTimeZoneDraft\(fallbackActivityTimeZone \?\? ''\);/);
  assert.doesNotMatch(modal, /function saveActivityTimeZone\(/);
});

test('Settings Zones uses the canonical zone editor without changing Athlete panel ownership', () => {
  const app = read('src/App.tsx');
  const modal = read('src/components/modals/SettingsModal.tsx');
  const zones = read('src/components/modals/TrainingZoneConfiguration.tsx');
  const athlete = read('src/components/pages/AthletePage.tsx');
  const section = modal.slice(modal.indexOf("activeTab === 'zones'"), modal.indexOf("activeTab === 'equipment'"));
  assert.match(section, /<TrainingZoneConfiguration profile=\{athleteProfile\} powerZones=\{powerDraft\} hrZones=\{hrDraft\} setPowerZones=\{setPowerDraft\} setHrZones=\{setHrDraft\}/);
  assert.doesNotMatch(section, /Manage athlete zones|onOpenAthlete/);
  assert.match(zones, /onChange=\{group\.kind === 'powerZoneDefinitions' \? p\.setPowerZones : p\.setHrZones\}/);
  assert.match(zones, /aria-expanded=\{expanded\[group\.kind\] !== undefined\}/);
  assert.match(zones, /retiredZoneConfiguration\.referenceDate/);
  assert.match(zones, /zone\.percentMax >= 999 \? '∞'/);
  const settings = app.match(/<SettingsModal\b[\s\S]*?\/>/)?.[0];
  assert.ok(settings);
  assert.match(settings, /athleteProfile=\{settings\.athleteProfile\}/);
  assert.match(settings, /onSaveProfileSettingsDraft=\{settings\.saveProfileSettingsDraft\}/);
  assert.match(settings, /powerZones=\{powerZoneDefinitions\}/);
  assert.match(settings, /hrZones=\{hrZoneDefinitions\}/);
  assert.match(athlete, /<SettingPanel title="Athlete configuration"/);
  assert.match(athlete, /<SettingPanel title="Parameter History"/);
  assert.match(athlete, /Athlete summary/);
  assert.doesNotMatch(athlete, /Training Zone Configuration|title="Equipment"/);
});

test('Activity History recalculation uses the guarded cache refresh without changing selection', () => {
  const page = read('src/components/pages/ActivityHistoryPage.tsx');
  const hook = read('src/hooks/useActivityHistory.ts');
  const app = read('src/App.tsx');
  const batch = hook.slice(hook.indexOf('const recalculateAffectedActivities'), hook.indexOf('const removeFromHistory'));
  assert.match(page, /onClick=\{p\.onRecalculate\}[\s\S]*?>Recalculate<\/button>/);
  assert.match(app, /onRecalculate=\{\(\) => void recalculateAffectedActivities\(\)\}/);
  assert.match(batch, /refreshProfileBatch\(\[\.\.\.recoveryActivityIds\]/);
  assert.match(batch, /commitActivityProfileRefresh\(id,/);
  assert.match(batch, /profileInputsMatch\(refreshed\.summary\.profileSnapshot, settings\.resolveActivityProfile/);
  assert.doesNotMatch(batch, /setCurrentActivityId\(|loadFromHistory\(|saveActivityData\(/);
});

test('Athlete summary precedes effective configuration and parameter history', () => {
  const page = read('src/components/pages/AthletePage.tsx');
  const summary = page.indexOf('>Athlete summary</h3>');
  const configuration = page.indexOf('<SettingPanel title="Athlete configuration"');
  const history = page.indexOf('<SettingPanel title="Parameter History"');
  assert.ok(summary >= 0 && configuration > summary && history > configuration);
});

test('zone editors use compact accessible tables and retain staged add and delete actions', () => {
  const editor = read('src/components/pages/TrainingZoneEditor.tsx');
  const table = editor.match(/<table\b[\s\S]*?<\/table>/)?.[0];
  assert.ok(table);
  assert.deepEqual([...table.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]),
    ['Zone Name', 'Lower Boundary', 'Upper Boundary', 'Colour']);
  assert.match(table, /<th scope="col" aria-label="Actions"[^>]*\/>/);
  assert.match(table, /aria-label=\{'Delete zone ' \+ \(position \+ 1\)\}/);
  assert.match(table, /className="[^"]*text-orange-500[^"]*"[\s\S]*?removeZone\(zones, position\)\)\}>Delete<\/button>/);
  assert.match(table, /disabled=\{zones.length <= 1\}/);
  assert.match(table, /readOnly=\{position === 0\}/);
  assert.match(table, /<input readOnly aria-label=\{'Zone ' \+ \(position \+ 1\) \+ ' upper boundary/);
  assert.match(editor, /appendZone\(zones, kind\)\)\}>Add zone<\/button>/);
  assert.doesNotMatch(editor, /Remove zone|Save zone configuration/);
});

test('Metric Analysis smoothing is isolated from general chart smoothing and persisted independently', () => {
  const app = read('src/App.tsx');
  const settings = read('src/hooks/useSharedSettings.ts');
  const modal = read('src/components/modals/SettingsModal.tsx');
  assert.match(app, /const smoothedData = useDataSmoothing\(data, smoothingWindow\)/);
  assert.match(app, /const metricSmoothedData = useDataSmoothing\(data, metricSmoothingWindow\)/);
  assert.match(app, /metrics=\{\{[^\n]*smoothingWindow: metricSmoothingWindow, setSmoothingWindow: setMetricSmoothingWindow, smoothedData: metricSmoothedData/);
  assert.match(app, /wPrime=\{\{[^\n]*\bsmoothedData,/);
  assert.match(app, /smoothingWindow=\{smoothingWindow\}\s*setSmoothingWindow=\{settings\.setSmoothingWindow\}/);
  assert.match(settings, /localStorage\.setItem\('veloanalytics_smoothing', smoothingWindow\.toString\(\)\)/);
  assert.match(settings, /localStorage\.setItem\('veloanalytics_metric_smoothing', metricSmoothingWindow\.toString\(\)\)/);
  assert.match(settings, /smoothingWindow,\s*metricSmoothingWindow,\s*aiSettings: redactCoachCredentials\(aiSettings\),/);
  assert.match(modal, /id="settings-smoothing"[\s\S]*?min="1"\s*max="60"\s*value=\{smoothingWindow\}/);
});


test('Performance uses the approved visible labels without changing legacy route', () => {
  assert.deepEqual(PAGES.map(page => page.label), ['Athlete', 'Activity', 'Performance']);
  assert.equal(resolveNavigation('?page=activity-history').page, 'activity-history');
});
