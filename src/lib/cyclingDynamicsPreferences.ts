export const dynamicsVisibilityOptions = ['auto', 'show', 'hide'] as const;
export type DynamicsVisibility = typeof dynamicsVisibilityOptions[number];

export const dynamicsVisibilityKeys = {
  pcoVisibility: 'veloanalytics_pco_visibility',
  riderPositionVisibility: 'veloanalytics_rider_position_visibility',
} as const;

export function isDynamicsVisibility(value: unknown): value is DynamicsVisibility {
  return value === 'auto' || value === 'show' || value === 'hide';
}

export function showDynamicsMetric(preference: DynamicsVisibility, available: boolean): boolean {
  return preference === 'show' || (preference === 'auto' && available);
}
