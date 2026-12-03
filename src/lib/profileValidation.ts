function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isProfileDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  if (value.startsWith('0000-')) return false;
  const time = Date.parse(value + 'T00:00:00.000Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function zoneDefinitionError(
  kind: 'powerZoneDefinitions' | 'hrZoneDefinitions', value: unknown, legacy = false,
): string | null {
  if (!Array.isArray(value) || value.length === 0) return 'At least one zone is required.';
  const limit = kind === 'hrZoneDefinitions' && !legacy ? 100 : 999;
  let previousMax = 0;
  const names = new Set<string>();
  for (const [index, zone] of value.entries()) {
    const label = 'Zone ' + (index + 1);
    if (!object(zone)) return label + ': invalid definition.';
    if (typeof zone.name !== 'string' || !zone.name.trim()) return label + ': enter a zone name.';
    if (names.has(zone.name)) return label + ': zone names must be unique.';
    if (typeof zone.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(zone.color)) return label + ': enter a valid colour.';
    if (typeof zone.percentMin !== 'number' || typeof zone.percentMax !== 'number' ||
        !Number.isFinite(zone.percentMin) || !Number.isFinite(zone.percentMax)) return label + ': enter a valid numeric boundary.';
    if (zone.percentMin < 0) return label + ': lower boundary cannot be negative.';
    if (!legacy && zone.percentMin !== previousMax) return index === 0
      ? 'Zone 1 must start at 0%.'
      : label + ': lower boundary must equal the preceding upper boundary (' + previousMax + '%).';
    if (zone.percentMax <= zone.percentMin) return label + ': upper boundary (' + zone.percentMax + '%) must be greater than lower boundary (' + zone.percentMin + '%).';
    if (zone.percentMax > limit && !(index === value.length - 1 && zone.percentMax === 999)) return label + ': upper boundary cannot exceed ' + limit + '% except the final open range.';
    if (!legacy && zone.percentMax === 999 && index !== value.length - 1) return label + ': only the final zone may be open.';
    names.add(zone.name);
    previousMax = zone.percentMax;
  }
  return null;
}

