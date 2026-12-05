import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAxes, possiblePairs, pairKey, pointValue, sampleMean, activityAverage } from '../src/lib/customChart.ts';
const field = (key, quantity, unit) => ({ key, quantity, unit, label: key, colour: '#000' });
const fields = [field('elapsedTime','elapsedTime','S'),field('distance','distance','M'),field('power','power','W'),field('heartRate','hr','BPM'),field('leftPco','pco','MM'),field('rightPco','pco','MM'),field('leftTE','te','%'),field('rightTE','te','%'),field('slope','slope','%')];
const axes = overrides => ({ primaryX:['elapsedTime'],secondaryX:[],primaryY:['power'],secondaryY:[],...overrides });
test('one compatible multi-series axis and independent axes are supported', () => {
  assert.equal(validateAxes(axes({primaryY:['leftPco','rightPco'],secondaryY:['heartRate']}),fields),null);
  assert.equal(validateAxes(axes({primaryX:['leftPco','rightPco'],secondaryX:['distance']}),fields),null);
});
test('rejects two multi-series axes, duplicate fields, incompatible quantities and unknown fields', () => {
  assert.match(validateAxes(axes({primaryX:['leftPco','rightPco'],primaryY:['leftTE','rightTE']}),fields),/Only one/);
  assert.match(validateAxes(axes({primaryY:['leftTE','slope']}),fields),/compatible/);
  assert.match(validateAxes(axes({primaryY:['power','heartRate']}),fields),/compatible/);
  assert.match(validateAxes(axes({primaryY:['power','power']}),fields),/distinct/);
  assert.match(validateAxes(axes({primaryY:['unknown']}),fields),/available/);
});
test('pair identities distinguish both axes and field associations', () => {
  const pairs = possiblePairs(axes({secondaryX:['distance'],primaryY:['leftPco','rightPco'],secondaryY:['power']}));
  assert.equal(pairs.length,6);
  assert.equal(new Set(pairs.map(pairKey)).size,6);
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
