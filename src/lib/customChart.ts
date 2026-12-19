import type { ActivitySummary, CyclingDataPoint } from '../types';

export type Field = { key: string; label: string; unit: string; quantity: string; colour: string; circular?: boolean };

/** One X field and distinct Y metrics on a single, explicitly labelled numeric scale. */
export function customSelectionError(x: string, y: readonly string[], fields: readonly Field[]): string | null {
  const available = new Set(fields.map(field => field.key));
  if (x && !available.has(x)) return 'Select an available X field.';
  if (new Set(y).size !== y.length || y.some(key => key === 'timestamp' || !available.has(key)))
    return 'Select available, distinct numeric Y metrics.';
  return null;
}

/** Preserve canonical colours when possible and allocate stable, distinct colours for collisions. */
export function assignFieldColours(fields: readonly Field[], palette: readonly string[]): Field[] {
  const unique = [...new Map(fields.map(field => [field.key, field])).values()];
  const reserved = new Set(unique.map(field => field.colour.toLowerCase()));
  const used = new Set<string>();
  return unique.map(field => {
    let colour = field.colour.toLowerCase();
    if (used.has(colour)) {
      const available = palette.map(value => value.toLowerCase()).find(value => !reserved.has(value) && !used.has(value));
      if (available) colour = available;
      else {
        let n = 0;
        do { colour = 'hsl(' + ((n++ * 137.508) % 360).toFixed(3) + ' 72% 52%)'; } while (used.has(colour));
      }
    }
    used.add(colour);
    return { ...field, colour };
  });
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
  if (key === 'leftPco' && point.leftPcoEvidence !== 'measured') return null;
  if (key === 'rightPco' && point.rightPcoEvidence !== 'measured') return null;
  if (key === 'elapsedTime') {
    const time = new Date(point.timestamp).getTime();
    return Number.isFinite(time) && Number.isFinite(start) ? (time - start) / 1000 : null;
  }
  if (key === 'timestamp') return finiteValue(new Date(point.timestamp).getTime());
  return finiteValue(point[key as keyof CyclingDataPoint]);
}
