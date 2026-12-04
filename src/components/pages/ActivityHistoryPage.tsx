import React, { useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { ProfileRefreshProgress } from '../../services/profileRecalculation';
import type { HistoricalActivity } from '../../types';
import type { usePerformanceScope } from '../../hooks/usePerformanceScope';
import { validPeriod } from '../../lib/performanceScope';
import { PowerCurveAnalysis } from '../analysis/PowerCurveAnalysis';
import { PmcAnalysis } from '../analysis/PmcAnalysis';
import { TrainingLoadAnalysis } from '../analysis/TrainingLoadAnalysis';
import { VolumeTrendsAnalysis } from '../analysis/VolumeTrendsAnalysis';

interface ActivityHistoryPageProps {
  performance: ReturnType<typeof usePerformanceScope>;
  onOpenTimezone: () => void;
  staleProfileCount: number;
  onRecalculate: () => void;
  recalculationProgress: ProfileRefreshProgress | null;
  isRecalculating: boolean;
  recalculationDisabled: boolean;
  loadAnalyticsBlocked: boolean;
  history: HistoricalActivity[];
  curve: React.ComponentProps<typeof PowerCurveAnalysis>;
  pmc: React.ComponentProps<typeof PmcAnalysis>;
  load: React.ComponentProps<typeof TrainingLoadAnalysis>;
  volume: React.ComponentProps<typeof VolumeTrendsAnalysis>;
  curveSectionRef: React.RefObject<HTMLDivElement>;
  pmcSectionRef: React.RefObject<HTMLDivElement>;
  hasPowerCurves: boolean;
  onUpload: () => void;
}

export function ActivityHistoryPage(p: ActivityHistoryPageProps) {
  const hasHistory = p.performance.population.scoped.length > 0;
  const [start, setStart] = useState(p.performance.custom?.start ?? p.performance.today);
  const [end, setEnd] = useState(p.performance.custom?.end ?? p.performance.today);
  const validCustom = validPeriod(start, end);
  const [customSelected, setCustomSelected] = useState(p.performance.preset === 'custom');
  const [focused, setFocused] = useState<string | null>(null);
  const focusButton = (id: string, label: string, expand: () => void) => <button type="button" aria-label={(focused === id ? 'Restore ' : 'Expand ') + label} aria-pressed={focused === id} onClick={() => { if (focused !== id) expand(); setFocused(previous => previous === id ? null : id); }} className="flex shrink-0 items-center gap-1 text-xs text-orange-500 border border-app-border rounded-full px-2 py-1.5 focus-visible:outline focus-visible:outline-orange-500">{focused === id ? <><Minimize2 className="w-4 h-4" /> Restore grid</> : <><Maximize2 className="w-4 h-4" /> Expand</>}</button>;
  return (
    <div className="space-y-4 sm:space-y-8">
      <section className="bg-app-card border border-app-border rounded-2xl p-4 space-y-3" aria-label="Performance period">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold mr-2">Performance period</span>
          {([['all', 'All time'], ['1year', '1Y'], ['6months', '6M'], ['3months', '3M'], ['6weeks', '6W']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={!customSelected && p.performance.preset === id} onClick={() => { setCustomSelected(false); p.performance.setPreset(id); }} className={'px-4 py-2 rounded-full border border-app-border text-xs font-bold ' + (!customSelected && p.performance.preset === id ? 'bg-orange-500 text-black' : 'text-app-muted')}>{label}</button>)}
          <button type="button" aria-pressed={customSelected} onClick={() => setCustomSelected(true)} className={'px-4 py-2 rounded-full border border-app-border text-xs font-bold ' + (customSelected ? 'bg-orange-500 text-black' : 'text-app-muted')}>Custom</button>
          {customSelected && <>
          <label className="text-xs">Start <input type="date" value={start} onChange={e => setStart(e.target.value)} className="bg-app-bg border border-app-border rounded-lg p-2" /></label>
          <label className="text-xs">End <input type="date" value={end} onChange={e => setEnd(e.target.value)} className="bg-app-bg border border-app-border rounded-lg p-2" /></label>
          <button type="button" disabled={!validCustom} onClick={() => { p.performance.setCustom({ start, end }); p.performance.setPreset('custom'); }} className="rounded-full border border-app-border px-4 py-2 text-xs font-bold disabled:opacity-50">Apply</button>
          </>}
        </div>
        {customSelected && !validCustom && <p role="alert" className="text-xs text-app-muted">Choose valid dates with the start on or before the end.</p>}
        <p role="status" className="text-sm text-app-muted">Cycling only · {p.performance.period ? p.performance.period.start + ' to ' + p.performance.period.end + ' inclusive' : 'All time'} · {p.performance.population.scoped.length} dated activities · {p.performance.population.unknownDates} cycling activities excluded: unresolved local date.</p>
      </section>
      {p.performance.population.unknownDates > 0 && <section className="rounded-xl border border-orange-500/30 p-4 text-sm space-y-2" role="status">
        <p>Some cycling activities have unresolved dates. Cached display dates are not used as physiological calculation evidence.</p>
        {p.performance.population.missingTimezone > 0 && <p>{p.performance.population.missingTimezone} activities have a source instant but no resolved local timezone. Set Local Timezone in Settings.</p>}
        {p.performance.population.missingStartEvidence > 0 && <p>{p.performance.population.missingStartEvidence} activities lack usable source-start evidence. Recalculate attempts recovery from the stored original FIT when cached evidence is insufficient. Preserve the original activities; do not delete them.</p>}
        <button type="button" onClick={p.onOpenTimezone} className="text-orange-500 font-bold">Open Local Timezone settings</button>
      </section>}
      {!hasHistory && (
        <div className="bg-app-card border border-app-border rounded-3xl p-6">
          <h3 className="font-bold">No dated cycling activities in this period</h3>
          <p className="text-sm text-app-muted mt-2">Select a different period or import an activity. Performance requires attributable cycling activity dates, not a selected activity.</p>
          <button type="button" onClick={p.onUpload} className="mt-4 px-4 py-2.5 rounded-full bg-orange-500 text-black font-bold">Upload activities</button>
        </div>
      )}
      {(p.staleProfileCount > 0 || p.recalculationProgress) && <section className="rounded-xl border border-app-border p-4 text-sm space-y-3">
        {p.staleProfileCount > 0 && <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="flex-1">{p.staleProfileCount} activities require profile or date qualification. Recalculate will attempt cached refresh, then original FIT recovery when necessary.</p>
          <button type="button" onClick={p.onRecalculate} disabled={p.isRecalculating || p.recalculationDisabled}
            className="rounded-full bg-orange-500 text-black px-4 py-2 font-bold disabled:opacity-50">Recalculate</button>
        </div>}
        {p.recalculationDisabled && p.staleProfileCount > 0 && <p className="text-app-muted">Finish activity loading or import before starting recalculation.</p>}
        {p.recalculationProgress && <div role="status" className="space-y-2">
          <p>{p.isRecalculating ? 'Recalculating' : 'Recalculation finished'}: {p.recalculationProgress.completed}/{p.recalculationProgress.total} processed; {p.recalculationProgress.refreshed} qualified; {p.recalculationProgress.blocked.length} blocked.</p>
          {p.recalculationProgress.blocked.length > 0 && <details>
            <summary className="cursor-pointer">Blocked activity reasons</summary>
            <ul className="list-disc pl-5 mt-2">{p.recalculationProgress.blocked.map(item => <li key={item.id}>{p.history.find(h => h.id === item.id)?.name ?? item.id}: {item.reason}</li>)}</ul>
          </details>}
          <p className="text-app-muted">Reopen an already selected activity to load its refreshed results. Existing IDs, names, assigned equipment and original files are retained. Blocked activities remain excluded until qualified.</p>
        </div>}
      </section>}
      <div className={focused ? "grid grid-cols-1 gap-4" : "grid grid-cols-2 auto-rows-fr gap-4"}>
        <div ref={p.curveSectionRef} className="scroll-mt-36 min-w-0 [&>div:first-child]:h-full" hidden={focused !== null && focused !== 'curve'}>
          {p.hasPowerCurves ? <PowerCurveAnalysis {...p.curve} chartHeight={focused ? 560 : 400} panelAction={focusButton('curve','Power Curve',()=>p.curve.setIsPowerCurveExpanded(true))} /> :
            <div className="bg-app-card border border-app-border rounded-3xl p-6 min-h-[460px]"><div className="flex justify-between items-center"><h3 className="font-bold">Historical Power Curve</h3>{focusButton('curve','Power Curve',()=>p.curve.setIsPowerCurveExpanded(true))}</div><p className="text-sm text-app-muted mt-2">No qualified power curves in this period.</p></div>}
        </div>
        <div ref={p.pmcSectionRef} className="scroll-mt-36 min-w-0 [&>div:first-child]:h-full" hidden={focused !== null && focused !== 'pmc'}>
          {p.performance.pmc.length > 0 && !p.performance.blocked ? <PmcAnalysis {...p.pmc} chartHeight={focused ? 560 : 400} panelAction={focusButton('pmc','PMC Analysis',()=>p.pmc.setIsPmcExpanded(true))} /> :
            <div className="bg-app-card border border-app-border rounded-3xl p-6 min-h-[460px]"><div className="flex justify-between items-center"><h3 className="font-bold">PMC Analysis</h3>{focusButton('pmc','PMC Analysis',()=>p.pmc.setIsPmcExpanded(true))}</div><p className="text-sm text-app-muted mt-2">{p.performance.blocked?'PMC withheld: resolve dates and refresh affected activities.':p.performance.pmcFailed?'PMC calculation failed.':p.performance.pmcPending?'Calculating PMC…':'No qualified PMC points are available in this period.'}</p></div>}
        </div>
        <div className="min-w-0 [&>div:first-child]:h-full" hidden={focused !== null && focused !== 'load'}>
          {hasHistory && !p.loadAnalyticsBlocked ? <TrainingLoadAnalysis {...p.load} chartHeight={focused ? 560 : 400} panelAction={focusButton('load','Daily Training Dose & Intensity',()=>p.load.setIsTrainingLoadExpanded(true))}/> :
            <div className="bg-app-card border border-app-border rounded-3xl p-6 min-h-[460px]"><div className="flex justify-between items-center"><h3 className="font-bold">Daily Training Dose &amp; Intensity</h3>{focusButton('load','Daily Training Dose & Intensity',()=>p.load.setIsTrainingLoadExpanded(true))}</div><p className="text-sm text-app-muted mt-2">{p.loadAnalyticsBlocked?'Training dose withheld: resolve dates and refresh affected activities.':'No qualified training dose in this period.'}</p></div>}
        </div>
        <div className="min-w-0 [&>div:first-child]:h-full" hidden={focused !== null && focused !== 'volume'}>
          {hasHistory ? <VolumeTrendsAnalysis {...p.volume} chartHeight={focused ? 560 : 400} panelAction={focusButton('volume','Volume Trends',()=>p.volume.setIsExpanded(true))}/> :
            <div className="bg-app-card border border-app-border rounded-3xl p-6 min-h-[460px]"><div className="flex justify-between items-center"><h3 className="font-bold">Volume Trends</h3>{focusButton('volume','Volume Trends',()=>p.volume.setIsExpanded(true))}</div><p className="text-sm text-app-muted mt-2">No dated cycling activities in this period.</p></div>}
        </div>
      </div>
      {p.curve.selectedHistoryIds.length >= 2 && p.curve.getComparisonCurves().length < p.curve.selectedHistoryIds.length && <p role="status" className="text-sm text-app-muted">Some selected activities are outside the cycling/date scope or have no qualified power curve. Selection is retained.</p>}
      <p className="text-sm text-app-muted">Period-scoped activity overview and historical training-zone aggregation are not yet implemented.</p>
    </div>
  );
}
