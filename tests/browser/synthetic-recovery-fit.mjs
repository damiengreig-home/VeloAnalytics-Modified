import { putProfileRecord } from '../../src/lib/athleteProfile.ts';
import { applyProfileEdit, prepareProfileEdit } from '../../src/lib/athleteProfileVersion.ts';

// Visible parameters are continuous SCD timelines. Seed both intervals
// before deriving any receipts, so a later correction affects only June 30.
export function seedRecoveryMassTimeline(profile) {
  const first=putProfileRecord(profile,{id:'synthetic-recovery-body-mass',kind:'bodyMassKg',from:'2026-06-30',to:'2026-07-01',value:70,revision:1,provenance:'configured'});
  return putProfileRecord(first,{id:'synthetic-recovery-body-mass-successor',kind:'bodyMassKg',from:'2026-07-01',to:null,value:70,revision:1,provenance:'configured'});
}
export function correctRecoveryMass(profile) {
  const record=profile.records.find(r=>r.id==='synthetic-recovery-body-mass');
  if(!record||record.value!==70||record.from!=='2026-06-30'||record.to!=='2026-07-01')throw Error('Unexpected synthetic mass interval');
  return applyProfileEdit(profile,prepareProfileEdit('correct',record.from,record),{...record,value:90,revision:record.revision+1});
}

// Minimal deterministic FIT activity writer for qualification only.
// No device serial, location, personal recording or external asset.
export function fitCrc(bytes) {
  let crc=0;
  for(const byte of bytes){
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1;
  }
  return crc;
}
const little=(number,size)=>Array.from({length:size},(_,index)=>(number>>>(8*index))&255);
export function syntheticRecoveryFit(date, nativePower) {
  const stamp=(Date.parse(date+'T06:00:00Z')/1000)-631065600;
  if(!Number.isSafeInteger(stamp)||stamp<0x10000000||stamp>=0xffffffff-180)throw Error('Invalid synthetic FIT date');
  const body=[];
  function definition(local,global,fields){
    body.push(0x40|local,0,0,...little(global,2),fields.length,...fields.flat());
  }
  // file_id: activity and time_created.
  definition(0,0,[[0,1,0],[4,4,0x86]]);
  body.push(0,4,...little(stamp,4));
  // record: native timestamp, distance, speed, altitude, HR, cadence,
  // optionally measured power. Virtual recording omits the power field.
  const recordFields=[[253,4,0x86],[5,4,0x86],[6,2,0x84],[2,2,0x84],[3,1,2],[4,1,2]];
  if(nativePower)recordFields.push([7,2,0x84]);
  definition(1,20,recordFields);
  let distance=0;
  for(let i=0;i<=180;i++){
    const speed=9+(i%3);
    if(i)distance+=speed*100;
    body.push(1,...little(stamp+i,4),...little(distance,4),...little(speed*1000,2),...little(3000,2),145,90);
    if(nativePower)body.push(...little(180+i%30,2));
  }
  // session: timestamp, start_time, cycling sport, elapsed/timer duration, distance.
  definition(2,18,[[253,4,0x86],[2,4,0x86],[5,1,0],[7,4,0x86],[8,4,0x86],[9,4,0x86]]);
  body.push(2,...little(stamp+180,4),...little(stamp,4),2,...little(180000,4),...little(180000,4),...little(distance,4));
  // activity: total timer time, one session, manual activity, stop event.
  definition(3,34,[[253,4,0x86],[0,4,0x86],[1,2,0x84],[2,1,0],[3,1,0],[4,1,0]]);
  body.push(3,...little(stamp+180,4),...little(180000,4),...little(1,2),0,26,1);
  const header=[14,0x20,...little(2100,2),...little(body.length,4),0x2e,0x46,0x49,0x54];
  header.push(...little(fitCrc(header),2));
  const file=[...header,...body];
  file.push(...little(fitCrc(file),2));
  return Uint8Array.from(file);
}
