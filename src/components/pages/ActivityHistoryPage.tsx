import React from 'react';
import type { ProfileRefreshProgress } from '../../services/profileRecalculation';
import { HistorySidebar } from '../layout/HistorySidebar';
import { PowerCurveAnalysis } from '../analysis/PowerCurveAnalysis';
import { PmcAnalysis } from '../analysis/PmcAnalysis';
import { TrainingLoadAnalysis } from '../analysis/TrainingLoadAnalysis';
import { VolumeTrendsAnalysis } from '../analysis/VolumeTrendsAnalysis';

interface ActivityHistoryPageProps {
  staleProfileCount: number;
  onRecalculate: () => void;
  recalculationProgress: ProfileRefreshProgress | null;
  isRecalculating: boolean;
  recalculationDisabled: boolean;
  loadAnalyticsBlocked: boolean;
  catalogue: React.ComponentProps<typeof HistorySidebar>;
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
  const hasHistory = p.catalogue.history.length > 0;
  return (
    <div className="space-y-4 sm:space-y-8">
      {!hasHistory && (
        <div className="bg-app-card border border-app-border rounded-3xl p-6">
          <h3 className="font-bold">No activities recorded</h3>
          <p className="text-sm text-app-muted mt-2">Import an activity or use Quick Log to begin. Historical analytics do not require a selected activity.</p>
          <button type="button" onClick={p.onUpload} className="mt-4 px-4 py-2.5 rounded-full bg-orange-500 text-black font-bold">Upload activities</button>
        </div>
      )}
      {(p.staleProfileCount > 0 || p.recalculationProgress) && <section className="rounded-xl border border-app-border p-4 text-sm space-y-3">
        {p.staleProfileCount > 0 && <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="flex-1">{p.staleProfileCount} activities require profile qualification. Their cached results are not included in power curves.</p>
          <button type="button" onClick={p.onRecalculate} disabled={p.isRecalculating || p.recalculationDisabled}
            className="rounded-full bg-orange-500 text-black px-4 py-2 font-bold disabled:opacity-50">Recalculate</button>
        </div>}
        {p.recalculationDisabled && p.staleProfileCount > 0 && <p className="text-app-muted">Finish activity loading or import before starting recalculation.</p>}
        {p.recalculationProgress && <div role="status" className="space-y-2">
          <p>{p.isRecalculating ? 'Recalculating' : 'Recalculation finished'}: {p.recalculationProgress.completed}/{p.recalculationProgress.total} processed; {p.recalculationProgress.refreshed} qualified; {p.recalculationProgress.blocked.length} blocked.</p>
          {p.recalculationProgress.blocked.length > 0 && <details>
            <summary className="cursor-pointer">Blocked activity reasons</summary>
            <ul className="list-disc pl-5 mt-2">{p.recalculationProgress.blocked.map(item => <li key={item.id}>{p.catalogue.history.find(h => h.id === item.id)?.name ?? item.id}: {item.reason}</li>)}</ul>
          </details>}
          <p className="text-app-muted">Reopen an already selected activity to load its refreshed results. Blocked activities remain excluded until qualified.</p>
        </div>}
      </section>}
      <HistorySidebar {...p.catalogue} />
      <div ref={p.curveSectionRef} className="scroll-mt-36">
        {p.hasPowerCurves ? <PowerCurveAnalysis {...p.curve} /> : (
          <div className="bg-app-card border border-app-border rounded-3xl p-6">
            <h3 className="font-bold">Historical Power Curve</h3>
            <p className="text-sm text-app-muted mt-2">No available power curves for the recorded activities.</p>
          </div>
        )}
        {p.curve.selectedHistoryIds.length >= 2 && p.curve.getComparisonCurves().length < p.curve.selectedHistoryIds.length && (
          <p role="status" className="text-sm text-app-muted mt-2">Some selected activities have no available power curve; only available curves can be displayed.</p>
        )}
      </div>
      <div ref={p.pmcSectionRef} className="scroll-mt-36">
        {p.loadAnalyticsBlocked ? (
          <div className="bg-app-card border border-app-border rounded-3xl p-6"><h3 className="font-bold">PMC and training load withheld</h3><p className="mt-2 text-sm text-app-muted">The selected sport scope contains activities with unqualified profile-dependent results. Refresh those activities or select an unaffected scope using the volume controls below.</p></div>
        ) : hasHistory ? <PmcAnalysis {...p.pmc} /> : (
          <div className="bg-app-card border border-app-border rounded-3xl p-6">
            <h3 className="font-bold">PMC Analysis</h3>
            <p className="text-sm text-app-muted mt-2">No activity history is available for PMC.</p>
          </div>
        )}
      </div>
      {hasHistory && !p.loadAnalyticsBlocked && <TrainingLoadAnalysis {...p.load} />}
      {hasHistory && <VolumeTrendsAnalysis {...p.volume} />}
      <p className="text-sm text-app-muted">Period-scoped activity overview and historical training-zone aggregation are not yet implemented.</p>
    </div>
  );
}
