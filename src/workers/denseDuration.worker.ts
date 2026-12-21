import { coveredMeans, denseDurations, DENSE_METHOD, type CoveredIntervals, type CoveredMeans } from '../lib/coveredDuration.ts';

export type DenseRequest = { method: typeof DENSE_METHOD; input: CoveredIntervals };
export type DenseResponse = CoveredMeans & { method: typeof DENSE_METHOD };

self.onmessage = ({ data }: MessageEvent<DenseRequest>) => {
  if (data.method !== DENSE_METHOD) throw new Error('Unsupported duration method');
  const result = coveredMeans(data.input, denseDurations(data.input));
  self.postMessage({ ...result, method: DENSE_METHOD } satisfies DenseResponse,
    { transfer: [result.means.buffer, result.startsMs.buffer] });
};
