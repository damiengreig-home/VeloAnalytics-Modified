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
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const blobIdentity = bytes => createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
const check = (condition, message) => { if (!condition) throw new Error(message); };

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
async function server(vite,root,logs,mode,qualification){
  const port=await availablePort(), base='http://127.0.0.1:'+port;
  const log=join(logs,mode+'-server.log');
  const child=launch(process.execPath,[vite,...(mode==='preview'?['preview']:[]),'--host','127.0.0.1','--port',String(port),'--strictPort'],root,
    safeEnvironment(qualification?{VITE_SINGLE_REFERENCE_CP_PROFILE:'true'}:{}),log);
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
async function fixture(cdp,base,file,timeout){
  await navigate(cdp,base+'/tests/browser/'+file);
  const result=await until(async()=>{
    const value=await cdp.evaluate('(()=>{const e=document.getElementById("result");return e?{status:e.dataset.status,text:e.textContent}:null})()');
    return value&&['pass','fail'].includes(value.status)?value:null;
  },timeout,file);
  check(result.status==='pass',file+' failed: '+result.text.slice(0,600));
  return result.text;
}
async function desktop(cdp,base){
  const fixtureUrl=base+'/tests/browser/single-reference-cp-desktop.html';
  const appUrl=base+'/?page=athlete';
  await navigate(cdp,fixtureUrl);
  await until(async()=>{const state=await cdp.evaluate('({failed:document.getElementById("result")?.dataset.status==="failed",ready:Boolean(document.getElementById("app")&&!document.getElementById("app").hidden)})');check(!state?.failed,'Desktop seed failed');return state?.ready;},120000,'Desktop seed');
  await navigate(cdp,appUrl);
  const tables=await until(()=>cdp.evaluate('(()=>{const a=document.querySelector(\'table[aria-label="Effective parameters"]\'),h=document.querySelector(\'table[aria-label="Parameter History"]\');return a&&h?{a:a.innerText,h:h.innerText}:null})()'),60000,'Athlete tables');
  check(/Reference critical power/i.test(tables.a)&&/Reference critical power/i.test(tables.h)&&!/Manual CP override/i.test(tables.a+' '+tables.h),'Retired override visible or reference missing');
  await navigate(cdp,base+'/?page=activity');
  await until(()=>cdp.evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("Refresh All")&&!b.disabled);if(!b)return false;b.click();return true})()'),60000,'Activity Refresh All');
  // Read only the already seeded synthetic DB; never open an unverified origin.
  const settled=()=>cdp.evaluate(`(async()=>{const raw=JSON.parse(localStorage.getItem("veloanalytics_history")||"[]");if(raw.length!==2||raw.some(r=>!r.profileInputIdentity||JSON.parse(r.profileInputIdentity)[0]!==2))return null;const inventory=await indexedDB.databases();if(!inventory.some(d=>d.name==="VeloAnalyticsDB"))return null;return await new Promise(resolve=>{const open=indexedDB.open("VeloAnalyticsDB");open.onerror=()=>resolve(null);open.onsuccess=()=>{const db=open.result;const tx=db.transaction("historicalMetricState","readonly"),r=tx.objectStore("historicalMetricState").get("historical-curves");tx.oncomplete=()=>{db.close();const s=r.result;resolve(s?.status==="ready"&&s.published?.sourceEpoch===s.sourceEpoch&&s.coverage?.ready===2&&s.coverage?.total===2?{epoch:s.sourceEpoch,generation:s.published.id}:null);};tx.onabort=()=>{db.close();resolve(null);};};});})()`);
  const first=await until(settled,180000,'Desktop receipt and publication');
  await navigate(cdp,fixtureUrl);
  await until(()=>cdp.evaluate('(()=>{const button=document.getElementById("inspect");if(!button||button.disabled)return false;button.click();return true;})()'),30000,'Desktop inspection control');
  await until(async()=>{const state=await cdp.evaluate('document.getElementById("result").dataset.status');check(state!=='failed','Desktop source/curve inspection failed');return state==='passed';},30000,'Desktop inspection');
  await navigate(cdp,appUrl);
  await until(()=>cdp.evaluate(`Boolean(document.querySelector('table[aria-label="Effective parameters"]'))`),60000,'Reopened Athlete table');
  await sleep(2000);
  const second=await until(settled,60000,'Desktop reopen');
  check(first.epoch===second.epoch&&first.generation===second.generation,'Desktop reopen changed source epoch or generation');
  return {status:'pass',checks:['Reference-only Athlete tables','Activity Refresh All','Original receipt and curve preservation','Reopen generation and epoch unchanged at bounded observation']};
}

async function main(){
  const head=process.argv[2], override=process.argv.find(arg=>arg.startsWith('--edge='))?.slice(7);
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
    viteServer=await server(vite,snapshot,logs,'preview',false);
    const response=await fetch(viteServer.base+'/',{signal:AbortSignal.timeout(10000)});check(response.ok,'Production HTML unavailable');
    const html=await response.text(),asset=/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/.exec(html)?.[1];
    check(asset&&/^(?:\.\/|\/)?assets\/[A-Za-z0-9_.-]+\.js$/.test(asset),'Unexpected production entry asset');
    const fetched=await fetch(new URL(asset,viteServer.base+'/'),{signal:AbortSignal.timeout(15000)});check(fetched.ok,'Production entry asset unavailable');
    const bytes=Buffer.from(await fetched.arrayBuffer());check(hash(bytes)===hash(readFileSync(join(snapshot,'dist',asset.replace(/^(\.\/|\/)/,'')))),'Production entry asset differs from build');
    passed('production-http',{entrySha256:hash(bytes)});await stop(viteServer.child);viteServer=null;
    stage('qualification-dev-server');viteServer=await server(vite,snapshot,logs,'dev',true);
    browser=await openBrowser(edge,runRoot,logs,'fixtures');receipt.edge=browser.version;record();
    for(const file of ['historical-schema.html','historical-source-transactions.html','historical-original-cache.html','historical-jobs.html','historical-generations.html','historical-concurrency.html',...['120','500','1500'].flatMap(size=>['historical-scale.html?size='+size,'single-reference-cp-scale.html?size='+size])]){
      stage('browser '+file);
      const output=await fixture(browser.cdp,viteServer.base,file,file.includes('scale')?1800000:180000);
      receipt.browser.push({fixture:file,status:'pass',output});record();
    }
    await closeBrowser(browser);browser=null;
    stage('browser-desktop');browser=await openBrowser(edge,runRoot,logs,'desktop');
    receipt.desktop=await desktop(browser.cdp,viteServer.base);record();
    await closeBrowser(browser);browser=null;await stop(viteServer.child);viteServer=null;
    receipt.status='pass';receipt.scope='Automated synthetic web qualification only; visual acceptance, private migration, independent review and release excluded';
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
