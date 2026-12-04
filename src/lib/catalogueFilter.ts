import type { HistoricalActivity } from '../types.ts';

export type CatalogueFilter = 'all' | 'cycling' | 'indoor-cycling';

export function isCyclingRecord(activity: Pick<HistoricalActivity, 'sportCategory'>): boolean {
  return (activity.sportCategory ?? 'cycling') === 'cycling';
}

export function isIndoorCycling(activity: Pick<HistoricalActivity, 'sportCategory' | 'subSport'>): boolean {
  if (!isCyclingRecord(activity)) return false;
  const subtype = (activity.subSport ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ['indoor_cycling', 'indoor_biking', 'virtual_ride', 'virtual_cycling', 'virtual_biking', 'spin', 'spinning'].includes(subtype);
}

export function matchesCatalogueFilter(activity: Pick<HistoricalActivity, 'sportCategory' | 'subSport'>, filter: CatalogueFilter): boolean {
  if (filter === 'all') return true;
  return isCyclingRecord(activity) && (filter === 'indoor-cycling' ? isIndoorCycling(activity) : !isIndoorCycling(activity));
}
