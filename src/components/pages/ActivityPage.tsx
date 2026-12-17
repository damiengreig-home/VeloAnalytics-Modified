import React, { Suspense, useState } from 'react';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ActivityOverview } from '../analysis/ActivityOverview';
import { StrengthAnalysisSection } from '../analysis/StrengthAnalysisSection';
import { SwimAnalysisSection } from '../analysis/SwimAnalysisSection';
import { MetricAnalysis } from '../analysis/MetricAnalysis';
import { CustomChart } from '../analysis/CustomChart';
import { CyclingDynamicsCharts } from '../analysis/CyclingDynamicsCharts';
import { CyclingDynamicsSection } from '../analysis/CyclingDynamicsSection';
import { ActivityDetails } from '../analysis/ActivityDetails';
import { WPrimeAnalysis } from '../analysis/WPrimeAnalysis';
import { PowerCurveAnalysis } from '../analysis/PowerCurveAnalysis';
import { ActivityMetricAnalytics } from '../analysis/ActivityMetricAnalytics';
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
  historical: React.ComponentProps<typeof ActivityMetricAnalytics>['historical'];
  today: string;
  showMetrics: boolean;
  showDynamics: boolean;
  showMap: boolean;
  showPower: boolean;
  showLaps: boolean;
  onDelete?: () => void;
}

// Analytical inputs and callbacks originate in the persistent application shell.
const activityTabs = ['Overview', 'Details', 'Analysis', 'Cycling Dynamics', 'Custom'] as const;
type ActivityTab = typeof activityTabs[number];

export function ActivityPage(p: ActivityPageProps) {
  const summary = p.overview.summary;
  const [tab, setTab] = useState<ActivityTab>('Overview');
  const edit = () => {
    p.details.setEditedName(summary.name || '');
    p.details.setIsEditingName(true);
    p.details.setIsDetailsExpanded(true);
    setTab('Details');
  };
  return (
    <div ref={p.overviewRef} className="space-y-4 scroll-mt-36">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-bold tracking-tight min-w-0 truncate">{summary.name || 'Recorded activity'}</h3>
        <div className="flex items-center gap-2">
          {p.details.currentActivityId && <button type="button" aria-label="Edit activity name" title="Edit activity name" onClick={edit} className="p-2 border border-app-border rounded-lg text-orange-500"><Pencil className="w-4 h-4" /></button>}
          {p.onDelete && <button type="button" aria-label="Delete selected activity" title="Delete selected activity" onClick={p.onDelete} className="p-2 border border-app-border rounded-lg text-red-500"><Trash2 className="w-4 h-4" /></button>}
        </div>
      </div>
      <nav aria-label="Activity analysis" className="flex gap-1 bg-app-bg/50 p-1 rounded-full border border-app-border">
        {activityTabs.map(item => <button key={item} type="button" aria-pressed={item === tab} onClick={() => setTab(item)}
          className={cn("flex-1 rounded-full px-3 py-2 text-xs font-bold whitespace-nowrap focus-visible:outline focus-visible:outline-orange-500", item === tab ? "bg-orange-500 text-black" : "text-app-muted hover:text-app-text")}>{item}</button>)}
      </nav>
      {tab === 'Overview' && <section className="space-y-4">
        <ActivityOverview {...p.overview} />
        {p.showMap ? <Suspense fallback={<div className="bg-app-card border border-app-border rounded-3xl p-8 h-[450px] flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>}>
          <ActivityMap {...p.map} />
        </Suspense> : <p className="text-sm text-app-muted">Route map unavailable: no GPS points recorded.</p>}
      </section>}
      {tab === 'Details' && <section className="space-y-4">
        <ActivityDetails {...p.details} />
        {summary.sportCategory === 'strength' && <StrengthAnalysisSection {...p.strength} />}
        {summary.sportCategory === 'swimming' && summary.swimSummary && <SwimAnalysisSection {...p.swim} />}
        {p.showLaps && <LapBreakdown {...p.laps} />}
      </section>}
      {tab === 'Analysis' && <section className="space-y-4">
        {p.showMetrics ? <MetricAnalysis {...p.metrics} /> : <p className="text-sm text-app-muted">Metric timeline unavailable.</p>}
        {(summary.sportCategory ?? 'cycling') === 'cycling' ? <ActivityMetricAnalytics summary={summary} historical={p.historical} today={p.today} points={p.metrics.rawData} powerZoneDefinitions={p.metrics.powerZoneDefinitions} hrZoneDefinitions={p.metrics.hrZoneDefinitions} /> : p.showPower && <PowerCurveAnalysis {...p.curve} />}
        <ZonesAnalysis {...p.zones} />
      </section>}
      <CustomChart visible={tab === 'Custom'} data={p.metrics.rawData} metricsConfig={p.metrics.metricsConfig} sportCategory={p.metrics.sportCategory} />
      {tab === 'Cycling Dynamics' && <section className="space-y-4">
        {p.showDynamics ? <><CyclingDynamicsCharts {...p.dynamicsTimeline} /><CyclingDynamicsSection {...p.dynamics} /></> : <p className="text-sm text-app-muted">Cycling dynamics unavailable for this activity.</p>}
      </section>}
    </div>
  );
}
