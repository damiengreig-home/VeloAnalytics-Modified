import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGitTree, auditIsEmpty, parseTapSummary } from '../scripts/qualify-va-ath-027.mjs';

const sha = 'a'.repeat(40);
const row = path => '100644 blob ' + sha + '\t' + path + '\0';

test('operator runner accepts canonical tracked blob inventory and rejects ambiguous/unsafe entries', () => {
  assert.deepEqual(parseGitTree(row('LICENSE') + row('src/file with spaces.ts')), [
    { path: 'LICENSE', sha },
    { path: 'src/file with spaces.ts', sha },
  ]);
  for (const value of ['', row('../escape'), row('src\\escape'), row('a') + row('A'),
    row('C:/outside'), '120000 blob ' + sha + '\tlink\0']) {
    assert.throws(() => parseGitTree(value));
  }
});

test('audit qualification requires an empty JSON object or array', () => {
  assert.equal(auditIsEmpty('{}'), true);
  assert.equal(auditIsEmpty('[]'), true);
  for (const value of ['null', 'true', '0', '{"advisory":[]}', '[{"severity":"high"}]']) {
    assert.equal(auditIsEmpty(value), false);
  }
  assert.throws(() => auditIsEmpty('registry unreachable'));
});

test('regression receipt requires one complete TAP summary and no skipped cases', () => {
  const tap = '# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  assert.deepEqual(parseTapSummary(tap), { tests:2, pass:2, fail:0, cancelled:0, skipped:0, todo:0 });
  for (const value of [tap.replace('# pass 2','# pass 1'), tap.replace('# fail 0','# fail 1'),
    tap.replace('# skipped 0','# skipped 1'), tap.replace('# todo 0','# todo 1'),
    tap.replace('# cancelled 0','# cancelled 1'), tap+tap, tap.replace('# tests 2\n','')]) {
    assert.throws(() => parseTapSummary(value));
  }
});
