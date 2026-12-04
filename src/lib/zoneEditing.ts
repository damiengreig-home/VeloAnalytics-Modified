import type { ZoneDefinition } from '../types';

/** Edit a shared boundary without mutating the persisted definition or other boundaries. */
export function updateZoneLowerBoundary(zones: readonly ZoneDefinition[], index: number, lower: number): ZoneDefinition[] {
  if (!Number.isInteger(index) || index < 0 || index >= zones.length) throw new Error('Invalid zone position');
  return zones.map((zone, i) => i === index ? { ...zone, percentMin: lower }
    : i === index - 1 ? { ...zone, percentMax: lower } : { ...zone });
}

/** Split the final interval without changing its terminal boundary. */
export function appendZone(zones: readonly ZoneDefinition[], kind: 'powerZoneDefinitions' | 'hrZoneDefinitions' = 'powerZoneDefinitions'): ZoneDefinition[] {
  const last = zones.at(-1);
  if (!last) throw new Error('At least one zone is required.');
  const min = last.percentMin;
  const max = last.percentMax;
  const limit = kind === 'hrZoneDefinitions' && max === 999 ? 100 : max;
  const boundary = max === 999 && kind === 'powerZoneDefinitions' && min + 10 < max ? min + 10 : min + (limit - min) / 2;
  if (!Number.isFinite(boundary) || boundary <= min || boundary >= limit) {
    throw new Error('The final zone must have a valid range before it can be split.');
  }
  const names = new Set(zones.map(z => z.name));
  let number = zones.length + 1;
  while (names.has('Zone ' + number)) number++;
  return [
    ...zones.map((zone, i) => ({ ...zone, ...(i === zones.length - 1 ? { percentMax: boundary } : {}) })),
    { name: 'Zone ' + number, percentMin: boundary, percentMax: max, color: '#94a3b8' },
  ];
}

/** Merge the removed interval with its neighbour, retaining the outer bounds. */
export function removeZone(zones: readonly ZoneDefinition[], index: number): ZoneDefinition[] {
  if (!Number.isInteger(index) || index < 0 || index >= zones.length) throw new Error('Invalid zone position');
  if (zones.length <= 1) throw new Error('At least one zone is required.');
  const removed = zones[index];
  return zones.flatMap((zone, i) => {
    if (i === index) return [];
    if (index === 0 && i === 1) return [{ ...zone, percentMin: 0 }];
    if (i === index - 1) return [{ ...zone, percentMax: index === zones.length - 1 ? removed.percentMax : zones[index + 1].percentMin }];
    return [{ ...zone }];
  });
}
