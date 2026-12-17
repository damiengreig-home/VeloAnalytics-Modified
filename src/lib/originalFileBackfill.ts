// A raw-file cache update cannot modify processed telemetry or resurrect a deleted row.
export type OriginalFileBackfill = { originalFileBytes: ArrayBuffer; originalFile: Blob; originalFileName: string; originalFileType: string; garminActivityId: number };

function hasStoredOriginal(data: any): boolean {
  return [data.originalFileBytes, data.originalFile].some(value =>
    value instanceof ArrayBuffer ? value.byteLength > 0 :
      ArrayBuffer.isView(value) ? value.byteLength > 0 : value instanceof Blob && value.size > 0);
}

/** A pure, narrowly scoped merge; expected is the payload observed before downloading. */
export function planOriginalFileBackfill(current: any, expected: any, patch: OriginalFileBackfill): Record<string, unknown> | null {
  if (!current || !expected || hasStoredOriginal(current) ||
      !(patch.originalFileBytes instanceof ArrayBuffer) || patch.originalFileBytes.byteLength === 0 ||
      !(patch.originalFile instanceof Blob) || patch.originalFile.size !== patch.originalFileBytes.byteLength ||
      !Number.isSafeInteger(patch.garminActivityId) || patch.garminActivityId <= 0 ||
      (current.garminActivityId != null && current.garminActivityId !== patch.garminActivityId) ||
      JSON.stringify(current.fullSummary) !== JSON.stringify(expected.fullSummary) ||
      JSON.stringify(current.fullData) !== JSON.stringify(expected.fullData) ||
      current.garminActivityId !== expected.garminActivityId ||
      current.originalFileName !== expected.originalFileName) return null;
  return { ...current, originalFileBytes: patch.originalFileBytes, originalFile: patch.originalFile,
    originalFileName: patch.originalFileName, originalFileType: patch.originalFileType, garminActivityId: patch.garminActivityId };
}
