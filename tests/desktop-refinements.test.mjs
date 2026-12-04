import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performancePopulation } from '../src/lib/performanceScope.ts';
const read = path => readFileSync(new URL('../' + path, import.meta.url),'utf8');
test('catalogue uses one expanded-pane collapser and custom dates are conditional',()=>{
  assert.match(read('src/components/layout/HistorySidebar.tsx'), /hideToggle/);
  assert.match(read('src/components/pages/ActivityHistoryPage.tsx'), /customSelected && <>/);
  assert.match(read('src/components/pages/ActivityHistoryPage.tsx'), /type="date"/);
});
test('metric overlay has a single chart and opposing CP labels',()=>{
  const overlay = read('src/components/analysis/MetricOverlay.tsx');
  assert.equal((overlay.match(/<ComposedChart\b/g)||[]).length,1);
  assert.match(overlay,/insideTopLeft/); assert.match(overlay,/insideTopRight/);
  assert.doesNotMatch(read('src/components/analysis/MetricAnalysis.tsx'), /<MetricLane\b/);
});
test('distinguish missing timezone from absent source date evidence',()=>{
  const rows = [{sportCategory:'cycling',profileStartEvidence:{basis:'fit_session',instant:'2026-12-01T16:30:00Z'}},{sportCategory:'cycling',profileStartEvidence:{basis:'unknown'}}];
  const p=performancePopulation(rows,null,null);
  assert.equal(p.missingTimezone,1); assert.equal(p.missingStartEvidence,1);
  assert.equal(performancePopulation(rows,'Australia/Perth',null).dated[0].date,'2026-12-02');
});
