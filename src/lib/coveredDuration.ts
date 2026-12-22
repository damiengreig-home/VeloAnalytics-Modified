export type CoveredIntervals = {
  times: Float64Array;
  integrals: Float64Array;
  values: Float64Array;
  runs: { first: number; last: number; oneHz: boolean }[];
};

export type CoveredMeans = { means: Float64Array; startsMs: Float64Array };

export const DENSE_DURATION_LIMIT = 3600;
export const DENSE_INTERVAL_LIMIT = 100_000;
export const DENSE_METHOD = 'covered-duration-dense-v1';

export function denseDurations({ times, runs }: CoveredIntervals): number[] {
  let longest = 0;
  for (const { first, last } of runs) longest = Math.max(longest, times[last] - times[first]);
  return Array.from({ length: Math.min(DENSE_DURATION_LIMIT, Math.floor(longest / 1000)) }, (_, i) => i + 1);
}

/** Either edge of a maximising window can be aligned with a record boundary.
 * Between those alignments the integral difference is affine in the start time.
 */
export function coveredMeans({ times, integrals, values, runs }: CoveredIntervals, durations: readonly number[]): CoveredMeans {
  const means = new Float64Array(durations.length).fill(NaN);
  const startsMs = new Float64Array(durations.length).fill(NaN);
  for (let i = 0; i < durations.length; i++) {
    const seconds = durations[i];
    const width = seconds * 1000;
    if (!Number.isFinite(width) || width <= 0) continue;
    let peak = -Infinity;
    let start = Infinity;
    for (const { first, last, oneHz } of runs) {
      if (times[last] - times[first] < width) continue;
      if (oneHz && Number.isInteger(seconds)) {
        for (let left = first; left + seconds <= last; left++) {
          const total = integrals[left + seconds] - integrals[left];
          if (total > peak) {
            peak = total;
            start = times[left];
          }
        }
        continue;
      }

      let right = first;
      for (let left = first; left < last; left++) {
        const end = times[left] + width;
        if (end > times[last]) break;
        while (right < last && times[right + 1] <= end) right++;
        const tail = end === times[right] ? 0 : values[right] * (end - times[right]);
        const total = (integrals[right] + tail) - integrals[left];
        if (total > peak) {
          peak = total;
          start = times[left];
        }
      }

      let left = first;
      for (let right = first + 1; right <= last; right++) {
        const begin = times[right] - width;
        if (begin < times[first]) continue;
        while (left < last && times[left + 1] <= begin) left++;
        const head = begin === times[left] ? 0 : values[left] * (begin - times[left]);
        const total = integrals[right] - (integrals[left] + head);
        if (total > peak || (total === peak && begin < start)) {
          peak = total;
          start = begin;
        }
      }
    }
    const mean = peak / width;
    if (Number.isFinite(mean)) {
      means[i] = mean;
      startsMs[i] = start;
    }
  }
  return { means, startsMs };
}
