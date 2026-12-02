import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNavigation, navigationSearch } from '../src/lib/navigation.ts';

test('navigation defaults to history and recognises each valid page', () => {
  assert.deepEqual(resolveNavigation(''), { page: 'activity-history', openPmc: false });
  for (const page of ['athlete', 'activity', 'activity-history']) {
    assert.deepEqual(resolveNavigation('?page=' + page), { page, openPmc: false });
  }
  assert.deepEqual(resolveNavigation('?page=invalid'), { page: 'activity-history', openPmc: false });
});

test('PMC takes precedence while retired invocations remain inert', () => {
  assert.deepEqual(resolveNavigation('?page=athlete&action=pmc'), { page: 'activity-history', openPmc: true });
  for (const action of ['coach', 'siri', 'readiness']) {
    assert.deepEqual(resolveNavigation('?page=athlete&action=' + action), { page: 'athlete', openPmc: false });
  }
});

test('navigation preserves unrelated parameters and consumes the retained PMC action', () => {
  const search = navigationSearch('?action=pmc&other=keep', 'activity');
  assert.equal(new URLSearchParams(search).get('other'), 'keep');
  assert.equal(new URLSearchParams(search).has('action'), false);
  assert.deepEqual(resolveNavigation(search), { page: 'activity', openPmc: false });
  assert.equal(new URLSearchParams(navigationSearch('?action=siri', 'athlete')).get('action'), 'siri');
});
