import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('desktop pages have no master collapse controller and keep the catalogue width control', () => {
  assert.doesNotMatch(read('src/components/layout/Header.tsx'), /canTogglePanels|toggleAllPanels|Expand or collapse this page/);
  const app = read('src/App.tsx');
  assert.doesNotMatch(app,/areAllPanelsCollapsed|toggleAllPanels/);
  assert.match(app,/Expand Activity Catalogue/);
  assert.match(read('src/components/layout/HistorySidebar.tsx'),/hideToggle/);
});
test('desktop analytical section headers omit collapse controls', () => {
  for (const name of ['ActivityDetails','ActivityOverview','StrengthAnalysisSection','SwimAnalysisSection','MetricAnalysis','CyclingDynamicsCharts','CyclingDynamicsSection','ZonesAnalysis','LapBreakdown','PmcAnalysis','TrainingLoadAnalysis','PowerCurveAnalysis','VolumeTrendsAnalysis','CustomChart']) {
    assert.match(read('src/components/analysis/'+name+'.tsx'), /<SectionHeader hideToggle\b/, name);
  }
  for (const path of ['src/components/map/ActivityMap.tsx','src/components/pages/AthletePage.tsx']) {
    assert.match(read(path), /<SectionHeader hideToggle\b/, path);
  }
  assert.match(read('src/hooks/useDashboardState.ts'),/isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded\] = useState\(true\)/);
});
test('Analysis tab is renamed and Show Averages is in the ride metrics control row', () => {
  const page=read('src/components/pages/ActivityPage.tsx');
  assert.match(page,/tab === 'Analysis'/);
  assert.doesNotMatch(page,/tab === 'Metric Analysis'/);
  const metrics=read('src/components/analysis/MetricAnalysis.tsx');
  assert.match(metrics,/Ride \/ Session Metrics[\s\S]*?<\/div>\s*<button type="button" aria-pressed=\{showAverages\}[^\n]*Show Averages<\/button>\s*<\/div>/);
});
