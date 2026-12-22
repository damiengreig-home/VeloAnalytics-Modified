import { referenceCPProvenance } from '../../lib/referenceCriticalPowerPolicy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Zap, Image, Table, Mountain } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SectionHeader } from '../ui/SectionHeader';
import { METRIC_COLORS } from '../../constants/metricColors';
import { cn, formatNumericalDuration } from '../../lib/utils';
import { exportComponentAsImage } from '../../lib/chartExport';
import { saveAs } from '../../lib/fileSystem';
import { useDenseDuration } from '../../hooks/useDenseDuration';
import { DENSE_INTERVAL_LIMIT } from '../../lib/coveredDuration';
import { getZonesFromDefinitions } from '../../services/metrics';
import { activityTelemetry, qualifiedTimeline, bestDurationCurve, CURVE_METRICS, CURVE_DURATIONS, SPLIT_DURATIONS, type CurveMetric, type CurvePoint, type Timeline } from '../../lib/activityAnalytics';
import type { ActivitySummary, CyclingDataPoint, ZoneDefinition } from '../../types';
import { bestHistoricalCurves, recentPeriod, scopedCurves, type MetricCurves } from '../../lib/historicalMetricCurves';
import type { HistoricalView } from '../../hooks/usePersistentHistoricalMetrics.ts';
import { analyticalFingerprint } from '../../lib/historicalCurveRecords.ts';
import type { PerformancePeriod } from '../../lib/performanceScope';

type Props = { summary: ActivitySummary; points: CyclingDataPoint[]; powerZoneDefinitions: ZoneDefinition[]; hrZoneDefinitions: ZoneDefinition[]; historical: HistoricalView; today: string };
const METRICS: Record<CurveMetric, { label: string; unit: string; decimals: number; colour: string }> = {
  power: { label: 'Power', unit: 'W', decimals: 0, colour: METRIC_COLORS.power.hex },
  speed: { label: 'Speed', unit: 'KM/H', decimals: 1, colour: METRIC_COLORS.speed.hex },
  heartRate: { label: 'Heart Rate', unit: 'BPM', decimals: 0, colour: METRIC_COLORS.heartRate.hex },
  cadence: { label: 'Cadence', unit: 'RPM', decimals: 0, colour: METRIC_COLORS.cadence.hex },
};
const durationLabel = (seconds: number) => seconds % 3600 === 0 ? seconds / 3600 + 'h' : seconds % 60 === 0 ? seconds / 60 + 'm' : seconds + 's';
const number = (value: number | null | undefined, decimals = 0) => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) : '—';

const EMPTY_TIMELINE: Timeline = { span: null, intervals: [], lastTime: null };

type MetricCurveProps = {
  summary?: ActivitySummary; curves?: MetricCurves; historical: HistoricalView; today: string;
  timeline?: Timeline; powerAvailable?: boolean;
  period?: PerformancePeriod; currentReference?: { cp: number; maxHR: number; date: string };
  currentReferenceCPStatus?: string;
  powerZoneDefinitions: ZoneDefinition[]; hrZoneDefinitions: ZoneDefinition[];
  selectedHistoryIds?: string[]; onClearComparisons?: () => void; panelAction?: React.ReactNode; chartHeight?: number;
};

export function MetricCurve({ summary, curves, historical, today, timeline, powerAvailable = false, period = null, currentReference, currentReferenceCPStatus, powerZoneDefinitions, hrZoneDefinitions, selectedHistoryIds = [], onClearComparisons, panelAction, chartHeight = 400 }: MetricCurveProps) {
  const [metric, setMetric] = useState<CurveMetric>('power');
  const [showZones, setShowZones] = useState(false);
  const [durationChoice, setDurationChoice] = useState(1);
  const dense = useDenseDuration(timeline ?? EMPTY_TIMELINE, powerAvailable, timeline ? metric : undefined);
  const denseLength = dense.result?.means.length ?? 0;
  const exactDuration = Math.min(denseLength, Math.max(1, durationChoice));
  const ref = useRef<HTMLDivElement>(null);
  const config = METRICS[metric];
  const hasZones = metric === 'power' || metric === 'heartRate';
  const reference = summary
    ? (metric === 'power' ? summary.profileSnapshot?.inputs.cp.value : summary.profileSnapshot?.inputs.maxHR.value)
    : (metric === 'power' ? currentReference?.cp : currentReference?.maxHR);
  const date = summary ? summary.profileSnapshot?.date.date : currentReference?.date;
  const definitions = metric === 'power' ? powerZoneDefinitions : hrZoneDefinitions;
  const referenceLabel = (summary ? 'Activity ' : 'Current ') + (metric === 'power' ? 'Reference CP' : 'Maximum HR');
  const cpStatus = metric === 'power' ? (summary
    ? summary.profileSnapshot?.schemaVersion === 2 ? referenceCPProvenance(summary.profileSnapshot.inputs.cp.provenance) : undefined
    : currentReferenceCPStatus) : undefined;
  const validThreshold = hasZones && typeof reference === 'number' && Number.isFinite(reference) && reference > 0 && !!date;
  const validReference = validThreshold && definitions.length > 0;
  const historicalSeries = useMemo(() => {
    if (historical.pending) return [];
    const persisted = historical.persistent?.result;
    if (summary && !date) return [];
    const all = persisted?.allTimeBest ?? bestHistoricalCurves(summary ? historical.rows.filter(row => !!date && row.date <= date) : historical.rows);
    if (summary) return [
      { key: 'allTime', name: 'All Time Best', curves: all, colour: 'var(--app-text)', dash: '3 3' },
      { key: 'recent', name: '90 Day Best', curves: persisted?.comparison ?? bestHistoricalCurves(scopedCurves(historical.rows, recentPeriod(date!))), colour: '#94a3b8', dash: '5 5' },
    ];
    const scoped = scopedCurves(historical.rows, period);
    const primary = period ? [
      { key: 'allTime', name: 'All Time Best', curves: all, colour: 'var(--app-text)', dash: '3 3' },
      { key: 'period', name: 'Period Best', curves: persisted?.comparison ?? bestHistoricalCurves(scoped), colour: config.colour, dash: '' },
    ] : [{ key: 'best', name: 'Best', curves: all, colour: config.colour, dash: '' }];
    return [...primary, ...scoped.filter(row => selectedHistoryIds.includes(row.id)).map((row, i) => ({
      key: 'comparison' + i, name: row.name, curves: row.curves, colour: ['#3b82f6','#10b981','#a855f7','#f43f5e'][i % 4], dash: '2 2'
    }))];
  }, [historical, summary, period, date, config.colour, selectedHistoryIds]);
  const series = [...historicalSeries, ...(curves ? [{ key: 'current', name: 'Current Activity', curves, colour: config.colour, dash: '' }] : [])];
  const visibleSeries = series.filter(item => item.curves[metric].some(point => point.value !== null));
  const seriesOrder = (item: { dataKey?: unknown }) => {
    const index = visibleSeries.findIndex(series => series.key === item.dataKey);
    return index < 0 ? visibleSeries.length : index;
  };
  const data = useMemo(() => {
    const sparse = new Map(historicalSeries.map(item => [item.key, new Map(item.curves[metric].map(point => [point.duration, point.value]))]));
    const current = new Map(curves?.[metric].map(point => [point.duration, point.value]));
    const domains = denseLength ? Array.from(new Set([...Array.from({ length: denseLength }, (_, i) => i + 1), ...CURVE_DURATIONS])).sort((a, b) => a - b) : CURVE_DURATIONS;
    return domains.map(duration => {
      const row: Record<string, number | null> = { duration };
      for (const [key, values] of sparse) row[key] = values.get(duration) ?? null;
      row.current = denseLength ? dense.result!.means[duration - 1] ?? null : current.get(duration) ?? null;
      return row;
    });
  }, [historicalSeries, curves, metric, denseLength, dense.result]);
  const available = visibleSeries.length > 0;
  const cpLine = metric === 'power' && validThreshold;
  const denseMax = useMemo(() => dense.result?.means.reduce((max, value) => Math.max(max, value), 0) ?? 0, [dense.result]);
  const upper = Math.max(1, Math.ceil(Math.max(cpLine ? reference! : 0, denseMax, ...visibleSeries.flatMap(item => item.curves[metric].map(point => point.value ?? 0))) * 1.05));
  const zones = showZones && validReference && available ? getZonesFromDefinitions(definitions, reference!) : [];
  return <div ref={ref} className="bg-app-card border border-app-border rounded-3xl p-4 md:p-8">
    <SectionHeader hideToggle icon={Zap} title="Metric Curve" description="Best sustained average for each covered duration"
      isExpanded={true} onToggle={() => {}} renderRight={panelAction}
      exportActions={[{ label: 'Full Panel (PNG)', icon: Image, onClick: async () => {
        if (ref.current) await exportComponentAsImage(ref.current, 'Velo_MetricCurve_' + metric + '_' + Date.now() + '.png');
      } }, ...(dense.result && denseLength ? [{ label: 'Current Activity (CSV)', onClick: async () => {
        const rows = ['duration_s,mean,unit,start_offset_ms,end_offset_ms'];
        for (let i = 0; i < denseLength; i++) {
          const start = dense.result!.startsMs[i];
          rows.push([i + 1, dense.result!.means[i], config.unit, start, start + (i + 1) * 1000].join(','));
        }
        await saveAs(new Blob([rows.join('\n') + '\n'], { type: 'text/csv' }), 'Velo_MetricCurve_' + metric + '.csv', { accept: { 'text/csv': ['.csv'] } });
      } }] : [])]}
      infoContent={{ title: 'Metric Curve', description: 'Best time-weighted mean over continuous covered processed record intervals; a previous reading is held only to the next record, up to five seconds. No extrapolation after the final record or bridging missing values. Historical reference curves use the same method; no windows cross activity boundaries. Not a FIT timer-event calculation.' }} />
    <div className="space-y-4">
      <div className="flex items-center gap-2 export-ignore">
        <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted shrink-0">Ride Metrics</span>
        <div className="flex min-w-0 items-center gap-1 bg-app-bg/50 p-1 rounded-full border border-app-border overflow-x-auto">
          {CURVE_METRICS.map(key => <button key={key} type="button" aria-pressed={key === metric} onClick={() => setMetric(key)}
            className={cn('px-3 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all', metric === key ? 'bg-orange-500 text-black' : 'text-app-muted hover:text-app-text')}>
            {METRICS[key].label}
          </button>)}
        </div>
        {hasZones && <button type="button" aria-pressed={showZones && validReference} disabled={!validReference} onClick={() => setShowZones(value => !value)}
          className={cn('shrink-0 px-4 py-2 rounded-full border border-app-border text-xs font-bold disabled:opacity-50', showZones && validReference ? 'bg-orange-500 text-black' : 'text-app-muted')}>Zones</button>}
      </div>
      <p className="text-xs text-app-muted">Historical curves and comparisons use 13 fixed durations.</p>
      {timeline && <p role="status" className="text-xs text-app-muted">
        {dense.unsupported ? 'One-second curve unavailable above ' + DENSE_INTERVAL_LIMIT.toLocaleString() + ' covered timeline intervals. Showing available fixed durations.'
          : dense.failed ? <>One-second calculation failed or exceeded its time limit. Showing available fixed durations. <button type="button" className="text-orange-500" onClick={dense.retry}>Retry one-second curve</button></>
          : !dense.result ? 'Calculating the one-second activity curve. Showing available fixed durations.'
          : denseLength ? 'Current activity: exact one-second durations from 1 to ' + denseLength + ' seconds.'
          : 'Current activity has no fully covered one-second window for this metric.'}
      </p>}
      {!!denseLength && <div className="flex flex-wrap items-center gap-2 text-xs export-ignore">
        <label>Exact duration (seconds) <input className="bg-app-bg border border-app-border rounded-md px-2 py-1"
          type="number" min={1} max={denseLength} step={1} value={exactDuration}
          onChange={event => setDurationChoice(Math.trunc(event.currentTarget.valueAsNumber) || 1)} /></label>
        <output aria-live="polite">{dense.result!.means[exactDuration - 1]} {config.unit}</output>
      </div>}
      {hasZones && !validReference && <p className="text-xs text-app-muted">Zones unavailable: no dated positive {metric === 'power' ? 'reference CP' : 'maximum heart rate'} and applicable zone configuration.</p>}
      {!summary && selectedHistoryIds.length > 0 && <div className="flex flex-wrap items-center gap-2 text-xs text-app-muted export-ignore">
        <span>{selectedHistoryIds.length} selected · {historical.pending ? 'calculating' : scopedCurves(historical.rows, period).filter(row => selectedHistoryIds.includes(row.id) && row.curves[metric].some(point => point.value !== null)).length + ' available for this metric and period'}</span>
        <button type="button" onClick={onClearComparisons} className="text-orange-500 font-bold">Clear Comparison</button>
      </div>}
      {cpLine && <p className="text-xs text-app-muted">{referenceLabel}: {number(reference)} W · {date}{cpStatus ? ' · ' + cpStatus : ''}{summary ? '' : ' · Current comparison benchmark'}</p>}
      {historical.persistent ? <div className="space-y-1 text-xs text-app-muted">
        <p role="status">{historical.persistent.status === 'ready' && historical.persistent.result
          ? 'Historical coverage: ' + historical.persistent.result.coverage.ready + '/' + historical.persistent.result.coverage.total + ' cycling activities qualified; ' + historical.excluded + ' missing, manual or unusable, ' + historical.stale + ' stale, ' + historical.unknownDates + ' unresolved dates. Individual metrics and durations may have lower coverage.'
          : historical.persistent.status === 'failed' ? 'Historical calculation failed. Results withheld; retry to resume.'
          : historical.persistent.status === 'paused' ? 'Historical calculation paused. Results withheld.'
          : historical.persistent.status === 'blocked' ? 'Catalogue or profile changed outside this tab. Reload to reconcile; historical results withheld.'
          : historical.persistent.status === 'unresolved' ? 'Historical comparison unavailable without a qualified activity date.'
          : 'Calculating historical curves: ' + historical.completed + '/' + historical.total + ' activities.'}
          {summary && date ? ' Historical bests as of ' + date + '; 90 Day Best ends on that date.' : ''}</p>
        {historical.persistent.status === 'pending' && <button type="button" className="text-orange-500 font-bold export-ignore" onClick={historical.persistent.pause}>Pause historical calculation</button>}
        {historical.persistent.status === 'paused' && <button type="button" className="text-orange-500 font-bold export-ignore" onClick={historical.persistent.resume}>Resume historical calculation</button>}
        {historical.persistent.status === 'failed' && <button type="button" className="text-orange-500 font-bold export-ignore" onClick={historical.persistent.retry}>Retry historical calculation</button>}
      </div> : historical.pending ? <p role="status" className="text-xs text-app-muted">Calculating historical curves: {historical.completed}/{historical.total} activities.</p> :
        <p role="status" className="text-xs text-app-muted">Historical coverage: {historical.rows.length}/{historical.total + historical.stale + historical.unknownDates} cycling activities have at least one qualified curve; {historical.excluded} missing or unusable, {historical.stale} stale, {historical.unknownDates} unresolved dates. {!summary && period ? ' Period: ' + scopedCurves(historical.rows, period).length + ' with at least one qualified curve.' : ''} Individual metrics and durations may have lower coverage.{summary && date ? ' 90 Day Best uses the 90 calendar days ending on the activity date (' + date + ').' : ''}</p>}
      {showZones && validReference && <div className="space-y-2 text-xs text-app-muted">
        <p>{referenceLabel}: {number(reference)} {config.unit} · Reference date {date}{cpStatus ? ' · ' + cpStatus : ''}. Intensity bands, not time in zone.</p>
        <div className="flex flex-wrap gap-2">{zones.map(zone => <span key={zone.name} style={{ borderLeft: '4px solid ' + zone.color }} className="pl-2">{zone.name}: {number(zone.min, 1)}–{Number.isFinite(zone.max) ? number(zone.max, 1) + ' ' + config.unit : 'unbounded'}</span>)}</div>
      </div>}
      {!available ? <p role="status" className="text-sm text-app-muted">No fully covered duration for {config.label}.</p> : <div className="min-w-0 w-full" style={{height:chartHeight}}>
        <ResponsiveContainer width="100%" height="100%" minWidth={200}>
          <LineChart data={data} margin={{ top: 12, right: 20, bottom: 12, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
            <XAxis dataKey="duration" type="number" scale="log" domain={[1, 3600]} ticks={[1, 2, 5, 10, 30, 60, 300, 600, 1200, 3600]}
              tickFormatter={durationLabel} stroke="var(--app-muted)" fontSize={10} axisLine={false} tickLine={false} />
            <YAxis domain={[0, upper]} unit={' ' + config.unit} stroke="var(--app-muted)" fontSize={10} axisLine={false} tickLine={false} />
            {zones.filter(zone => zone.min < upper && zone.max > 0).map(zone => <ReferenceArea key={zone.name}
              y1={Math.max(0, zone.min)} y2={Math.min(upper, zone.max)} fill={zone.color} fillOpacity={0.12} stroke="none" ifOverflow="hidden" />)}
            <Tooltip isAnimationActive={false} useTranslate3d={false} itemSorter={seriesOrder}
              contentStyle={{ backgroundColor: 'var(--app-bg)', border: '1px solid var(--app-border)', borderRadius: '12px', fontSize: '12px', fontWeight: 400, color: 'var(--app-text)', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
              labelStyle={{ fontWeight: 400 }} itemStyle={{ fontWeight: 400 }} wrapperStyle={{ fontWeight: 400 }}
              labelFormatter={label => durationLabel(Number(label))} formatter={(value: any, name: any) => [((denseLength && name === 'Current Activity') ? String(value) : number(Number(value), config.decimals)) + ' ' + config.unit, name]} />
            <Legend verticalAlign="top" itemSorter={seriesOrder} labelStyle={{ fontWeight: 400 }} wrapperStyle={{ fontSize: '10px', fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.1em' }} />
            {cpLine && <ReferenceLine y={reference!} stroke="#ea580c" strokeDasharray="6 3" label={{ value: 'CP ' + number(reference) + ' W', position: 'insideTopRight', fill: '#ea580c', fontSize: 10 }} />}
            {visibleSeries.map(item => <Line key={item.key} type={item.key === 'current' && denseLength ? 'monotoneX' : 'linear'} dataKey={item.key} name={item.name} stroke={item.colour}
              strokeDasharray={item.dash} strokeWidth={item.dash ? 1.5 : 3}
              strokeOpacity={denseLength && item.key !== 'current' ? 0 : 1}
              dot={denseLength ? item.key !== 'current' && { r: 3, fill: item.colour, stroke: 'none' } : !item.dash && { r: 3 }} connectNulls={false} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>}
      <p className="text-xs text-app-muted">Computed at displayed durations using processed record timestamps; gaps over five seconds and missing readings break windows. Per-record original-source provenance and FIT timer events are not verified. Historical bests maximise independently across qualifying rides; no legacy sample-count curves are used.</p>
    </div>
  </div>;
}

function AnalyticsTable({ title, columns, rows, note, icon }: { title: string; columns: string[]; rows: { label: string; values: string[] }[]; note: string; icon: React.ElementType }) {
  return <section className="bg-app-card border border-app-border rounded-3xl p-4 md:p-8">
    <SectionHeader hideToggle icon={icon} title={title} isExpanded={true} onToggle={() => {}} />
    <div className="rounded-xl border border-app-border overflow-x-auto">
      <table aria-label={title} className="w-full table-fixed text-xs min-w-[420px]">
        <thead className="bg-app-bg text-app-muted"><tr><th scope="col" className="px-3 py-3 text-left">Metric</th>{columns.map(label => <th key={label} scope="col" className="px-3 py-3 text-right">{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.label} className="border-t border-app-border/50">
          <th scope="row" className="px-3 py-3 font-medium text-left">{row.label}</th>
          {row.values.map((value, i) => <td key={columns[i]} className="px-3 py-3 text-right tabular-nums">{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <p className="mt-3 text-xs text-app-muted">{note}</p>
  </section>;
}

export function ActivityMetricAnalytics({ summary, points, powerZoneDefinitions, hrZoneDefinitions, historical, today }: Props) {
  const manual = summary.source === 'manual';
  const timeline = useMemo(() => qualifiedTimeline(manual ? [] : points), [manual, points]);
  const telemetry = useMemo(() => activityTelemetry(summary, points, timeline), [summary, points, timeline]);
  const record = historical.persistent?.result?.selected[0];
  // The selected view can retain an older source snapshot after a cross-tab replacement.
  // Verify only this selected payload before reusing its persisted curve, never historical telemetry.
  const [checked, setChecked] = useState<{ summary: ActivitySummary; points: CyclingDataPoint[]; fingerprint: string } | null>(null);
  useEffect(() => {
    if (!record) return;
    let disposed = false;
    void analyticalFingerprint(summary, points).then(fingerprint => {
      if (!disposed) setChecked({ summary, points, fingerprint });
    }).catch(() => { /* keep the independent selected-activity calculation */ });
    return () => { disposed = true; };
  }, [summary, points, record?.analyticalIdentity]);
  const persisted = record && checked?.summary === summary && checked.points === points &&
    checked.fingerprint === record.analyticalIdentity ? record.curves : undefined;
  const curves = useMemo(() => persisted ?? Object.fromEntries(CURVE_METRICS.map(metric => [metric, bestDurationCurve(telemetry.timeline, metric, telemetry.powerAvailable)])) as Record<CurveMetric, CurvePoint[]>, [persisted, telemetry]);
  const groups = telemetry.byGradient;
  const classified = telemetry.classified > 0;
  const duration = (value: number) => classified ? formatNumericalDuration(Math.round(value)) : '—';
  const pct = (value: number) => classified && telemetry.elapsed !== null && telemetry.elapsed > 0 ? number(value / telemetry.elapsed * 100, 1) + '%' : '—';
  const splitRows = CURVE_METRICS.map(metric => ({ label: METRICS[metric].label + ' (' + METRICS[metric].unit + ')',
    values: SPLIT_DURATIONS.map(seconds => number(curves[metric].find(point => point.duration === seconds)?.value, METRICS[metric].decimals)) }));
  const gradientRows = [
    { label: 'Duration', values: groups.map(g => duration(g.duration)) },
    { label: '% of Elapsed Duration', values: groups.map(g => pct(g.duration)) },
    { label: 'Distance (KM)', values: groups.map(g => classified ? number(g.distance / 1000, 2) : '—') },
    ...(['power', 'heartRate', 'speed', 'cadence'] as const).map(metric => ({ label: 'Avg ' + METRICS[metric].label + ' (' + METRICS[metric].unit + ')',
      values: groups.map(g => number(g.averages[metric], METRICS[metric].decimals)) })),
    { label: 'Grade (%)', values: groups.map(g => g.grade === null ? '—' : number(g.grade, 1)) },
  ];
  const unknown = telemetry.elapsed !== null ? Math.max(0, telemetry.elapsed - telemetry.classified) : null;
  const gradientNote = (unknown === null ? 'Unclassified duration unavailable.' : 'Unclassified duration: ' + formatNumericalDuration(Math.round(unknown)) + ' (' + (telemetry.elapsed! > 0 ? number(unknown / telemetry.elapsed! * 100, 1) + '%' : '—') + ').')
    + ' Grade is derived from at least 20 m of contiguous increasing distance and finite elevation; flat strictly between -1% and +1%. Stationary and unsupported intervals remain unclassified. Grade displays the average for Flat, maximum for Ascent and minimum for Descent. Averages use available metric intervals; coverage may differ by metric.';
  return <>
    <MetricCurve {...{ summary, curves, powerZoneDefinitions, hrZoneDefinitions, historical, today }} timeline={telemetry.timeline} powerAvailable={telemetry.powerAvailable} />
    <AnalyticsTable title="Best Splits" icon={Table} columns={['5s','60s','5m','20m','60m']} rows={splitRows}
      note="Highest fully covered time-weighted average, calculated independently for each metric and duration using the Metric Curve engine. A dash means unavailable." />
    <AnalyticsTable title="By Gradient" icon={Mountain} columns={['Flat','Ascent','Descent']} rows={gradientRows} note={gradientNote} />
  </>;
}
