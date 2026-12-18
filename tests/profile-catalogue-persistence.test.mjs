import test from 'node:test';
import assert from 'node:assert/strict';

const row = {id:'a',date:'2025-01-01',name:'Synthetic',source:'fit',bikeId:'bike',profileInputIdentity:'before'};
const other = {...row,id:'b',name:'Other'};
const next = {...row,profileInputIdentity:'after',bikeScore:42,fullSummary:{privateCache:true}};
function storage(rows, failure) {
  let bytes = JSON.stringify(rows);
  return {
    getItem: () => bytes,
    setItem: (_key, value) => {
      if (failure === 'throw') throw Error('synthetic quota');
      if (failure !== 'ignore') bytes = value;
    },
  };
}

test('D8-F04 durable catalogue reconciliation verifies readback and preserves unrelated rows', async () => {
  const { persistProfileCatalogueRow } = await import('../src/lib/profileCataloguePersistence.ts');
  const state = storage([row,other]);
  assert.equal(persistProfileCatalogueRow(state,row,next),true);
  const saved = JSON.parse(state.getItem());
  assert.deepEqual(saved,[{...row,profileInputIdentity:'after',bikeScore:42},other]);
  // A retry after a committed source refresh must not need to rewrite source data.
  assert.equal(persistProfileCatalogueRow(state,row,next),true);
});

test('D8-F04 failed, ignored, stale and duplicate writes never report durable success', async () => {
  const { persistProfileCatalogueRow } = await import('../src/lib/profileCataloguePersistence.ts');
  for (const state of [storage([row,other],'throw'),storage([row,other],'ignore'),
    storage([{...row,name:'Changed'},other]),storage([row,row]),storage([other])]) {
    const before=state.getItem();
    assert.equal(persistProfileCatalogueRow(state,row,next),false);
    assert.equal(state.getItem(),before);
  }
});
