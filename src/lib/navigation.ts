export type AppPage = 'athlete' | 'activity' | 'activity-history';

export const PAGES: ReadonlyArray<{ id: AppPage; label: string }> = [
  { id: 'athlete', label: 'Athlete' },
  { id: 'activity', label: 'Activity' },
  { id: 'activity-history', label: 'Activity History' },
];

export function resolveNavigation(search: string): { page: AppPage; openPmc: boolean } {
  const params = new URLSearchParams(search);
  if (params.get('action') === 'pmc') return { page: 'activity-history', openPmc: true };
  const requested = params.get('page');
  return { page: PAGES.find(page => page.id === requested)?.id ?? 'activity-history', openPmc: false };
}

export function navigationSearch(search: string, page: AppPage): string {
  const params = new URLSearchParams(search);
  params.set('page', page);
  if (params.get('action') === 'pmc') params.delete('action');
  return '?' + params.toString();
}
