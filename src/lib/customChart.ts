import type { ActivitySummary, CyclingDataPoint } from '../types';

export const AXES = ['primaryX', 'secondaryX', 'primaryY', 'secondaryY'] as const;
export type Axis = typeof AXES[number];
export type AxisSelection = Record<Axis, string[]>;
export type Field = { key: string; label: string; unit: string; quantity: string; colour: string; circular?: boolean };
export type SeriesPair = { xAxis: Axis; x: string; yAxis: Axis; y: string };

export function validateAxes(selection: AxisSelection, fields: readonly Field[]): string | null {
  const byKey = new Map(fields.map(field => [field.key, field]));
  if (AXES.filter(axis => selection[axis].length > 1).length > 1)
    return 'Only one axis may contain multiple fields.';
  for (const axis of AXES) {
    const keys = selection[axis];
    if (new Set(keys).size !== keys.length || keys.some(key => !byKey.has(key)))
      return 'Select available, distinct fields.';
    const first = byKey.get(keys[0]);
    if (first && keys.some(key => {
      const field = byKey.get(key)!;
      return field.quantity !== first.quantity || field.unit !== first.unit || !!field.circular !== !!first.circular;
    })) return 'Fields on the same axis must have compatible quantities, units and scales.';
  }
  return null;
}

export function possiblePairs(selection: AxisSelection): SeriesPair[] {
  return (['primaryX', 'secondaryX'] as const).flatMap(xAxis =>
    (['primaryY', 'secondaryY'] as const).flatMap(yAxis =>
      selection[xAxis].flatMap(x => selection[yAxis].map(y => ({ xAxis, x, yAxis, y })))));
}

export function pairKey(pair: SeriesPair): string {
  return [pair.xAxis, pair.x, pair.yAxis, pair.y].join(':');
}

export function finiteValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function sampleMean(values: readonly unknown[]): number | null {
  let sum = 0;
  let count = 0;
  for (const value of values) {
    const numeric = finiteValue(value);
    if (numeric !== null) { sum += numeric; count++; }
  }
  return count && Number.isFinite(sum) ? sum / count : null;
}

// Summary averages retain the existing analytical population and zero conventions.
// Other supported metrics use a finite raw-sample mean, not a smoothed or time-weighted estimate.
export function activityAverage(metric: string, summary: ActivitySummary, data: readonly CyclingDataPoint[]): number | null {
  const values = data.map(point => point[metric as keyof CyclingDataPoint]);
  if (!values.some(value => finiteValue(value) !== null)) return null;
  switch (metric) {
    case 'power': return finiteValue(summary.avgPower);
    case 'heartRate': return finiteValue(summary.avgHeartRate);
    case 'cadence': return finiteValue(summary.avgCadence);
    case 'speed': return finiteValue(summary.avgSpeed);
    case 'pace': {
      const value = finiteValue(summary.avgPaceSecPerKm);
      return value === null ? null : value / 60;
    }
    case 'altitude':
    case 'slope':
    case 'wPrimeBalance': return sampleMean(values);
    default: return null;
  }
}

export function pointValue(point: CyclingDataPoint, key: string, start: number): number | null {
  if (key === 'elapsedTime') {
    const time = new Date(point.timestamp).getTime();
    return Number.isFinite(time) && Number.isFinite(start) ? (time - start) / 1000 : null;
  }
  if (key === 'timestamp') return finiteValue(new Date(point.timestamp).getTime());
  return finiteValue(point[key as keyof CyclingDataPoint]);
}
