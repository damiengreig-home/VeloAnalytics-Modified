import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('dashboard and header have no retired components, actions or snapshot effects', () => {
  const app = read('src/App.tsx');
  const header = read('src/components/layout/Header.tsx');
  const active = [app, read('src/components/pages/ActivityPage.tsx'), read('src/components/pages/ActivityHistoryPage.tsx'), read('src/components/pages/AthletePage.tsx'), read('src/lib/navigation.ts'), read('src/hooks/usePageNavigation.ts')].join('\n');
  assert.doesNotMatch(active, /\b(?:SleepAnalysis|RecoveryAnalysis|HealthAnalysis|SiriModal|syncAppleSiriSnapshot|showIntelligence|showSiriModal|open-siri-modal)\b/);
  assert.doesNotMatch(header, /Apple Siri|showIntelligence|onSiriClick/);
  assert.match(read('src/lib/navigation.ts'), /params\.get\('action'\) === 'pmc'/);
  for (const component of ['ActivityOverview', 'ActivityMap', 'HistorySidebar', 'SettingsModal', 'GarminSyncModal', 'PmcAnalysis']) {
    assert.match(active, new RegExp('<' + component + '\\b'));
  }
  assert.match(app, /settings\.aiSettings\.openWeatherMapApiKey/);
  assert.match(app, /showCoach && <IntelligenceDrawer/);
  assert.match(header, /Open Velo Coach/);
  assert.doesNotMatch(read('src/components/analysis/IntelligenceDrawer.tsx'), /useVoiceCoach|autoSpeak|buildCoachContext|sleepHistory|hrvHistory|invoke\(/);
  assert.doesNotMatch(read('src/services/intelligenceService.ts'), /apple-fm|Apple FM|VITE_.*API_KEY|invoke\(|console\.(error|log)/);
});

test('retired panels do not participate in dashboard expansion or summary', () => {
  assert.doesNotMatch(read('src/hooks/useDashboardState.ts'), /(?:Sleep|RecoveryStatus|Health)Expanded/);
  for (const path of ['src/components/analysis/ActivityOverview.tsx', 'src/components/analysis/SummaryCards.tsx']) {
    assert.doesNotMatch(read(path), /sleepData|hrvData|[Rr]eadiness/);
  }
  assert.match(read('src/components/analysis/SummaryCards.tsx'), /Performance \(PMC\)/);
});

test('retained settings and wellness CSV exports remain reachable', () => {
  const settings = read('src/components/modals/SettingsModal.tsx');
  assert.doesNotMatch(settings, /useVoiceCoach|activeTab === 'experimental'|useExperimentalReadiness|open-siri-modal/);
  const general = settings.slice(settings.indexOf("activeTab === 'general'"), settings.indexOf("activeTab === 'zones'"));
  for (const key of ['googleMapsApiKey', 'openWeatherMapApiKey']) {
    assert.ok(general.includes('aiSettings.' + key));
    assert.ok(general.includes('updateAiSettings({ ' + key));
  }
  const maintenance = settings.slice(settings.indexOf("activeTab === 'maintenance'"));
  for (const name of ['parseSleepCSV', 'parseHRVCSV', 'exportSleepToCSV', 'exportHRVToCSV', 'exportToCSV', 'Export Health CSV', 'PulseOX (%)', 'Respiration (BPM)']) {
    assert.ok(maintenance.includes(name), name);
  }
  for (const tab of ['general', 'zones', 'equipment', 'garmin', 'intelligence', 'maintenance']) {
    assert.ok(settings.includes("activeTab === '" + tab + "'"), tab);
  }
});

test('active Help no longer advertises retired features', () => {
  const faq = read('src/components/modals/FAQSection.tsx');
  assert.doesNotMatch(faq, /name: "(?:AI Intelligence|Apple & Siri|Velo Coach & Voice Intelligence|Wellness & Recovery)"/);
  assert.doesNotMatch(faq, /question: "What is the Experimental Velo Readiness/);
  assert.match(faq, /Settings > Intelligence/);
  assert.match(faq, /General tab in Settings, under Maps & Weather/);
  assert.doesNotMatch(read('src/components/modals/AboutModal.tsx'), /Velo Readiness|Sport CV coaching/);
});

test('application metadata no longer requests the retired Gemini capability', () => {
  const metadata = JSON.parse(read('metadata.json'));
  assert.ok(!(metadata.majorCapabilities || []).includes('MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'));
  assert.ok(metadata.requestFramePermissions.includes('geolocation'));
});
