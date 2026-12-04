import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesCatalogueFilter } from '../src/lib/catalogueFilter.ts';

test('catalogue retains legacy activities and distinguishes indoor cycling using subtype', () => {
  const indoor = { sportCategory: 'cycling', subSport: 'indoor_cycling' };
  assert.equal(matchesCatalogueFilter(indoor, 'indoor-cycling'), true);
  assert.equal(matchesCatalogueFilter(indoor, 'cycling'), false);
  assert.equal(matchesCatalogueFilter({ sportCategory: 'cycling', subSport: 'virtual_ride' }, 'indoor-cycling'), true);
  assert.equal(matchesCatalogueFilter({ sportCategory: 'cycling' }, 'cycling'), true);
  assert.equal(matchesCatalogueFilter({ sportCategory: 'running' }, 'all'), true);
  assert.equal(matchesCatalogueFilter({ sportCategory: 'running' }, 'cycling'), false);
});
