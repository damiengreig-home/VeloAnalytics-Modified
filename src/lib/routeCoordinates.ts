import type { CyclingDataPoint } from '../types';

type Position = Pick<CyclingDataPoint, 'latitude' | 'longitude'>;

export function hasRouteCoordinates(point: Position | undefined): point is { latitude: number; longitude: number } {
  const { latitude, longitude } = point ?? {};
  return typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}
