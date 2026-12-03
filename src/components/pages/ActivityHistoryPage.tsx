import React from 'react';
import { HistorySidebar } from '../layout/HistorySidebar';
import { PowerCurveAnalysis } from '../analysis/PowerCurveAnalysis';
import { PmcAnalysis } from '../analysis/PmcAnalysis';
import { TrainingLoadAnalysis } from '../analysis/TrainingLoadAnalysis';
import { VolumeTrendsAnalysis } from '../analysis/VolumeTrendsAnalysis';

interface ActivityHistoryPageProps {
  staleProfileCount: number;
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
      {p.staleProfileCount > 0 && <p role="status" className="rounded-xl border border-app-border p-4 text-sm">{p.staleProfileCount} activities require profile qualification. Their cached results are not included in power curves; reopen an affected activity to attempt recalculation.</p>}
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
