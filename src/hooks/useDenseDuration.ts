import { useEffect, useMemo, useState } from 'react';
import { packCoveredIntervals, type CurveMetric, type Timeline } from '../lib/activityAnalytics';
import { DENSE_DURATION_LIMIT, DENSE_INTERVAL_LIMIT, DENSE_METHOD } from '../lib/coveredDuration';
import DenseWorker from '../workers/denseDuration.worker?worker';
import type { DenseRequest, DenseResponse } from '../workers/denseDuration.worker';

const WORKER_TIMEOUT_MS = 10_000;

export function useDenseDuration(timeline: Timeline, powerAvailable: boolean, metric: CurveMetric | undefined) {
  const cache = useMemo(() => ({ timeline, powerAvailable, curves: new Map<CurveMetric, DenseResponse>() }), [timeline, powerAvailable]);
  const [completed, setCompleted] = useState<{ cache: typeof cache; metric: CurveMetric; failed: boolean; attempt: number }>();
  const [attempt, setAttempt] = useState(0);
  const unsupported = timeline.intervals.length > DENSE_INTERVAL_LIMIT;

  useEffect(() => {
    if (!metric || unsupported || cache.curves.has(metric)) return;
    let worker: Worker | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const close = () => {
      active = false;
      clearTimeout(timer);
      worker?.terminate();
    };
    const finish = (result?: DenseResponse) => {
      if (!active) return;
      close();
      if (result) cache.curves.set(metric, result);
      setCompleted({ cache, metric, failed: !result, attempt });
    };
    try {
      const input = packCoveredIntervals(cache.timeline, metric, cache.powerAvailable);
      worker = new DenseWorker();
      worker.onmessage = ({ data }: MessageEvent<DenseResponse>) => {
        finish(data.method === DENSE_METHOD && data.means instanceof Float64Array &&
          data.startsMs instanceof Float64Array && data.means.length === data.startsMs.length &&
          data.means.length <= DENSE_DURATION_LIMIT ? data : undefined);
      };
      worker.onerror = event => { console.warn('Dense duration worker failed', event.message); finish(); };
      worker.onmessageerror = () => finish();
      timer = setTimeout(() => finish(), WORKER_TIMEOUT_MS);
      worker.postMessage({ method: DENSE_METHOD, input } satisfies DenseRequest,
        [input.times.buffer, input.integrals.buffer, input.values.buffer]);
    } catch (error) {
      console.warn('Dense duration worker could not start', error);
      finish();
    }
    return close;
  }, [cache, metric, unsupported, attempt]);

  const result = metric ? cache.curves.get(metric) : undefined;
  const failed = completed?.cache === cache && completed.metric === metric && completed.attempt === attempt && completed.failed;
  return { result, unsupported, failed, retry: () => setAttempt(previous => previous + 1) };
}
