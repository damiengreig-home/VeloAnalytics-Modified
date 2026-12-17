import test from 'node:test';
import assert from 'node:assert/strict';
import { planHistoricalQueue } from '../src/lib/historicalQueue.ts';
const job = (id, status, expiry) => ({ id, status, ...(expiry === undefined ? {} : { lease: { expiresAt: expiry } }) });
test('completed and excluded jobs are not recalculated on reopen', () => {
  assert.deepEqual(planHistoricalQueue([job('a','ready'),job('b','excluded')], 10, false), {kind:'complete'});
  assert.deepEqual(planHistoricalQueue([], 10, false), {kind:'complete'});
});
test('a bounded batch contains only available pending jobs', () => {
  assert.deepEqual(planHistoricalQueue([job('a','ready'),job('b','pending',11),job('c','pending',10),job('d','pending'),job('e','pending')], 10, false, 2), {kind:'process',ids:['c','d']});
});
test('unexpired leases wait and expired leases become eligible', () => {
  const jobs = [job('a','pending',50),job('b','pending',20)];
  assert.deepEqual(planHistoricalQueue(jobs, 10, false), {kind:'wait',until:20});
  assert.deepEqual(planHistoricalQueue(jobs, 20, false), {kind:'process',ids:['b']});
});
test('failed jobs require explicit retry and cannot publish as complete', () => {
  assert.deepEqual(planHistoricalQueue([job('a','failed')], 10, false), {kind:'failed'});
  assert.deepEqual(planHistoricalQueue([job('a','failed')], 10, true), {kind:'process',ids:['a']});
});
