import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performanceBuckets } from '../src/lib/performanceScope.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('dose sums and RI weights by stress, keeping missing intensity absent',()=>{
  const rows=[{date:'2026-12-01',activity:{bikeScore:40,relativeIntensity:0.5}},{date:'2026-12-01',activity:{bikeScore:60,relativeIntensity:1}},{date:'2026-12-03',activity:{bikeScore:50}}];
  const period={start:'2026-12-01',end:'2026-12-03'};
  const daily=performanceBuckets(rows,period,'daily','2026-12-04');
  assert.deepEqual(daily.map(x=>[x.label,x.bikeScore,x.relativeIntensity]),[['2026-12-01',100,0.8],['2026-12-02',0,undefined],['2026-12-03',50,undefined]]);
  assert.equal(performanceBuckets(rows,period,'weekly','2026-12-04')[0].relativeIntensity,0.8);
});
test('performance has separate dose pane and in-header focus controls',()=>{
  assert.doesNotMatch(read('src/components/analysis/PmcAnalysis.tsx'),/Daily Training Dose & Intensity|dataKey="relativeIntensity"/);
  const dose=read('src/components/analysis/TrainingLoadAnalysis.tsx');assert.match(dose,/Daily Training Dose & Intensity/);assert.match(dose,/dataKey="relativeIntensity"/);assert.match(dose,/'daily','weekly','monthly','yearly'/);
  for(const component of ['PmcAnalysis','ActivityMetricAnalytics','TrainingLoadAnalysis','VolumeTrendsAnalysis']) assert.match(read('src/components/analysis/'+component+'.tsx'),/renderRight=\{panelAction\}/);
  assert.match(read('src/components/pages/ActivityHistoryPage.tsx'),/auto-rows-fr/);
  assert.doesNotMatch(read('src/components/pages/ActivityPage.tsx'),/tab === "W' Balance"/);
});

test('Volume Trends exposes daily through yearly grain and the daily average label',()=>{
  const volume=read('src/components/analysis/VolumeTrendsAnalysis.tsx');
  assert.match(volume, /'daily', 'weekly', 'monthly', 'yearly'/);
  assert.match(volume, /range === 'daily' \? 'DAY'/);
  assert.match(read('src/hooks/useActivityHistory.ts'), /volumeTrendsRange, setVolumeTrendsRange\] = useState<'daily'/);
});

test('dose and volume period selectors use matched desktop button dimensions',()=>{
  const dose=read('src/components/analysis/TrainingLoadAnalysis.tsx'), volume=read('src/components/analysis/VolumeTrendsAnalysis.tsx');
  for(const source of [dose,volume]) assert.match(source,/flex-1 lg:flex-none px-4 lg:px-6 py-1\.5 rounded-full text-\[10px\] font-bold uppercase tracking-widest transition-all/);
});
