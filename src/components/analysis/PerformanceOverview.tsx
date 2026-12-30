import { useState } from 'react';
import { ListChecks } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { overviewMetrics, type OverviewMetric, type PerformancePeriod, type PerformanceOverviewData } from '../../lib/performanceScope';
import { SectionHeader } from '../ui/SectionHeader';

type Overview = PerformanceOverviewData;
const labels = { duration: 'Time', distance: 'Distance', elevation: 'Elevation gain', work: 'Work', bikeScore: 'Training dose' };

export function formatOverviewValue(metric: OverviewMetric, value?: number) {
  if (value === undefined) return '—';
  if (metric === 'duration') return (value / 3600).toFixed(1) + ' h';
  if (metric === 'distance') return (value / 1000).toFixed(1) + ' km';
  if (metric === 'elevation') return Math.round(value) + ' m';
  if (metric === 'work') return Math.round(value) + ' kJ';
  return value.toFixed(1);
}

export function bucketAverage(overview: Overview, metric: OverviewMetric, buckets: number) {
  const total = overview.totals[metric];
  if (total === undefined || !buckets || overview.counts[metric] !== overview.rows.length) return undefined;
  return total / buckets;
}

export function coverage(overview: Overview, metric: OverviewMetric) {
  const count = overview.counts[metric];
  const total = overview.rows.length;
  const estimates = metric === 'work' ? overview.estimatedWork : metric === 'bikeScore' ? overview.estimatedLoad : 0;
  const status = !count ? 'Unavailable' : count < total ? 'Partial' : 'Complete';
  return status + ' · ' + count + '/' + total + (estimates ? ' · ' + estimates + ' estimated' : '');
}

export function PerformanceOverview({ overview, period, loadBlocked, disabled, onOpenActivity }: {
  overview: Overview;
  period: PerformancePeriod;
  loadBlocked: boolean;
  disabled: boolean;
  onOpenActivity: (id: string) => Promise<boolean>;
}) {
  const [expanded, setExpanded] = useState(true);
  const { rows, totals } = overview;
  return <section className="rounded-3xl border border-app-border bg-app-card p-6" aria-label="Period overview">
    <SectionHeader icon={ListChecks} title="Period overview" isExpanded={expanded}
      onToggle={() => setExpanded(!expanded)} description={rows.length + ' cycling activities'} />
    <dl className="grid grid-cols-3 xl:grid-cols-6 gap-4 tabular-nums">
      <div><dt className="text-xs text-app-muted">Activities</dt><dd className="text-xl font-bold">{rows.length}</dd></div>
      {overviewMetrics.map(metric => <div key={metric}>
        <dt className="text-xs text-app-muted">{labels[metric]}</dt>
        <dd className="text-xl font-bold">{formatOverviewValue(metric, totals[metric])}</dd>
        <dd className="text-xs text-app-muted">{metric === 'bikeScore' && loadBlocked ? 'Withheld' : coverage(overview, metric)}</dd>
      </div>)}
    </dl>
    <AnimatePresence initial={false}>
      {expanded && rows.length > 0 && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <p className="my-4 text-xs text-app-muted">
          Totals include available values only. A dash indicates unavailable data, including zeros without supporting evidence.
          Estimates (~) include fallback work and session RPE dose.
        </p>
        <div key={period ? period.start + period.end : 'all'} className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label="Cycling activities">
          <table className="w-full text-sm tabular-nums text-right">
            <thead className="sticky top-0 bg-app-card text-xs text-app-muted">
              <tr><th scope="col" className="text-left py-2">Date</th><th scope="col" className="text-left">Activity</th>
                {overviewMetrics.map(metric => <th scope="col" key={metric}>{labels[metric]}</th>)}
                <th scope="col" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>{rows.map(row => <tr key={row.id} className="border-t border-app-border">
              <td className="text-left whitespace-nowrap">{row.date}</td>
              <th scope="row" className="text-left font-medium max-w-56 break-words py-3 px-2">
                {row.name} {row.stale && <span className="text-xs text-app-muted">Stale</span>}
              </th>
              {overviewMetrics.map(metric => <td key={metric} className="whitespace-nowrap pl-2">
                {((metric === 'work' && row.estimatedWork) || (metric === 'bikeScore' && row.estimatedLoad)) && '~'}
                {formatOverviewValue(metric, row.values[metric])}
              </td>)}
              <td><button type="button" disabled={disabled} aria-label={'Open ' + row.name + ' ' + row.date + ' ' + row.id}
                className="px-3 py-1 font-bold text-orange-500 focus-visible:outline disabled:opacity-50"
                onClick={() => void onOpenActivity(row.id)}>Open</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      </motion.div>}
    </AnimatePresence>
  </section>;
}
