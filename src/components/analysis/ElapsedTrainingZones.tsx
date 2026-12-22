import { useLayoutEffect, useMemo, useRef } from 'react';
import type { ActivitySummary, CyclingDataPoint } from '../../types';
import { hasQualifiedPower, qualifiedTimeline } from '../../lib/activityAnalytics';
import { calculateElapsedZones, zoneDisplayPercentages, type ZoneBand, type ZoneMetric } from '../../lib/activityZones';
import { cadenceBands, type CadenceZone } from '../../lib/cadenceZones';
import { getZonesFromDefinitions } from '../../services/metrics';
import { assessReferenceCP, referenceCPProvenance } from '../../lib/referenceCriticalPowerPolicy';

type ZoneResult = NonNullable<ReturnType<typeof calculateElapsedZones>>;

export interface ElapsedTrainingZonesProps {
  summary: ActivitySummary;
  points: readonly CyclingDataPoint[];
  cadenceZones: readonly CadenceZone[];
}

function ElapsedTimeline({ result, label }: { result: ZoneResult; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    context.clearRect(0, 0, element.width, element.height);
    const pixelsPerMs = element.width / result.elapsedMs;
    for (const segment of result.segments) {
      const left = Math.round(segment.startMs * pixelsPerMs);
      const right = Math.round(segment.endMs * pixelsPerMs);
      context.fillStyle = result.buckets[segment.bucket].color;
      context.fillRect(left, 0, right - left, element.height);
    }
  }, [result]);

  return (
    <>
      <canvas ref={canvas} width={2048} height={24} role="img" aria-label={label + ' zone timeline'}
        className="block h-4 w-full rounded" />
      <div className="flex justify-between text-xs tabular-nums text-app-muted">
        <span>0 s</span><span>{result.elapsedMs / 1000} s</span>
      </div>
    </>
  );
}

function thresholdBands(summary: ActivitySummary, metric: 'power' | 'heartRate') {
  const input = summary.profileSnapshot?.inputs;
  const threshold = metric === 'power' ? input?.cp : input?.maxHR;
  const value = metric === 'power' ? assessReferenceCP(input?.cp).referenceWatts : threshold?.value;
  const definitions = metric === 'power' ? input?.powerZoneDefinitions.value : input?.hrZoneDefinitions.value;
  if (!threshold || threshold.provenance === 'unknown' || value == null ||
      !Number.isFinite(value) || value <= 0 || !definitions?.length) {
    return { bands: [], reference: metric === 'power'
      ? 'Activity Reference CP unavailable · ' + referenceCPProvenance(input?.cp.provenance)
      : 'Activity maximum heart rate unavailable.' };
  }
  const name = metric === 'power' ? 'Reference CP' : 'Maximum HR';
  const unit = metric === 'power' ? 'W' : 'bpm';
  const provenance = threshold.provenance.replaceAll('_', ' ');
  return {
    bands: getZonesFromDefinitions(definitions, value),
    reference: name + ' ' + value + ' ' + unit + ' · ' + provenance,
  };
}

function bandRange(band: ZoneBand | undefined, metric: ZoneMetric) {
  if (!band) return '';
  const unit = { power: 'W', heartRate: 'bpm', cadence: 'RPM' }[metric];
  const lower = String(Number(band.min.toFixed(2)));
  const upper = Number(band.max.toFixed(2));
  if (band.exactZero) return '0 ' + unit;
  if (metric === 'cadence' && band.min === 0) return Number.isFinite(upper) ? '0 < RPM < ' + upper : '> 0 RPM';
  return Number.isFinite(upper) ? lower + ' to <' + upper + ' ' + unit : '≥ ' + lower + ' ' + unit;
}

export function ElapsedTrainingZones({ summary, points, cadenceZones }: ElapsedTrainingZonesProps) {
  const rows = useMemo(() => {
    const samples = summary.source === 'manual' ? [] : points;
    const timeline = qualifiedTimeline(samples);
    const powerAvailable = hasQualifiedPower(summary, samples);
    const metrics = [
      { metric: 'power', label: 'Power', ...thresholdBands(summary, 'power') },
      { metric: 'heartRate', label: 'Heart rate', ...thresholdBands(summary, 'heartRate') },
      { metric: 'cadence', label: 'Cadence', bands: cadenceBands(cadenceZones),
        reference: cadenceZones.length ? 'Global cycling cadence ranges' : 'Cadence zones are unconfigured. Open Settings → Zones to add ranges.' },
    ] as const;
    return metrics.map(row => ({
      ...row,
      result: calculateElapsedZones(timeline, row.metric, row.bands, samples, powerAvailable),
    }));
  }, [summary, points, cadenceZones]);

  return (
    <div className="space-y-6">
      <p className="text-xs text-app-muted">
        Elapsed time between processed records · {summary.profileSnapshot?.date.date ?? 'Activity date unavailable'} · Method v1
      </p>
      {rows.map(({ metric, label, reference, bands, result }) => {
        const percentages = result && zoneDisplayPercentages(result.buckets.map(bucket => bucket.elapsedMs), result.elapsedMs);
        return (
          <section key={metric} aria-label={label + ' elapsed zones'} className="space-y-2">
            <h4 className="font-bold">{label}</h4>
            <p className="text-xs text-app-muted">{reference}</p>
            {result && percentages ? (
              <>
                <ElapsedTimeline result={result} label={label} />
                <p className="text-xs text-app-muted">{(100 * (result.elapsedMs - result.unknownMs) / result.elapsedMs).toFixed(1)}% classified</p>
                <table className="w-full text-left text-sm tabular-nums">
                  <thead className="text-xs text-app-muted">
                    <tr><th scope="col">Zone</th><th scope="col">Range</th><th scope="col" className="text-right">Elapsed</th><th scope="col" className="text-right">Share</th></tr>
                  </thead>
                  <tbody>
                    {result.buckets.map((bucket, index) => (
                      <tr key={index} className="border-t border-app-border">
                        <th scope="row" className="py-1 font-medium">
                          <span className="mr-2 inline-block size-2.5 rounded-sm" style={{ backgroundColor: bucket.color }} aria-hidden="true" />
                          {bucket.name}
                        </th>
                        <td>{bandRange(bands[index], metric)}</td>
                        <td className="text-right">{bucket.elapsedMs / 1000} s</td>
                        <td className="text-right">{percentages[index].toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : bands.length > 0 && <p className="text-sm text-app-muted">A usable elapsed record clock is unavailable.</p>}
          </section>
        );
      })}
    </div>
  );
}
