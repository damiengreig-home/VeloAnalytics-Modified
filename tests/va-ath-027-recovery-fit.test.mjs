import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticRecoveryFit,fitCrc} from './browser/synthetic-recovery-fit.mjs';

test('synthetic FIT files have canonical headers, payload sizes and CRCs',()=>{
  assert.equal(fitCrc(new TextEncoder().encode('123456789')),0xbb3d);
  for(const native of [false,true]){
    const bytes=syntheticRecoveryFit('2026-06-30',native);
    const view=new DataView(bytes.buffer);
    assert.equal(bytes[0],14);
    assert.equal(new TextDecoder().decode(bytes.slice(8,12)),'.FIT');
    assert.equal(view.getUint32(4,true),bytes.length-16);
    assert.equal(fitCrc(bytes.subarray(0,14)),0);
    assert.equal(fitCrc(bytes),0);
    assert.deepEqual(bytes,syntheticRecoveryFit('2026-06-30',native));
  }
  assert.notDeepEqual(syntheticRecoveryFit('2026-06-30',false),syntheticRecoveryFit('2026-06-30',true));
  assert.throws(()=>syntheticRecoveryFit('bad',false),/Invalid synthetic FIT date/);
});
