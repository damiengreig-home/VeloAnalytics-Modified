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

test('compact scale evidence retains failure diagnostics without catalogue identities', async () => {
  const { summariseFixture } = await import('../scripts/qualify-va-ath-027.mjs');
  const result=summariseFixture('historical-scale.html?size=1500',JSON.stringify({
    size:1500,status:'fail',reason:'Latency target missed',cleanup:'PASS',
    lookup:{p95Ms:20,maxMs:30},period:{p95Ms:220,maxMs:280},
    latencyTargets:{periodEverySampleAtMost250:false},
    legacy:{sourceReads:1500,revision:{catalogueIdentity:'large'}},unused:'large'
  })).summary;
  assert.equal(result.period.maxMs,280);
  assert.equal(result.latencyTargets.periodEverySampleAtMost250,false);
  assert.equal(result.cleanup,'PASS');
  assert.deepEqual(result.legacy,{sourceReads:1500});
  assert.ok(!Object.hasOwn(result,'unused'));
});

test('continuation rejects changed runtime, fixture and dependency paths', async () => {
  const { validateContinuationChanges } = await import('../scripts/qualify-va-ath-027.mjs');
  assert.doesNotThrow(()=>validateContinuationChanges(['scripts/qualify-va-ath-027.mjs','HANDOFF.md']));
  for(const paths of [[],['src/App.tsx'],['tests/browser/historical-scale.html'],['bun.lock'],['.env.example']])
    assert.throws(()=>validateContinuationChanges(paths));
});

test('continuation requires pinned bytes and complete ordered predecessor evidence', async () => {
  const { continuationEvidence } = await import('../scripts/qualify-va-ath-027.mjs');
  const { createHash } = await import('node:crypto');
  const browser=['historical-schema.html','historical-source-transactions.html','historical-original-cache.html','historical-jobs.html','historical-generations.html','historical-concurrency.html',...['120','500'].flatMap(size=>['historical-scale.html?size='+size,'single-reference-cp-scale.html?size='+size])]
    .map(fixture=>({fixture,status:'pass',output:fixture.includes('scale.html?')?'{"status":"pass"}':'PASS'}));
  const stages=['candidate-inventory','toolchain','bun-audit','frozen-install','dependency-diagnostics','node-regression','typescript','production-build','production-http','preservation'].map(name=>({name,status:'pass'}));
  Object.assign(stages[9],{checkout:'pass',trackedSnapshot:288});
  const receipt={workPackage:'VA-ATH-027',revision:'3ca482ecfa91409e4004eff63fcce12d07f677d3',status:'fail',stage:'browser historical-scale.html?size=1500',desktop:null,node:'v24.23.0',bun:'1.4.5',edge:'Edg/159.0.4402.55',stages,browser};
  const encode=value=>Buffer.from(JSON.stringify(value));
  const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
  const raw=encode(receipt);
  assert.throws(()=>continuationEvidence(raw),'production digest must refuse synthetic receipt');
  const prior=continuationEvidence(raw,digest(raw));
  assert.equal(prior.browser.length,10);
  assert.ok(prior.browser.every(row=>row.provenance==='prior-revision'&&row.revision===receipt.revision));
  for(const variant of [
    {...receipt,browser:browser.slice(1)},
    {...receipt,browser:[...browser.slice(0,9),{...browser[9],status:'fail'}]},
    {...receipt,stages:stages.slice(0,9)},
    {...receipt,cleanupFailures:[{}]},
    {...receipt,edge:'different'},
    {...receipt,revision:'a'.repeat(40)}
  ]){const bytes=encode(variant);assert.throws(()=>continuationEvidence(bytes,digest(bytes)));}
  assert.throws(()=>continuationEvidence(encode({...receipt,stage:'other'}),digest(raw)));
});

test('D8-F04 desktop interruption requires both archived source receipts and a still-stale catalogue', async () => {
  const { verifyInterruptedCatalogue } = await import('../scripts/qualify-va-ath-027.mjs');
  const before=[{id:'equivalent',version:1,identity:'old-a'},{id:'conflicting',version:1,identity:'old-b'}];
  const report={epoch:3,before,catalogue:structuredClone(before),
    sources:[{id:'equivalent',version:2,previousVersion:1,targetKey:'target-a',method:'equivalent_applied_inputs'},
      {id:'conflicting',version:2,previousVersion:1,targetKey:'target-b',method:'recalculated'}]};
  assert.equal(verifyInterruptedCatalogue(report),3);
  for (const altered of [
    {...report,catalogue:[{...before[0],version:2},before[1]]},
    {...report,catalogue:[{...before[0],identity:'changed'},before[1]]},
    {...report,sources:[{...report.sources[0],previousVersion:2},report.sources[1]]},
    {...report,sources:[report.sources[0]]}, {...report,epoch:0},
  ]) assert.throws(()=>verifyInterruptedCatalogue(altered),/Interrupted catalogue/);
});

test('recovery-only guard refuses runtime, dependency, existing fixture and build changes', async()=>{
  const {validateRecoveryChanges}=await import('../scripts/qualify-va-ath-027.mjs');
  assert.doesNotThrow(()=>validateRecoveryChanges(['tests/browser/single-reference-cp-recovery.html','HANDOFF.md','scripts/qualify-va-ath-027.mjs']));
  for(const path of ['src/services/sourceRecovery.ts','bun.lock','package.json','vite.config.ts','tests/browser/single-reference-cp-desktop.html']){
    assert.throws(()=>validateRecoveryChanges(['HANDOFF.md',path]),/Recovery-only refused/);
  }
  assert.throws(()=>validateRecoveryChanges([]),/Recovery-only refused/);
});

test('recovery-only prior receipt requires full previously executed qualification and exact digest',async()=>{
  const {recoveryEvidence}=await import('../scripts/qualify-va-ath-027.mjs');
  const {createHash}=await import('node:crypto');
  const revision='afc44ae3dc27656cb08500c8988facc3b7a2bf1a';
  const stages=['candidate-inventory','toolchain','bun-audit','frozen-install','dependency-diagnostics','node-regression','typescript','production-build','production-http','preservation'].map(name=>({name,status:'pass'}));
  Object.assign(stages[0],{tracked:290});
  Object.assign(stages[5],{tests:275,pass:275,fail:0});
  Object.assign(stages[9],{checkout:'pass',trackedSnapshot:290});
  const fixtures=['historical-schema.html','historical-source-transactions.html','historical-original-cache.html','historical-jobs.html','historical-generations.html','historical-concurrency.html',...['120','500','1500'].flatMap(size=>['historical-scale.html?size='+size,'single-reference-cp-scale.html?size='+size])];
  const prior={workPackage:'VA-ATH-027',revision,status:'pass',node:'v24.23.0',bun:'1.4.5',edge:'Edg/159.0.4402.55',stages,
    browser:fixtures.map(fixture=>({fixture,status:'pass',revision,provenance:'executed'})),
    desktop:{status:'pass',checks:['Reload and retry without duplicate source replacement']}};
  const evidence=value=>{const bytes=Buffer.from(JSON.stringify(value));return [bytes,createHash('sha256').update(bytes).digest('hex')];};
  assert.equal(recoveryEvidence(...evidence(prior)).priorBrowserFixtures,12);
  assert.throws(()=>recoveryEvidence(evidence(prior)[0]),/digest mismatch/);
  assert.throws(()=>recoveryEvidence(...evidence({...prior,browser:prior.browser.slice(0,-1)})),/incomplete or ineligible/);
  assert.throws(()=>recoveryEvidence(...evidence({...prior,desktop:{status:'pass',checks:[]}})),/incomplete or ineligible/);
});

test('production startup qualification requires marker-free schema 4, legacy custody and stable reopen', async()=>{
  const {productionStartup}=await import('../scripts/qualify-va-ath-027.mjs');
  const base='http://127.0.0.1:45678';
  const report=legacy=>({raw:JSON.stringify({schemaVersion:4,records:[],fallbacks:legacy?{cp:{value:180},manualWPrime:{value:15000},cpMode:{value:'manual'}}:{cp:{value:250}},retiredCriticalPower:{fallbacks:legacy?{manualCP:{value:200}}:{}}}),reference:true,override:false,marker:null,legacyCP:legacy?'180':null,legacyOverride:legacy?'200':null});
  function browser(first,reopened=first){
    const calls=[];let reads=0;
    return {calls,call:async(method,args)=>{calls.push([method,args]);return method==='Page.addScriptToEvaluateOnNewDocument'?{identifier:'seed'}:{};},
      evaluate:async expression=>expression.startsWith('location.href')?true:(reads++===0?first:reopened)};
  }
  const fresh=browser(report(false));
  assert.equal((await productionStartup(fresh,base,false)).archivedOverride,null);
  assert.ok(!fresh.calls.some(([method])=>method==='Page.addScriptToEvaluateOnNewDocument'));
  const migrated=browser(report(true));
  assert.equal((await productionStartup(migrated,base,true)).archivedOverride,200);
  assert.ok(migrated.calls.some(([method,args])=>method==='Page.addScriptToEvaluateOnNewDocument'&&args.source.includes(base)&&args.source.includes('localStorage.length!==0')));
  assert.ok(migrated.calls.some(([method,args])=>method==='Page.removeScriptToEvaluateOnNewDocument'&&args.identifier==='seed'));
  await assert.rejects(()=>productionStartup(browser({...report(false),marker:'ready'}),base,false),/schema 4/);
  await assert.rejects(()=>productionStartup(browser({...report(true),legacyOverride:'190'}),base,true),/legacy reference/);
  await assert.rejects(()=>productionStartup(browser(report(true),{...report(true),raw:'changed'}),base,true),/changed on reopen/);
});

test('activation runner refuses predecessor-only execution options before touching a checkout', async()=>{
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const runner=fileURLToPath(new URL('../scripts/qualify-va-ath-027.mjs',import.meta.url));
  for(const mode of ['--continue','--recovery-only']){
    const result=spawnSync(process.execPath,[runner,'a'.repeat(40),mode],{encoding:'utf8'});
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/Activation requires fresh full exact-head qualification/);
  }
});
