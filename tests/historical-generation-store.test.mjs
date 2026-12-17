import test from 'node:test';
import assert from 'node:assert/strict';
import { qualifiedGenerationRows } from '../src/services/historicalGenerationStore.ts';
const state = {id:'a', date:'2026-01-01', sourceRevision:'1', analyticalIdentity:'hash', profileIdentity:'profile', status:'ready', reason:null};
const record = {id:state.id,date:state.date,sourceRevision:state.sourceRevision,analyticalIdentity:state.analyticalIdentity,methodVersion:'covered-duration-v1'};
test('generation includes only current ready derivatives and counts exclusion reasons', () => {
  const excluded = {...state,id:'b',status:'excluded',reason:'stale'};
  const missing = {...state,id:'c',status:'excluded',reason:'missingSource'};
  const actual = qualifiedGenerationRows([state,excluded,missing],[record,{...record,id:'b'},{...record,id:'hidden'}]);
  assert.deepEqual(actual,{rows:[record],coverage:{total:3,ready:1,excluded:2,reasons:{stale:1,missingSource:1}}});
});
test('pending, failed, missing or obsolete derivatives block publication', () => {
  for(const bad of [{...state,status:'pending'}, {...state,status:'failed'}, {...state,date:null}, {...state,profileIdentity:null}]) assert.equal(qualifiedGenerationRows([bad],[record]),null);
  assert.equal(qualifiedGenerationRows([state],[]),null);
  for(const bad of [{...record,sourceRevision:'old'}, {...record,analyticalIdentity:'other'}, {...record,methodVersion:'old'}, {...record,date:'2026-01-02'}]) assert.equal(qualifiedGenerationRows([state],[bad]),null);
});
test('empty qualified catalogue is a complete empty population, not missing data', () => {
  assert.deepEqual(qualifiedGenerationRows([],[]),{rows:[],coverage:{total:0,ready:0,excluded:0,reasons:{}}});
});
