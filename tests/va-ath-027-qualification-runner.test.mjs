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

test('raw blob materialisation preserves LF and binary bytes despite checkout conversion settings', async () => {
  const { materialiseGitBlobs } = await import('../scripts/qualify-va-ath-027.mjs');
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, mkdirSync, readFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const root = mkdtempSync(join(tmpdir(),'va-ath-027-raw-blob-test-'));
  try {
    const objects=join(root,'objects'), output=join(root,'output');
    mkdirSync(objects);mkdirSync(output);
    const git=(args,input)=> {
      const ret=spawnSync('git',args,{cwd:objects,input,shell:false});
      assert.equal(ret.status,0,ret.stderr?.toString());
      return ret.stdout;
    };
    git(['init','--bare']);
    git(['config','core.autocrlf','true']);
    const text=Buffer.from('first\nsecond\n');
    const binary=Buffer.from([0,13,10,255,10,128,0]);
    const empty=Buffer.alloc(0);
    const data=[['.env.example',text],['icons/test.bin',binary],['empty',empty]];
    const rows=data.map(([path,bytes])=>({path,sha:git(['hash-object','-w','--stdin'],bytes).toString().trim()}));
    assert.equal(materialiseGitBlobs(rows,objects,output),3);
    for(const [path,bytes] of data)assert.deepEqual(readFileSync(join(output,path)),bytes);
    assert.throws(()=>materialiseGitBlobs(rows,objects,output),'existing output must not be overwritten');
    for(const [path,bytes] of data)assert.deepEqual(readFileSync(join(output,path)),bytes);
  } finally { rmSync(root,{recursive:true,force:true}); }
});

test('raw blob batch parser rejects truncation, non-blob and incorrect content', async () => {
  const { parseGitBlobBatch } = await import('../scripts/qualify-va-ath-027.mjs');
  const { createHash } = await import('node:crypto');
  const bytes=Buffer.from('line\n');
  const sha=createHash('sha1').update(Buffer.from('blob 5\0')).update(bytes).digest('hex');
  const rows=[{path:'.env.example',sha}];
  const valid=Buffer.concat([Buffer.from(sha+' blob 5\n'),bytes,Buffer.from('\n')]);
  assert.deepEqual(parseGitBlobBatch(rows,valid),[bytes]);
  for(const raw of [
    valid.subarray(0,-1),Buffer.concat([valid,Buffer.from('x')]),
    Buffer.concat([Buffer.from(sha+' tree 5\n'),bytes,Buffer.from('\n')]),
    Buffer.concat([Buffer.from(sha+' blob 5\n'),Buffer.from('evil\n\n')]),
    Buffer.from(sha+' missing\n')
  ])assert.throws(()=>parseGitBlobBatch(rows,raw));
});
