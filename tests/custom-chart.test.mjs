import test from 'node:test';
import assert from 'node:assert/strict';
import { customSelectionError, assignFieldColours, pointValue, sampleMean, activityAverage } from '../src/lib/customChart.ts';
const field = (key, quantity, unit, colour='#000') => ({ key, quantity, unit, label: key, colour });
const fields = [field('elapsedTime','elapsedTime','S'),field('timestamp','timestamp','TIME'),field('power','power','W'),field('heartRate','hr','BPM'),field('leftPco','pco','MM'),field('rightPco','pco','MM')];
test('one X and multiple Y metrics, including mixed units, are supported', () => {
  assert.equal(customSelectionError('elapsedTime',['power','heartRate','leftPco','rightPco'],fields),null);
});
test('rejects duplicate or unknown metrics and absolute timestamps as Y metrics', () => {
  assert.match(customSelectionError('elapsedTime',['power','power'],fields),/distinct/);
  assert.match(customSelectionError('elapsedTime',['unknown'],fields),/available/);
  assert.match(customSelectionError('unknown',['power'],fields),/available X/);
  assert.match(customSelectionError('elapsedTime',['timestamp'],fields),/numeric Y/);
});
test('field colours remain stable and distinct, including palette collisions', () => {
  const inputs = [field('leftTE','te','%','#123456'),field('leftPS','ps','%','#123456'),field('rightTE','te','%','#abcdef')];
  const assigned = assignFieldColours(inputs,['#abcdef','#fedcba','#111111']);
  assert.deepEqual(assigned.map(f=>f.colour),['#123456','#fedcba','#abcdef']);
  assert.deepEqual(assignFieldColours(inputs,['#abcdef','#fedcba','#111111']),assigned);
  assert.equal(new Set(assignFieldColours(fields,[]).map(f=>f.colour)).size,fields.length);
});
test('raw numeric values retain zero and negatives and exclude missing and nonfinite values', () => {
  assert.equal(sampleMean([0,-2,undefined,null,Infinity,NaN,8]),2);
  assert.equal(sampleMean([undefined,NaN]),null);
  assert.equal(pointValue({timestamp:new Date(2000),power:0},'elapsedTime',1000),1);
  assert.equal(pointValue({timestamp:new Date(2000),power:0},'power',1000),0);
  assert.equal(pointValue({timestamp:new Date(2000)},'power',1000),null);
});
test('average references use summary values and raw fallback rather than smoothed samples', () => {
  const points = [{power:0,pace:2,altitude:0,slope:-2},{power:400,pace:3,altitude:100,slope:2}];
  assert.equal(activityAverage('power',{avgPower:180},points),180);
  assert.equal(activityAverage('pace',{avgPaceSecPerKm:150},points),2.5);
  assert.equal(activityAverage('altitude',{},points),50);
  assert.equal(activityAverage('slope',{},points),0);
  assert.equal(activityAverage('heartRate',{avgHeartRate:145},points),null);
});
