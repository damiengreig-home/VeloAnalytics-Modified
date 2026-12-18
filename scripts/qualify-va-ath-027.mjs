/**
 * Owner-local exact-head synthetic web qualification. No worktree, release,
 * native build, private browser profile, CI, or dependency-resolution changes.
 * Run from the authorised existing checkout with approved Node/Bun.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const branch = 'feature/va-ath-027-single-reference-critical-power';
const repository = 'damiengreig-home/VeloAnalytics-Modified';
const protectedBlobs = {
  LICENSE: '7d137182ad888f52f0d97a4c689ba22fb54774bb',
  'bun.lock': '7e4533a82aa4b52cf7c76480d2a4ce955d1e7e72',
  'native-macos/src-tauri-templates/Cargo.lock': '92d5f14c142686885f7a7ebe772dc0b27f7214ee',
  '.github/workflows/release.yml': 'c357b807e7f9196586e4ed5c018b9511d6156eb7',
};
const predecessor = '3ca482ecfa91409e4004eff63fcce12d07f677d3';
const predecessorDigest = 'fc986a86d4dea65ab18a1b82c97b480ffb57e75a45ba1c0d9bd5110cb3bb12f4';
// const continuationPaths = new Set(['scripts/qualify-va-ath-027.mjs','tests/va-ath-027-qualification-runner.test.mjs','HANDOFF.md','docs/WORK-PACKAGES.md','CHANGES.md']);
const continuationPaths = new Set(['scripts/qualify-va-ath-027.mjs','tests/va-ath-027-qualification-runner.test.mjs','HANDOFF.md','CHANGES.md']);
const recoveryPredecessor='afc44ae3dc27656cb08500c8988facc3b7a2bf1a';
const recoveryDigest='847b47518923c621fe1a0c8e331d7e907dab0dbc6929273334c25b580a924fb8';
// const recoveryPaths=new Set(['scripts/qualify-va-ath-027.mjs','tests/va-ath-027-qualification-runner.test.mjs',
//   'tests/va-ath-027-recovery-fit.test.mjs','tests/browser/synthetic-recovery-fit.mjs','tests/browser/single-reference-cp-recovery.html',
//   'HANDOFF.md','docs/WORK-PACKAGES.md','docs/DECISIONS.md','CHANGES.md']);
const recoveryPaths=new Set(['scripts/qualify-va-ath-027.mjs','tests/va-ath-027-qualification-runner.test.mjs',
  'tests/va-ath-027-recovery-fit.test.mjs','tests/browser/synthetic-recovery-fit.mjs','tests/browser/single-reference-cp-recovery.html',
  'HANDOFF.md','docs/DECISIONS.md','CHANGES.md']);
const fixtures = ['historical-schema.html','historical-source-transactions.html','historical-original-cache.html','historical-jobs.html','historical-generations.html','historical-concurrency.html',...['120','500','1500'].flatMap(size=>['historical-scale.html?size='+size,'single-reference-cp-scale.html?size='+size])];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const blobIdentity = bytes => createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
const check = (condition, message) => { if (!condition) throw new Error(message); };

// Historical receipt audit helpers only. The activation entry point refuses
// predecessor reuse and always executes every gate at the current head.
export function continuationEvidence(bytes, digest=predecessorDigest) {
  check(Buffer.isBuffer(bytes)&&hash(bytes)===digest,'Prior receipt digest mismatch');
  const prior=JSON.parse(bytes.toString('utf8'));
  check(prior.workPackage==='VA-ATH-027'&&prior.revision===predecessor&&prior.status==='fail'&&
    prior.stage==='browser historical-scale.html?size=1500'&&prior.desktop===null&&
    prior.node==='v24.23.0'&&prior.bun==='1.4.5'&&prior.edge==='Edg/159.0.4402.55'&&
    !prior.preservationFailure&&!prior.cleanupFailures?.length,'Prior receipt is not eligible');
  const required=['candidate-inventory','toolchain','bun-audit','frozen-install','dependency-diagnostics','node-regression','typescript','production-build','production-http','preservation'];
  check(prior.stages?.length===required.length&&required.every((name,i)=>prior.stages[i]?.name===name&&prior.stages[i]?.status==='pass'),'Prior qualification stages incomplete');
  check(prior.stages[9].checkout==='pass'&&prior.stages[9].trackedSnapshot===288,'Prior preservation missing');
  check(prior.browser?.length===10&&prior.browser.every((row,i)=>row.fixture===fixtures[i]&&row.status==='pass'&&typeof row.output==='string'),'Prior fixture sequence incomplete');
  return {revision:prior.revision,startedAt:prior.startedAt,finishedAt:prior.finishedAt,edge:prior.edge,
    browser:prior.browser.map(row=>({fixture:row.fixture,status:'pass',provenance:'prior-revision',revision:prior.revision,...summariseFixture(row.fixture,row.output)}))};
}

export function validateContinuationChanges(paths) {
  check(paths.length>0&&paths.every(path=>continuationPaths.has(path)),'Continuation refused: application, fixture or dependency changes');
}

export function validateRecoveryChanges(paths){
  check(paths.length>0&&paths.every(path=>recoveryPaths.has(path)),'Recovery-only refused: runtime, existing fixture or dependency changes');
}
export function recoveryEvidence(bytes,digest=recoveryDigest){
  check(Buffer.isBuffer(bytes)&&hash(bytes)===digest,'Recovery predecessor receipt digest mismatch');
  const prior=JSON.parse(bytes.toString('utf8'));
  const stages=['candidate-inventory','toolchain','bun-audit','frozen-install','dependency-diagnostics','node-regression','typescript','production-build','production-http','preservation'];
  check(prior.workPackage==='VA-ATH-027'&&prior.revision===recoveryPredecessor&&prior.status==='pass'&&
    prior.node==='v24.23.0'&&prior.bun==='1.4.5'&&prior.edge==='Edg/159.0.4402.55'&&
    !prior.preservationFailure&&!prior.cleanupFailures?.length&&
    prior.stages?.length===stages.length&&stages.every((name,i)=>prior.stages[i]?.name===name&&prior.stages[i]?.status==='pass')&&
    prior.stages[0].tracked===290&&prior.stages[5].pass===275&&prior.stages[5].tests===275&&prior.stages[5].fail===0&&
    prior.stages[9].checkout==='pass'&&prior.stages[9].trackedSnapshot===290&&
    prior.browser?.length===fixtures.length&&prior.browser.every((row,i)=>row.fixture===fixtures[i]&&row.status==='pass'&&row.revision===prior.revision&&row.provenance==='executed')&&
    prior.desktop?.status==='pass'&&prior.desktop.checks?.includes('Reload and retry without duplicate source replacement'),
    'Recovery predecessor qualification is incomplete or ineligible');
  return {revision:prior.revision,sha256:digest,edge:prior.edge,startedAt:prior.startedAt,finishedAt:prior.finishedAt,
    priorNodeCases:prior.stages[5].pass,priorBrowserFixtures:prior.browser.length};
}

export function summariseFixture(file, raw) {
  if(!file.includes('scale.html?'))return {summary:raw.slice(0,2000)};
  const data=JSON.parse(raw);
  const summary={};
  for(const key of ['size','status','stage','reason','cleanup','points','observations','equivalent','recalculated','calculatorCalls','guardRejections','checks','lookup','period','latencyTargets','queries','eventLoopLag','transitionMs']) {
    if(Object.hasOwn(data,key))summary[key]=data[key];
  }
  for(const key of ['backfill','legacy','requalified','reopened','reopen','append']) {
    if(data[key])summary[key]=Object.fromEntries(Object.entries(data[key]).filter(([name])=>
      ['sourceReads','sourceReadRequests','calculations','curveCalculations','reuses','curveReuses','jobs','elapsedMs'].includes(name)));
  }
  return {summary};
}

export function parseGitTree(raw) {
  const rows = raw.split('\0').filter(Boolean).map(item => {
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/s.exec(item);
    check(match && !match[3].split('/').some(part => !part || part === '.' || part === '..') &&
      !/[\\:\x00-\x1f]/.test(match[3]), 'Unexpected tracked tree entry');
    return { path: match[3], sha: match[2] };
  });
  check(rows.length > 0 && new Set(rows.map(row => row.path.toLowerCase())).size === rows.length, 'Empty or ambiguous tree');
  return rows;
}

/** Decode raw git cat-file --batch output without text or newline conversion.
 * Verify the complete response before any candidate files are materialised. */
export function parseGitBlobBatch(rows, raw) {
  check(Buffer.isBuffer(raw), 'Expected binary Git blob response');
  let offset=0;
  const payloads=rows.map(row=>{
    const end=raw.indexOf(10,offset);
    check(end!==-1 && end-offset<=128,'Missing Git blob header: '+row.path);
    const match=/^([0-9a-f]{40}) blob ([0-9]+)$/.exec(raw.subarray(offset,end).toString('ascii'));
    check(match&&match[1]===row.sha,'Unexpected Git blob identity/type: '+row.path);
    const length=Number(match[2]), start=end+1, stop=start+length;
    check(Number.isSafeInteger(length)&&length>=0&&stop<raw.length&&raw[stop]===10,'Truncated Git blob payload: '+row.path);
    const bytes=raw.subarray(start,stop);
    check(blobIdentity(bytes)===row.sha,'Git blob content mismatch: '+row.path);
    offset=stop+1;
    return bytes;
  });
  check(offset===raw.length,'Unexpected trailing Git blob response');
  return payloads;
}

/** Read committed object bytes, never working-tree or git archive bytes. Git
 * archive may apply checkout conversion (including core.autocrlf). */
export function materialiseGitBlobs(rows, sourceRoot, snapshotRoot) {
  check(readdirSync(snapshotRoot).length===0,'Candidate snapshot must be empty');
  // Revalidate externally supplied inventory before constructing filesystem paths.
  parseGitTree(rows.map(row=>'100644 blob '+row.sha+'\t'+row.path+'\0').join(''));
  const result=spawnSync('git',['cat-file','--batch'],{
    cwd:sourceRoot,input:rows.map(row=>row.sha+'\n').join(''),shell:false,
    timeout:120000,maxBuffer:32*1024*1024,env:safeEnvironment()
  });
  check(!result.error&&result.status===0,'Raw committed blob extraction failed');
  const bytes=parseGitBlobBatch(rows,result.stdout);
  for(let i=0;i<rows.length;i++){
    const file=join(snapshotRoot,rows[i].path);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,bytes[i],{flag:'wx'});
  }
  return verifySnapshot(rows,snapshotRoot);
}

export function auditIsEmpty(raw) {
  const report = JSON.parse(raw);
  return Array.isArray(report) ? report.length === 0 : report !== null && typeof report === 'object' && Object.keys(report).length === 0;
}

export function parseTapSummary(raw) {
  const counts = {};
  for (const key of ['tests','pass','fail','cancelled','skipped','todo']) {
    const matches = [...raw.matchAll(new RegExp('^# '+key+' (\\d+)\\s*$', 'gm'))];
    check(matches.length === 1, 'Missing or ambiguous TAP '+key+' total');
    counts[key] = Number(matches[0][1]);
  }
  check(counts.tests > 0 && counts.tests === counts.pass && !counts.fail && !counts.cancelled && !counts.skipped && !counts.todo, 'Regression suite not fully passing');
  return counts;
}

function safeEnvironment(extra = {}) {
  const allowed = new Set(['PATH','PATHEXT','SYSTEMROOT','WINDIR','SYSTEMDRIVE','COMSPEC','TEMP','TMP','TMPDIR','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)','PROGRAMW6432','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE','LANG','LC_ALL','OS']);
  return { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.has(key.toUpperCase()))), CI:'true', NO_COLOR:'1', ...extra };
}
function git(args, cwd) {
  const result=spawnSync('git',args,{cwd,encoding:'utf8',shell:false,timeout:120000,maxBuffer:16*1024*1024,env:safeEnvironment()});
  check(!result.error&&result.status===0,'Git preflight failed: '+args[0]);
  return result.stdout;
}
function checkout(head, root) {
  check(git(['rev-parse','--show-toplevel'],root).trim().replaceAll('\\','/').toLowerCase()===root.replaceAll('\\','/').toLowerCase(),'Run from repository root');
  check(git(['branch','--show-current'],root).trim()===branch,'Wrong feature branch');
  check(git(['rev-parse','--abbrev-ref','--symbolic-full-name','@{upstream}'],root).trim()==='origin/'+branch,'Wrong upstream');
  const remote=git(['remote','get-url','origin'],root).trim().replace(/\.git$/,'').replace(/\/$/,'');
  check(['https://github.com/'+repository,'git@github.com:'+repository,'ssh://git@github.com/'+repository].includes(remote),'Wrong repository remote');
  check(git(['rev-parse','HEAD'],root).trim()===head,'HEAD does not match pinned candidate');
  check(git(['status','--porcelain=v1','--untracked-files=all'],root)==='','Working tree is not clean');
}
function verifySnapshot(rows, root) {
  for(const row of rows){
    const file=join(root,row.path);
    check(existsSync(file)&&statSync(file).isFile()&&blobIdentity(readFileSync(file))===row.sha,'Tracked snapshot identity mismatch: '+row.path);
  }
  return rows.length;
}
function browserPath(override) {
  const choices=override?[resolve(override)]:[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA]
    .filter(Boolean).map(path=>join(path,'Microsoft','Edge','Application','msedge.exe'));
  const selected=choices.find(path=>existsSync(path)&&statSync(path).isFile()&&basename(path).toLowerCase()==='msedge.exe');
  check(selected,'Edge not found; provide a verified --edge=<absolute executable> override');
  return selected;
}
async function availablePort(){
  const listener=createServer();
  await new Promise((res,rej)=>{listener.once('error',rej);listener.listen(0,'127.0.0.1',res);});
  const port=listener.address().port;
  await new Promise((res,rej)=>listener.close(error=>error?rej(error):res()));
  return port;
}
async function until(fn, timeout, stage){
  const end=Date.now()+timeout;
  while(Date.now()<end){const result=await fn();if(result)return result;await sleep(500);}
  throw new Error(stage+' timed out');
}
async function stop(child){
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  child.kill();
  await Promise.race([new Promise(res=>{if(child.exitCode!==null||child.signalCode!==null)res();else child.once('exit',res);}),sleep(10000)]);
  check(child.exitCode!==null||child.signalCode!==null,'Owned child process did not terminate');
}
function launch(executable,args,cwd,env,logfile){
  const fd=openSync(logfile,'wx');
  try{
    const child=spawn(executable,args,{cwd,env,windowsHide:true,shell:false,stdio:['ignore',fd,fd]});
    child.on('error',error=>{child.launchError=error;});
    return child;
  }finally{closeSync(fd);}
}
async function server(vite,root,logs,mode){
  const port=await availablePort(), base='http://127.0.0.1:'+port;
  const log=join(logs,mode+'-server.log');
  const child=launch(process.execPath,[vite,...(mode==='preview'?['preview']:[]),'--host','127.0.0.1','--port',String(port),'--strictPort'],root,
    safeEnvironment(),log);
  try{
    await until(async()=>{check(!child.launchError&&child.exitCode===null,'Vite '+mode+' stopped');try{return readFileSync(log,'utf8').includes(base)&& (await fetch(base+'/',{signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}},60000,'Vite '+mode);
  }catch(error){await stop(child);throw error;}
  return {child,base};
}
async function connectCdp(url){
  check(/^ws:\/\/127\.0\.0\.1:\d+\/devtools\/page\//.test(url),'Non-loopback or invalid DevTools target');
  const ws=new WebSocket(url), pending=new Map();let nextId=0;
  await new Promise((res,rej)=>{const timer=setTimeout(()=>rej(new Error('CDP connection timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(timer);res();},{once:true});ws.addEventListener('error',()=>{clearTimeout(timer);rej(new Error('CDP connection failed'));},{once:true});});
  ws.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    const item=pending.get(message.id);if(!item)return;
    pending.delete(message.id);clearTimeout(item.timer);message.error?item.reject(new Error('CDP command failed: '+item.method)):item.resolve(message.result);
  });
  ws.addEventListener('close',()=>{for(const item of pending.values()){clearTimeout(item.timer);item.reject(new Error('CDP disconnected'));}pending.clear();});
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP command timed out: '+method));},30000);
    pending.set(id,{method,resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>{
    const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    check(!result.exceptionDetails,'Browser evaluation failed');
    return result.result?.value;
  };
  return {call,evaluate,close:()=>ws.close()};
}
async function openBrowser(edge,root,logs,label){
  const profile=join(root,label+'-profile');mkdirSync(profile);
  const child=launch(edge,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-popup-blocking',
    '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,
    '--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=127.0.0.1','about:blank'],root,safeEnvironment(),join(logs,label+'-browser.log'));
  try{
    const endpoint=await until(()=>{
      check(!child.launchError&&child.exitCode===null,'Isolated Edge process stopped');
      const file=join(profile,'DevToolsActivePort');if(!existsSync(file))return null;
      const [port]=readFileSync(file,'utf8').trim().split(/\r?\n/);return /^\d+$/.test(port)?'http://127.0.0.1:'+port:null;
    },30000,'Edge debugging endpoint');
    const list=await (await fetch(endpoint+'/json/list',{signal:AbortSignal.timeout(5000)})).json();
    const page=list.find(target=>target.type==='page'&&target.url==='about:blank');
    check(page,'Isolated browser page not found');
    const cdp=await connectCdp(page.webSocketDebuggerUrl);
    const version=await (await fetch(endpoint+'/json/version',{signal:AbortSignal.timeout(5000)})).json();
    await cdp.call('Page.enable');await cdp.call('Runtime.enable');
    return {child,cdp,version:version.Browser};
  }catch(error){await stop(child);throw error;}
}
async function closeBrowser(browser){
  if(!browser)return;
  try{await browser.cdp.call('Browser.close');}catch{/* CDP may disconnect as the browser closes. */}
  browser.cdp.close();
  await stop(browser.child);
}
async function navigate(cdp,url){
  const result=await cdp.call('Page.navigate',{url});check(!result.errorText,'Browser navigation failed');
  await until(async()=>{try{return await cdp.evaluate('location.href === '+JSON.stringify(url)+' && document.readyState !== "loading"');}catch{return false;}},30000,'Page navigation');
}
export async function productionStartup(cdp,base,legacy){
  const appUrl=base+'/?page=athlete';
  let seed;
  if(legacy){
    // Only the runner's newly allocated browser profile and exact loopback
    // origin receive these deterministic synthetic legacy settings.
    seed=await cdp.call('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
      if(location.origin!==${JSON.stringify(base)}||localStorage.length!==0)return;
      localStorage.setItem('veloanalytics_cp','180');
      localStorage.setItem('veloanalytics_manual_cp','200');
      localStorage.setItem('veloanalytics_cp_mode','manual');
      localStorage.setItem('veloanalytics_manual_wprime','15000');
    })()`});
  }
  await navigate(cdp,appUrl);
  if(seed)await cdp.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier});
  const read=()=>cdp.evaluate(`(()=>{const table=document.querySelector('table[aria-label="Effective parameters"]');
    const raw=localStorage.getItem('veloanalytics_athlete_profile');if(!table||!raw)return null;
    return {raw,reference:/Reference critical power/i.test(table.innerText),
      override:/Manual CP override/i.test(table.innerText),marker:localStorage.getItem('va-ath-027-synthetic-desktop'),
      legacyCP:localStorage.getItem('veloanalytics_cp'),legacyOverride:localStorage.getItem('veloanalytics_manual_cp')};})()`);
  const first=await until(read,60000,'Ordinary production Athlete startup');
  const profile=JSON.parse(first.raw);
  check(first.reference&&!first.override&&first.marker===null&&profile.schemaVersion===4&&profile.retiredCriticalPower&&
    !profile.records.some(r=>r.kind==='manualCP')&&!Object.hasOwn(profile.fallbacks,'manualCP'),'Ordinary startup did not activate reference-only schema 4');
  if(legacy)check(first.legacyCP==='180'&&first.legacyOverride==='200'&&profile.fallbacks.cp?.value===180&&
    profile.retiredCriticalPower.fallbacks.manualCP?.value===200&&profile.fallbacks.manualWPrime?.value===15000&&
    profile.fallbacks.cpMode?.value==='manual','Ordinary startup failed legacy reference/archive preservation');
  else check(first.legacyCP===null&&first.legacyOverride===null&&!Object.hasOwn(profile.retiredCriticalPower.fallbacks,'manualCP'),'Fresh startup invented a legacy override');
  await navigate(cdp,appUrl);
  const reopened=await until(read,60000,'Ordinary production Athlete reopen');
  check(JSON.stringify(first)===JSON.stringify(reopened),'Ordinary startup changed on reopen');
  return {status:'pass',seed:legacy?'legacy-scalars':'empty',schema:profile.schemaVersion,syntheticMarker:false,referenceOnly:true,
    archivedOverride:profile.retiredCriticalPower.fallbacks.manualCP?.value??null,reopenUnchanged:true};
}
async function fixture(cdp,base,file,timeout){
  await navigate(cdp,base+'/tests/browser/'+file);
  const result=await until(async()=>{
    const value=await cdp.evaluate('(()=>{const e=document.getElementById("result");return e?{status:e.dataset.status,text:e.textContent}:null})()');
    return value&&['pass','fail'].includes(value.status)?value:null;
  },timeout,file);
  return result;
}
/** Verify a partial source commit, not a successful catalogue refresh. */
export function verifyInterruptedCatalogue(report) {
  check(report && Number.isSafeInteger(report.epoch) && report.epoch > 0 &&
    Array.isArray(report.before) && report.before.length === 2 &&
    Array.isArray(report.catalogue) && report.catalogue.length === 2 &&
    report.before.every(row => typeof row.identity === 'string' && row.version !== 2 &&
      report.catalogue.filter(next => next.id === row.id && next.identity === row.identity && next.version !== 2).length === 1) &&
    report.before.some(row => row.id === 'equivalent') && report.before.some(row => row.id === 'conflicting') &&
    Array.isArray(report.sources) && report.sources.length === 2 &&
    report.sources.every(row => row.version === 2 && row.previousVersion === 1 &&
      typeof row.targetKey === 'string' && row.targetKey.length > 0) &&
    report.sources.some(row => row.id === 'equivalent' && row.method === 'equivalent_applied_inputs') &&
    report.sources.some(row => row.id === 'conflicting' && row.method === 'recalculated'),
    'Interrupted catalogue did not preserve the committed source receipts and stale catalogue');
  return report.epoch;
}
async function desktopInterruptedCatalogue(cdp,base){
  // Fail only writes to the synthetic catalogue; source IndexedDB transactions remain real.
  const before=await cdp.evaluate(`(()=>{if(location.hostname!=='127.0.0.1'||localStorage.getItem('va-ath-027-synthetic-desktop')!=='ready')return false;const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(this===localStorage&&key==='veloanalytics_history')throw new DOMException('Synthetic catalogue quota failure','QuotaExceededError');return original.call(this,key,value);};return JSON.parse(localStorage.getItem('veloanalytics_history')||'[]').map(r=>({id:r.id,identity:r.profileInputIdentity,version:JSON.parse(r.profileInputIdentity)[0]}));})()`);
  check(Array.isArray(before)&&before.length===2,'Synthetic catalogue failure injection refused');
  const clickRefresh=async()=>until(()=>cdp.evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("Refresh All")&&!b.disabled);if(!b)return false;b.click();return true})()'),60000,'Activity Refresh All');
  await clickRefresh();
  await until(()=>cdp.evaluate(`[...document.querySelectorAll('[role="status"]')].some(e=>e.textContent.includes('2/2 processed · 0 qualified · 2 blocked')&&e.textContent.includes('catalogue persistence could not be verified'))`),180000,'Injected catalogue failure report');
  const report=await cdp.evaluate(`(async()=>{const catalogue=JSON.parse(localStorage.getItem('veloanalytics_history')||'[]').map(r=>({id:r.id,identity:r.profileInputIdentity,version:JSON.parse(r.profileInputIdentity)[0]}));if(!(await indexedDB.databases()).some(d=>d.name==='VeloAnalyticsDB'))return null;return await new Promise(resolve=>{const open=indexedDB.open('VeloAnalyticsDB');open.onerror=()=>resolve(null);open.onsuccess=()=>{const db=open.result;const tx=db.transaction(['activities','historicalMetricState'],'readonly'),rows=tx.objectStore('activities').getAll(),state=tx.objectStore('historicalMetricState').get('historical-curves');tx.oncomplete=()=>{db.close();resolve({catalogue,epoch:state.result?.sourceEpoch,sources:rows.result.map(({id,data})=>({id,version:data.fullSummary.profileSnapshot?.schemaVersion,previousVersion:data.fullSummary.retiredReferenceCPReceipt?.previous.schemaVersion,targetKey:data.fullSummary.retiredReferenceCPReceipt?.targetKey,method:data.fullSummary.retiredReferenceCPReceipt?.method}))});};tx.onabort=()=>{db.close();resolve(null);};};});})()`);
  const epoch=verifyInterruptedCatalogue(report&&{...report,before});
  // A real cross-document reload removes the injected failure. Retry the stale
  // catalogue against the existing committed source, not another replacement.
  await navigate(cdp,base+'/?page=athlete');
  await until(()=>cdp.evaluate(`Boolean(document.querySelector('table[aria-label="Effective parameters"]'))`),60000,'Athlete after failed refresh');
  await navigate(cdp,base+'/?page=activity');
  await clickRefresh();
  return epoch;
}

async function desktop(cdp,base){
  const fixtureUrl=base+'/tests/browser/single-reference-cp-desktop.html?synthetic=va-ath-027';
  const appUrl=base+'/?page=athlete';
  await navigate(cdp,fixtureUrl);
  await until(async()=>{const state=await cdp.evaluate('({failed:document.getElementById("result")?.dataset.status==="failed",ready:Boolean(document.getElementById("app")&&!document.getElementById("app").hidden)})');check(!state?.failed,'Desktop seed failed');return state?.ready;},120000,'Desktop seed');
  await navigate(cdp,appUrl);
  const tables=await until(()=>cdp.evaluate('(()=>{const a=document.querySelector(\'table[aria-label="Effective parameters"]\'),h=document.querySelector(\'table[aria-label="Parameter History"]\');return a&&h?{a:a.innerText,h:h.innerText}:null})()'),60000,'Athlete tables');
  check(/Reference critical power/i.test(tables.a)&&/Reference critical power/i.test(tables.h)&&!/Manual CP override/i.test(tables.a+' '+tables.h),'Retired override visible or reference missing');
  await navigate(cdp,base+'/?page=activity');
  const interruptedEpoch=await desktopInterruptedCatalogue(cdp,base);
  // Read only the already seeded synthetic DB; never open an unverified origin.
  const settled=()=>cdp.evaluate(`(async()=>{const raw=JSON.parse(localStorage.getItem("veloanalytics_history")||"[]");if(raw.length!==2||raw.some(r=>!r.profileInputIdentity||JSON.parse(r.profileInputIdentity)[0]!==2))return null;const inventory=await indexedDB.databases();if(!inventory.some(d=>d.name==="VeloAnalyticsDB"))return null;return await new Promise(resolve=>{const open=indexedDB.open("VeloAnalyticsDB");open.onerror=()=>resolve(null);open.onsuccess=()=>{const db=open.result;const tx=db.transaction("historicalMetricState","readonly"),r=tx.objectStore("historicalMetricState").get("historical-curves");tx.oncomplete=()=>{db.close();const s=r.result;resolve(s?.status==="ready"&&s.published?.sourceEpoch===s.sourceEpoch&&s.coverage?.ready===2&&s.coverage?.total===2?{epoch:s.sourceEpoch,generation:s.published.id}:null);};tx.onabort=()=>{db.close();resolve(null);};};});})()`);
  const first=await until(settled,180000,'Desktop receipt and publication');
  check(first.epoch===interruptedEpoch,'Catalogue retry replaced an already committed source receipt');
  await navigate(cdp,fixtureUrl);
  await until(()=>cdp.evaluate('(()=>{const button=document.getElementById("inspect");if(!button||button.disabled)return false;button.click();return true;})()'),30000,'Desktop inspection control');
  await until(async()=>{const state=await cdp.evaluate('document.getElementById("result").dataset.status');check(state!=='failed','Desktop source/curve inspection failed');return state==='passed';},30000,'Desktop inspection');
  await navigate(cdp,appUrl);
  await until(()=>cdp.evaluate(`Boolean(document.querySelector('table[aria-label="Effective parameters"]'))`),60000,'Reopened Athlete table');
  await sleep(2000);
  const second=await until(settled,60000,'Desktop reopen');
  check(first.epoch===second.epoch&&first.generation===second.generation,'Desktop reopen changed source epoch or generation');
  return {status:'pass',checks:['Reference-only Athlete tables','Activity Refresh All','Injected catalogue write failure with blocked progress','Reload and retry without duplicate source replacement','Original receipt and curve preservation','Reopen generation and epoch unchanged at bounded observation']};
}

async function recoveryDesktop(cdp,base,checkpoint){
  const fixtureUrl=base+'/tests/browser/single-reference-cp-recovery.html?synthetic=va-ath-027',appUrl=base+'/?page=activity';
  const openFixture=async()=>{
    await navigate(cdp,fixtureUrl);
    await until(async()=>{const value=await cdp.evaluate('(()=>{const e=document.getElementById("result");return e?{status:e.dataset.status,text:e.textContent}:null})()');
      check(value?.status!=='failed','Recovery fixture failed: '+value?.text);return value?.status==='ready';},120000,'Recovery fixture readiness');
  };
  const invoke=async name=>{
    const outcome=await cdp.evaluate(`(async()=>{try{return {ok:true,value:await window.vaRecovery[${JSON.stringify(name)}]()}}catch(e){return {ok:false,reason:String(e)}}})()`);
    check(outcome?.ok,'Recovery fixture '+name+': '+outcome?.reason);return outcome.value;
  };
  const openApp=async()=>navigate(cdp,appUrl);
  const select=async id=>until(()=>cdp.evaluate('(()=>{const b=document.querySelector('+JSON.stringify('button[aria-label="View '+id+'"]')+');if(!b||b.disabled)return false;b.click();return true})()'),60000,'Select '+id);
  const blocked=async()=>until(()=>cdp.evaluate(`[...document.querySelectorAll('[role="alert"]')].some(e=>e.textContent.includes('Activity local date unresolved'))&&!Array.from(document.querySelectorAll('[role="status"]')).some(e=>e.textContent.includes('Applied athlete profile:'))`),60000,'Unresolved selection withheld');
  const selectedDate=async date=>until(()=>cdp.evaluate(`Array.from(document.querySelectorAll('[role="status"]')).some(e=>e.textContent.includes(${JSON.stringify('Applied athlete profile: '+date)}))`),60000,'Qualified selected date '+date);
  const refresh=async count=>{
    try{
      await until(()=>cdp.evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify('Refresh All ('+count+')')+'&&!b.disabled);if(!b)return false;b.click();return true})()'),60000,'Expected affected activity count '+count);
    }catch(error){
      const controls=await cdp.evaluate('Array.from(document.querySelectorAll("button")).filter(b=>b.textContent.trim().startsWith("Refresh All (")).map(b=>({label:b.textContent.trim(),disabled:b.disabled}))').catch(()=>null);
      checkpoint('refresh-count-failure',{expected:count,controls});throw error;
    }
    await until(()=>cdp.evaluate(`Array.from(document.querySelectorAll('[role="status"]')).some(e=>e.textContent.includes(${JSON.stringify(count+'/'+count+' processed · '+count+' qualified · 0 blocked')}))`),180000,'Recovery qualified progress');
  };
  const ready=()=>cdp.evaluate(`(async()=>{const raw=JSON.parse(localStorage.getItem('veloanalytics_history')||'[]');if(raw.length!==2||raw.some(r=>!r.profileInputIdentity||JSON.parse(r.profileInputIdentity)[0]!==2))return null;if(!(await indexedDB.databases()).some(d=>d.name==='VeloAnalyticsDB'))return null;return await new Promise(resolve=>{const open=indexedDB.open('VeloAnalyticsDB');open.onerror=()=>resolve(null);open.onsuccess=()=>{const db=open.result;const tx=db.transaction('historicalMetricState','readonly'),r=tx.objectStore('historicalMetricState').get('historical-curves');tx.oncomplete=()=>{db.close();const s=r.result;resolve(s?.status==='ready'&&s.published?.sourceEpoch===s.sourceEpoch&&s.coverage?.ready===2&&s.coverage?.total===2?{epoch:s.sourceEpoch,generation:s.published.id}:null);};tx.onabort=()=>{db.close();resolve(null);};};});})()`);
  await openFixture();
  await openApp();await select('recovery-undated');await blocked();
  await openFixture();const first=await invoke('inspectBlocked');
  await openApp();await select('recovery-undated');await blocked();
  await openFixture();const reopened=await invoke('inspectBlocked');
  check(first.unchanged&&reopened.unchanged&&first.epoch===reopened.epoch,'Unresolved selection/reopen changed source');
  checkpoint('blocked-selection-and-reopen',{first,reopened});
  await openApp();await refresh(2);await until(ready,180000,'Initial recovery generation');
  await select('recovery-undated');await selectedDate('2026-07-01');
  await openFixture();const migrated=await invoke('inspectMigrated');
  checkpoint('initial-recovery-inspected',migrated);
  const correction=await invoke('correctMass');
  check(JSON.stringify(correction?.affected)===JSON.stringify(['recovery-virtual']),'Synthetic dated mass correction failed');
  checkpoint('canonical-mass-correction',correction);
  await openApp();await refresh(1);const later=await until(ready,180000,'Later FIT recovery generation');
  await select('recovery-virtual');await selectedDate('2026-06-30');
  await openFixture();const recovered=await invoke('inspectRecovered');
  checkpoint('later-recovery-inspected',recovered);
  await openApp();await select('recovery-virtual');await selectedDate('2026-06-30');await sleep(2000);
  const final=await until(ready,60000,'Recovered generation reopen');
  check(final.epoch===later.epoch&&final.generation===later.generation&&recovered.epoch===final.epoch,'Reopen replaced recovered source or generation');
  await openFixture();const finalInspection=await invoke('inspectRecovered');
  check(JSON.stringify(finalInspection)===JSON.stringify(recovered),'Reopened source/receipt inspection changed');
  return {status:'pass',checks:['Unresolved selection and reload withheld with unchanged source/catalogue','Native FIT session date recovered by Refresh All and selected display qualified',
    'Migrated virtual-power receipt preserved across later original-FIT recovery after dated mass change','Original FIT bytes and timestamps preserved; unaffected measured activity unchanged','Reopen preserved source epoch and generation'],
    first,reopened,migrated,recovered,final,finalInspection};
}

async function main(){
  const head=process.argv[2], override=process.argv.find(arg=>arg.startsWith('--edge='))?.slice(7);
  check(process.argv.slice(3).every(arg=>arg.startsWith('--edge=')),'Activation requires fresh full exact-head qualification; prior-evidence modes retired');
  check(process.platform==='win32','This operator entry point requires Windows');
  check(process.version==='v24.23.0','Approved Node 24.23.0 required');
  check(/^[0-9a-f]{40}$/.test(head||''),'Pass the pinned candidate commit');
  const root=resolve(process.cwd());checkout(head,root);
  const edge=browserPath(override);
  const runRoot=mkdtempSync(join(tmpdir(),'va-ath-027-qualification-'));
  const snapshot=join(runRoot,'source'),logs=join(runRoot,'evidence');mkdirSync(snapshot);mkdirSync(logs);
  const receipt={workPackage:'VA-ATH-027',revision:head,startedAt:new Date().toISOString(),status:'running',stages:[],browser:[],desktop:null};
  const receiptPath=join(logs,'receipt.json');
  const record=()=>writeFileSync(receiptPath,JSON.stringify(receipt,null,2)+'\n',{encoding:'utf8'});
  const stage=name=>{receipt.stage=name;record();console.log('=== '+name+' ===');};
  const passed=(name,details={})=>{receipt.stages.push({name,status:'pass',...details});record();};
  function run(name,exe,args,cwd=snapshot,timeout=600000){
    stage(name);
    const result=spawnSync(exe,args,{cwd,encoding:'utf8',shell:false,windowsHide:true,timeout,maxBuffer:32*1024*1024,env:safeEnvironment()});
    writeFileSync(join(logs,name+'.stdout.txt'),result.stdout||'');writeFileSync(join(logs,name+'.stderr.txt'),result.stderr||'');
    if(result.error||result.status!==0){receipt.subprocessFailure={stage:name,status:result.status,signal:result.signal,errorCode:result.error?.code??null};record();}
    check(!result.error&&result.status===0,name+' failed or timed out; inspect local evidence');
    return result.stdout;
  }
  let viteServer,browser,rows,tracked;
  try{
    stage('candidate-inventory');
    rows=parseGitTree(git(['ls-tree','-r','-z','HEAD'],root));
    for(const [path,sha] of Object.entries(protectedBlobs))check(rows.find(row=>row.path===path)?.sha===sha,'Protected blob differs: '+path);
    stage('materialise-committed-blobs');
    tracked=materialiseGitBlobs(rows,root,snapshot);
    passed('candidate-inventory',{tracked,representation:'raw Git blob bytes'});
    receipt.node=process.version;receipt.bun=run('bun-version','bun.exe',['--version']).trim();check(receipt.bun==='1.4.5','Approved Bun 1.4.5 required');
    passed('toolchain',{node:receipt.node,bun:receipt.bun});
    const audit=run('bun-audit','bun.exe',['audit','--json']);check(auditIsEmpty(audit),'Nonempty or unrecognised audit report; separate disposition required');passed('bun-audit',{advisories:0});
    run('frozen-install','bun.exe',['install','--frozen-lockfile','--ignore-scripts'],snapshot,1200000);passed('frozen-install');
    run('dependency-tree','bun.exe',['pm','ls','--all']);run('untrusted-scripts','bun.exe',['pm','untrusted']);passed('dependency-diagnostics');
    const testFiles=readdirSync(join(snapshot,'tests')).filter(file=>file.endsWith('.test.mjs')).sort().map(file=>join('tests',file));
    const tap=run('node-regression',process.execPath,['--test','--test-reporter=tap',...testFiles]);passed('node-regression',{modules:testFiles.length,...parseTapSummary(tap)});
    const pkg=JSON.parse(readFileSync(join(snapshot,'package.json'),'utf8'));
    check(pkg.scripts.lint==='tsc --noEmit'&&pkg.scripts.build==='vite build','Repository lint/build contract changed');
    const tsc=join(snapshot,'node_modules','typescript','bin','tsc'),vite=join(snapshot,'node_modules','vite','bin','vite.js');
    run('typescript',process.execPath,[tsc,'--noEmit']);passed('typescript');
    run('production-build',process.execPath,[vite,'build']);passed('production-build');
    stage('production-http');
    viteServer=await server(vite,snapshot,logs,'preview');
    const response=await fetch(viteServer.base+'/',{signal:AbortSignal.timeout(10000)});check(response.ok,'Production HTML unavailable');
    const html=await response.text(),asset=/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/.exec(html)?.[1];
    check(asset&&/^(?:\.\/|\/)?assets\/[A-Za-z0-9_.-]+\.js$/.test(asset),'Unexpected production entry asset');
    const fetched=await fetch(new URL(asset,viteServer.base+'/'),{signal:AbortSignal.timeout(15000)});check(fetched.ok,'Production entry asset unavailable');
    const bytes=Buffer.from(await fetched.arrayBuffer());check(hash(bytes)===hash(readFileSync(join(snapshot,'dist',asset.replace(/^(\.\/|\/)/,'')))),'Production entry asset differs from build');
    passed('production-http',{entrySha256:hash(bytes)});
    receipt.productionStartup=[];
    for(const legacy of [false,true]){
      const label=legacy?'production-legacy':'production-empty';
      stage(label);browser=await openBrowser(edge,runRoot,logs,label);
      if(receipt.edge)check(browser.version===receipt.edge,'Browser version changed');
      receipt.edge=browser.version;record();
      receipt.productionStartup.push(await productionStartup(browser.cdp,viteServer.base,legacy));record();
      await closeBrowser(browser);browser=null;
    }
    await stop(viteServer.child);viteServer=null;
    stage('qualification-dev-server');viteServer=await server(vite,snapshot,logs,'dev');
    browser=await openBrowser(edge,runRoot,logs,'fixtures');check(browser.version===receipt.edge,'Browser version changed');record();
    for(let i=0;i<fixtures.length;i++){
      const file=fixtures[i];
      stage('browser '+file);
      const result=await fixture(browser.cdp,viteServer.base,file,file.includes('scale')?1800000:180000);
      const evidenceFile='fixture-'+i+'.txt';
      writeFileSync(join(logs,evidenceFile),result.text,{flag:'wx'});
      const entry={fixture:file,status:result.status,provenance:'executed',revision:head,evidenceFile,sha256:hash(Buffer.from(result.text,'utf8'))};
      receipt.browser.push(entry);record();
      Object.assign(entry,summariseFixture(file,result.text));record();
      check(result.status==='pass',file+' failed; full fixture result retained');
    }
    await closeBrowser(browser);browser=null;
    stage('browser-desktop');browser=await openBrowser(edge,runRoot,logs,'desktop');
    check(browser.version===receipt.edge,'Browser version changed');
    receipt.desktop=await desktop(browser.cdp,viteServer.base);record();
    await closeBrowser(browser);browser=null;
    stage('browser-recovery');browser=await openBrowser(edge,runRoot,logs,'recovery');
    check(browser.version===receipt.edge,'Browser version changed');
    receipt.recoveryProgress=[];record();
    receipt.recovery=await recoveryDesktop(browser.cdp,viteServer.base,(name,details)=>{receipt.recoveryProgress.push({name,details});record();});record();
    await closeBrowser(browser);browser=null;await stop(viteServer.child);viteServer=null;
    receipt.status='pass';receipt.scope='Fresh ordinary-build startup and full synthetic regression, browser and recovery qualification; private migration, native build and release excluded';
  }catch(error){receipt.status='fail';receipt.reason=String(error.message||error);process.exitCode=1;}
  finally{
    for(const [name,close] of [['browser',()=>closeBrowser(browser)],['server',()=>stop(viteServer?.child)]]){
      try{await close();}catch(error){receipt.status='fail';(receipt.cleanupFailures??=[]).push({name,reason:String(error.message||error)});process.exitCode=1;}
    }
    try{
      checkout(head,root);
      if(tracked!==undefined)check(verifySnapshot(rows,snapshot)===tracked,'Tracked snapshot changed');
      passed('preservation',{checkout:'pass',trackedSnapshot:tracked===undefined?'not established':tracked});
    }catch(error){receipt.status='fail';receipt.preservationFailure=String(error.message||error);process.exitCode=1;}
    receipt.finishedAt=new Date().toISOString();record();
    console.log('VA-ATH-027_QUALIFICATION_JSON='+JSON.stringify(receipt));
    console.log('Local evidence retained at: '+receiptPath);
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(String(error.message||error));process.exitCode=1;});
