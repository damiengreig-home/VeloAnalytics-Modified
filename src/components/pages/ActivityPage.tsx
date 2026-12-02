import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { ActivityOverview } from '../analysis/ActivityOverview';
import { StrengthAnalysisSection } from '../analysis/StrengthAnalysisSection';
import { SwimAnalysisSection } from '../analysis/SwimAnalysisSection';
import { MetricAnalysis } from '../analysis/MetricAnalysis';
import { CyclingDynamicsCharts } from '../analysis/CyclingDynamicsCharts';
import { CyclingDynamicsSection } from '../analysis/CyclingDynamicsSection';
import { ActivityDetails } from '../analysis/ActivityDetails';
import { WPrimeAnalysis } from '../analysis/WPrimeAnalysis';
import { PowerCurveAnalysis } from '../analysis/PowerCurveAnalysis';
import { ZonesAnalysis } from '../analysis/ZonesAnalysis';
import { LapBreakdown } from '../analysis/LapBreakdown';

const ActivityMap = React.lazy(() => import('../map/ActivityMap').then(m => ({ default: m.ActivityMap })));

interface ActivityPageProps {
  overviewRef: React.RefObject<HTMLDivElement>;
  overview: React.ComponentProps<typeof ActivityOverview>;
  strength: React.ComponentProps<typeof StrengthAnalysisSection>;
  swim: React.ComponentProps<typeof SwimAnalysisSection>;
  metrics: React.ComponentProps<typeof MetricAnalysis>;
  dynamicsTimeline: React.ComponentProps<typeof CyclingDynamicsCharts>;
  dynamics: React.ComponentProps<typeof CyclingDynamicsSection>;
  map: React.ComponentProps<typeof ActivityMap>;
  details: React.ComponentProps<typeof ActivityDetails>;
  wPrime: React.ComponentProps<typeof WPrimeAnalysis>;
  curve: React.ComponentProps<typeof PowerCurveAnalysis>;
  zones: React.ComponentProps<typeof ZonesAnalysis>;
  laps: React.ComponentProps<typeof LapBreakdown>;
  showMetrics: boolean;
  showDynamics: boolean;
  showMap: boolean;
  showPower: boolean;
  showLaps: boolean;
}

// Analytical inputs and callbacks originate in the persistent application shell.
export function ActivityPage(p: ActivityPageProps) {
  const summary = p.overview.summary;
  return (
    <div ref={p.overviewRef} className="space-y-4 sm:space-y-8 scroll-mt-36">
      <ActivityOverview {...p.overview} />
      {summary.sportCategory === 'strength' && <StrengthAnalysisSection {...p.strength} />}
      {summary.sportCategory === 'swimming' && summary.swimSummary && <SwimAnalysisSection {...p.swim} />}
      {p.showMetrics && <MetricAnalysis {...p.metrics} />}
      {p.showDynamics && (
        <>
          <CyclingDynamicsCharts {...p.dynamicsTimeline} />
          <CyclingDynamicsSection {...p.dynamics} />
        </>
      )}
      {p.showMap && (
        <Suspense fallback={<div className="bg-app-card border border-app-border rounded-3xl p-4 sm:p-8 h-[450px] sm:h-[600px] flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>}>
          <ActivityMap {...p.map} />
        </Suspense>
      )}
      <ActivityDetails {...p.details} />
      {p.showPower && <WPrimeAnalysis {...p.wPrime} />}
      {p.showPower && <PowerCurveAnalysis {...p.curve} />}
      <ZonesAnalysis {...p.zones} />
      {p.showLaps && <LapBreakdown {...p.laps} />}
    </div>
  );
}
