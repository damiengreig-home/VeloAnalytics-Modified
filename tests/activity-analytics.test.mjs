import test from 'node:test';
import assert from 'node:assert/strict';
import { qualifiedTimeline, bestDurationCurve, qualifiedGrades, gradientClass, activityTelemetry, sampleStatistics, crankTorque, activityEndTime, hasQualifiedPower } from '../src/lib/activityAnalytics.ts';
const point = (seconds, props = {}) => ({ timestamp: new Date(Date.UTC(2026,0,1) + seconds * 1000), ...props });
const summary = { duration: 0, powerProcessing: { origin: 'source' } };
const curve = (points, metric, widths) => bestDurationCurve(qualifiedTimeline(points), metric, true, widths).map(p => p.value);
const approx = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('exact covered durations use elapsed intervals, with no final-sample extrapolation', () => {
  const p = [point(0,{power:0}),point(2,{power:300}),point(4,{power:100}),point(6,{power:900})];
  assert.deepEqual(curve(p,'power',[1,2,3,4,5,6,7]),[300,300,700/3,200,160,800/6,null]);
  assert.deepEqual(curve(Array.from({length:5},(_,i)=>point(i,{power:200})),'power',[4,5]),[200,null]);
});
test('exact windows agree with brute-force integration on an irregular millisecond grid', () => {
  const times = [0,0.25,1,1.75,3,4.25,5];
  const powers = [20,140,0,220,80,300,999];
  const p = times.map((t,i)=>point(t,{power:powers[i]}));
  for (const width of [1,2,3,4,5]) {
    let expected = -Infinity;
    for(let start=0;start+width<=5;start+=0.25) {
      let integral=0;
      for(let i=0;i<times.length-1;i++) integral+=Math.max(0,Math.min(start+width,times[i+1])-Math.max(start,times[i]))*powers[i];
      expected=Math.max(expected,integral/width);
    }
    approx(curve(p,'power',[width])[0],expected);
  }
});
test('missing values, HR zero, long gaps and duplicate timestamps split covered runs', () => {
  const p = [point(0,{heartRate:150}),point(1,{heartRate:0}),point(2,{heartRate:120}),point(8,{heartRate:200}),point(9,{heartRate:180}),point(9,{heartRate:160}),point(10,{heartRate:160})];
  assert.deepEqual(curve(p,'heartRate',[1,2]),[200,null]);
  assert.deepEqual(curve([point(0,{cadence:0}),point(1,{cadence:0}),point(2,{cadence:99})],'cadence',[2]),[0]);
  assert.equal(qualifiedTimeline([point(2),point(1)]).span,null);
  assert.equal(qualifiedTimeline([point(0),{timestamp:null},point(1)]).intervals.length,0);
});
test('cadence duration reconciles coverage and unknown time; no measured zero without evidence', () => {
  const p = [point(0,{cadence:80}),point(2,{cadence:0}),point(3),point(4,{cadence:80}),point(10,{cadence:90}),point(11)];
  const t = activityTelemetry(summary,p);
  assert.equal(t.elapsed,11); assert.equal(t.active,3); assert.equal(t.cadenceCoverage,4);
  assert.equal(activityTelemetry(summary,[point(0),point(1)]).active,null);
  assert.equal(activityTelemetry(summary,[point(0,{cadence:0}),point(1)]).active,0);
});
test('gradient uses supported geometry, exact inclusive boundaries, and unclassified coverage', () => {
  const p = [point(0,{distance:0,altitude:0,power:100}),point(2,{distance:10,altitude:0.1,power:200}),point(4,{distance:20,altitude:0.2}),point(10,{distance:30,altitude:1}),point(12,{distance:40,altitude:0.9}),point(14,{distance:50,altitude:0.8}),point(15,{distance:50,altitude:0.8})];
  const t = activityTelemetry(summary,p);
  assert.equal(gradientClass(1),'ascent'); assert.equal(gradientClass(-1),'descent'); assert.equal(gradientClass(0),'flat');
  assert.equal(t.classified,8); approx(t.byGradient[1].duration,4); approx(t.byGradient[2].duration,4);
  assert.equal(t.byGradient[1].averages.power,150); assert.equal(t.byGradient[2].averages.power,null);
  assert.equal(t.elapsed-t.classified,7); approx(t.byGradient[1].grade,1); approx(t.byGradient[2].grade,-1);
  assert.equal(qualifiedGrades(qualifiedTimeline([point(0,{slope:0}),point(1,{slope:0})])).size,0);
  assert.equal(qualifiedGrades(qualifiedTimeline([point(0,{distance:0,altitude:1}),point(1,{distance:20,altitude:1})])).get(0),0);
});
test('descent, derived torque, negative temperature and power evidence preserve missingness', () => {
  const p = [point(0,{altitude:100,power:100,cadence:60,temperature:-3}),point(1,{altitude:95,temperature:0}),point(2,{altitude:98,power:0,cadence:0})];
  const t=activityTelemetry(summary,p); assert.equal(t.descent,5); assert.equal(t.elevationPairs,2);
  approx(crankTorque(p[0],true),100/(2*Math.PI)); assert.equal(crankTorque(p[2],true),null);
  assert.deepEqual(sampleStatistics(p,q=>q.temperature??null),{min:-3,avg:-1.5,max:0});
  assert.equal(hasQualifiedPower({powerProcessing:{origin:'none'}},p),false);
  assert.equal(hasQualifiedPower({},[point(0,{power:0})]),false);
  assert.equal(hasQualifiedPower(summary,[point(0,{power:0})]),true);
  assert.equal(activityTelemetry(summary,[point(0),point(1)]).descent,null);
});
test('end time requires attributable absolute start and a coherent processed record clock', () => {
  const timeline=qualifiedTimeline([point(0),point(10)]);
  assert.equal(activityEndTime(summary,timeline),null);
  assert.equal(activityEndTime({...summary,profileStartEvidence:{basis:'fit_session',instant:'2026-01-01T00:00:00.000Z'}},timeline),'2026-01-01T00:00:10.000Z');
  assert.equal(activityEndTime({...summary,profileStartEvidence:{basis:'fit_session',instant:'2026-01-02T00:00:00.000Z'}},timeline),null);
});

test('manual summaries retain elapsed duration but do not qualify compatibility points as telemetry', () => {
  const t = activityTelemetry({duration:60,source:'manual'},[point(0,{power:200,cadence:80,altitude:10}),point(1,{power:200,cadence:80,altitude:5})]);
  assert.equal(t.elapsed,60); assert.equal(t.active,null); assert.equal(t.descent,null); assert.equal(t.classified,0);
  assert.equal(t.timeline.intervals.length,0);
});
