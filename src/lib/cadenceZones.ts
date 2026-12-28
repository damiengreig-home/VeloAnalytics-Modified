import type { ZoneBand } from './activityZones.ts';

export const CADENCE_ZONES_STORAGE_KEY = 'veloanalytics_cadence_zones';
export type CadenceZone = { name: string; minimumRpm: number; color: string };

export function validateCadenceZones(input: unknown): CadenceZone[] {
  if (!Array.isArray(input)) throw new Error('Cadence zones: expected a list of ranges.');
  const names = new Set(['coasting', 'unknown']);
  let previous = -1;
  return input.map((zone, index) => {
    const name = typeof zone?.name === 'string' ? zone.name.trim() : '';
    const { minimumRpm, color } = zone ?? {};
    if (!name || names.has(name.toLowerCase())) throw new Error('Cadence zones: use distinct, non-empty zone names.');
    if (!Number.isFinite(minimumRpm) || minimumRpm <= previous || (index === 0 && minimumRpm !== 0)) {
      throw new Error('Cadence zones: start at 0 RPM and enter strictly increasing boundaries.');
    }
    if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) {
      throw new Error('Cadence zones: choose a valid colour for each zone.');
    }
    names.add(name.toLowerCase());
    previous = minimumRpm;
    return { name, minimumRpm, color };
  });
}

export function cadenceBands(zones: readonly CadenceZone[]): ZoneBand[] {
  if (zones.length === 0) return [];
  return [{ name: 'Coasting', min: 0, max: 0, exactZero: true, color: '#475569' },
    ...zones.map((zone, index) => ({
      name: zone.name,
      min: zone.minimumRpm,
      max: zones[index + 1]?.minimumRpm ?? Infinity,
      color: zone.color,
    })),
  ];
}
