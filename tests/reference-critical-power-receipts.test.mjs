import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateLegacyAthleteProfile } from '../src/lib/athleteProfileStorage.ts';
import { migrateSingleReferenceCPProfile } from '../src/lib/referenceCriticalPowerMigrationProjection.ts';
import { snapshotForActivity, calculationSettings, profileInputsMatch, profileSemanticKey } from '../src/lib/athleteCalculationProfile.ts';
import { withGlobalZoneConfiguration } from '../src/lib/globalZoneConfiguration.ts';
import { resolvePowerModel } from '../src/lib/powerModelEvidence.ts';
import { referenceCPReceiptCompatibility } from '../src/lib/referenceCriticalPowerReceiptCompatibility.ts';

const zones = [{ name: 'Z1', percentMin: 0, percentMax: 999, color: '#94a3b8' }];
const defaults = { cp: 250, maxHR: 190, cpMode: 'estimated', restingHR: 55,
  thresholdRunPaceSecPerKm: 270, criticalSwimSpeedSecPer100m: 110,
  powerZoneDefinitions: zones, hrZoneDefinitions: zones };
const date = { basis: 'manual', localDate: '2025-01-01' };
function snapshots(config) {
  const legacy = withGlobalZoneConfiguration(migrateLegacyAthleteProfile(config, defaults), defaults, date.localDate);
  const migrated = migrateSingleReferenceCPProfile(legacy, defaults);
  return [snapshotForActivity(legacy, date, defaults), snapshotForActivity(migrated, date, defaults)];
}
function model(receipt, estimate = { cp: 210, wPrime: 14000 }, path = 'initial_processing') {
  const settings = calculationSettings(receipt, defaults);
  return resolvePowerModel(settings.cpMode, settings.manualCP, settings.manualWPrime, estimate, path);
}

test('schema-4 receipt identifies a single active reference CP and preserves mode and W-prime capacity', () => {
  const [old, next] = snapshots({ cp: 180, manualCP: 200, cpMode: 'manual', manualWPrime: 17500 });
  assert.equal(old.schemaVersion, 1);
  assert.equal(next.schemaVersion, 2);
  assert.deepEqual(next.inputs.manualCP, { value: null, provenance: 'unknown' });
  assert.equal(calculationSettings(next, defaults).manualCP, 180);
  assert.equal(model(next).applied.cp, 180);
  assert.equal(model(next).applied.wPrime, 17500);
  assert.deepEqual(model(next).estimated, { cp: 210, wPrime: 14000 });
  assert.notEqual(profileSemanticKey(old), profileSemanticKey(next));
  assert.ok(profileInputsMatch(next, next));
  assert.equal(profileInputsMatch(old, next), false, 'cross-version catalogue qualification remains guarded');
});

test('default and estimated sources cannot be relabelled configured manual CP', () => {
  const [, onlyOverride] = snapshots({ manualCP: 200, cpMode: 'manual' });
  assert.equal(calculationSettings(onlyOverride, defaults).cp, 250);
  assert.equal(calculationSettings(onlyOverride, defaults).manualCP, null);
  assert.equal(model(onlyOverride).applied.cpSource, 'activity_estimate');
  assert.equal(model(onlyOverride, null).applied.cpSource, 'default');
  const [, converted] = snapshots({ cp: 125, cpMode: 'manual' });
  assert.equal(calculationSettings(converted, defaults).manualCP, 250);
  assert.equal(converted.inputs.cp.sourceValue, 125);
});

test('cross-version eligibility requires matching actual resolved model inputs and source attribution', () => {
  for (const [config, expected] of [
    [{ cp: 180, manualCP: 180, cpMode: 'manual' }, true],
    [{ cp: 180, manualCP: 200, cpMode: 'manual' }, false],
    [{ cp: 180, manualCP: 200, cpMode: 'estimated' }, true],
    [{ manualCP: 200, cpMode: 'manual' }, false],
    [{ cp: 180, cpMode: 'manual' }, false],
    [{ cp: 125, manualCP: 250, cpMode: 'manual' }, true],
    [{ cp: 125, manualCP: 125, cpMode: 'manual' }, false],
  ]) {
    const [old, next] = snapshots(config);
    assert.equal(referenceCPReceiptCompatibility(old, next, model(old), defaults), expected, JSON.stringify(config));
  }
});

test('tampered receipts or model evidence fail eligibility; other effective input changes also fail', () => {
  const [old, next] = snapshots({ cp: 180, manualCP: 180, cpMode: 'manual' });
  const tampered = structuredClone(old);
  tampered.inputs.manualCP.value = 200;
  assert.equal(referenceCPReceiptCompatibility(tampered, next, model(old), defaults), false);
  const wrongVersion = { ...old, schemaVersion: 2 };
  assert.equal(referenceCPReceiptCompatibility(wrongVersion, next, model(old), defaults), false);
  const badModel = model(old);
  badModel.applied.cpSource = 'activity_estimate';
  assert.equal(referenceCPReceiptCompatibility(old, next, badModel, defaults), false);
  assert.equal(referenceCPReceiptCompatibility(old, next, { ...model(old), estimated: null }, defaults), false);
  assert.equal(referenceCPReceiptCompatibility(old, next, { ...model(old), estimated: { cp: NaN, wPrime: 14000 } }, defaults), false);
  const [, otherMass] = snapshots({ cp: 180, manualCP: 180, cpMode: 'manual', userWeight: 75 });
  assert.equal(referenceCPReceiptCompatibility(old, otherMass, model(old), defaults), false);
  const modified = structuredClone(next);
  modified.inputs.manualCP = { value: 180, provenance: 'legacy' };
  modified.key = JSON.stringify([2, modified.date, modified.inputs]);
  assert.equal(profileInputsMatch(modified, modified), false);
  assert.equal(referenceCPReceiptCompatibility(old, modified, model(old), defaults), false);
});

import { prepareEquivalentReferenceCPRefresh, sameProfileRefreshCatalogueEntry, verifiedReceiptTransition } from '../src/lib/referenceCriticalPowerReceiptCompatibility.ts';
import { analyticalFingerprint, materialiseActivityCurve } from '../src/lib/historicalCurveRecords.ts';
import { reusableSourceCurve } from '../src/services/historicalSourceTransactions.ts';
import { activeAthleteParameter } from '../src/lib/athleteProfileHistory.ts';
import { referenceCPProvenance } from '../src/lib/referenceCriticalPowerPolicy.ts';

function boundCache(config = { cp: 180, manualCP: 180, cpMode: 'manual' }) {
  const [old, current] = snapshots(config);
  const evidence = { basis: 'fit_session', localDate: date.localDate };
  const summary = { name: 'Synthetic', startTime: new Date(date.localDate), profileStartEvidence: evidence,
    source: 'fit', sportCategory: 'cycling', duration: 60, distance: 600,
    profileSnapshot: old, powerModel: model(old), powerProcessing: { origin: 'source' },
    stressSource: 'bikeScore', xPower: 180, relativeIntensity: 1, bikeScore: 2,
    powerZones: [{name:'Z1',seconds:61,percentage:100,color:'#94a3b8'}], hrZones: [{name:'Z1',seconds:61,percentage:100,color:'#94a3b8'}] };
  const points = Array.from({ length: 61 }, (_, i) => ({ timestamp: new Date(Date.parse(date.localDate) + 1000*i), power: 180, wPrimeBalance: 14000, speed: 36, cadence: 90, heartRate: 140 }));
  const catalogue = { id: 'synthetic', date: date.localDate, name: summary.name, source: 'fit', sportCategory: 'cycling',
    profileInputIdentity: profileSemanticKey(old), profileStartEvidence: evidence, bikeId: 'default-bike' };
  return { summary, points, current, catalogue };
}
test('bound equivalent receipt retains source values and original receipt with explicit transition evidence', async () => {
  const { summary, points, current, catalogue } = boundCache();
  const original = structuredClone({summary,points});
  const result = prepareEquivalentReferenceCPRefresh(summary, points, current, defaults, catalogue);
  assert.ok(result);
  assert.deepEqual(result.summary.retiredReferenceCPReceipt, { previous: summary.profileSnapshot, targetKey: current.key, method: 'equivalent_applied_inputs' });
  assert.deepEqual(result.data, original.points);
  assert.deepEqual({summary,points}, original);
  assert.deepEqual(result.summary.powerModel, original.summary.powerModel);
  assert.equal(result.summary.bikeScore, original.summary.bikeScore);
  assert.ok(profileInputsMatch(result.summary.profileSnapshot, current));
  const identity = await analyticalFingerprint(summary, points);
  assert.equal(await analyticalFingerprint(result.summary,result.data),identity);
  const curve = await materialiseActivityCurve({id:catalogue.id,date:catalogue.date,sourceRevision:'before'}, summary, points);
  assert.ok(curve);
  const prior = { id: catalogue.id, sourceRevision:'before', analyticalIdentity:identity };
  assert.deepEqual(reusableSourceCurve(prior,curve,{revision:'after',identity}),{...curve,sourceRevision:'after'});
  assert.equal(reusableSourceCurve(prior,{...curve,methodVersion:'other'},{revision:'after',identity}),null);
  assert.equal(reusableSourceCurve({...prior,sourceRevision:'replaced'},curve,{revision:'after',identity}),null);
  const changed = structuredClone(points); changed[0].power += 1;
  assert.equal(reusableSourceCurve(prior,curve,{revision:'after',identity:await analyticalFingerprint(summary,changed)}),null);
});
test('unbound, incomplete, conflicting or changed caches cannot take the equivalent path', () => {
  const {summary,points,current,catalogue} = boundCache();
  const attempt=(s=summary,p=points,c=catalogue)=>prepareEquivalentReferenceCPRefresh(s,p,current,defaults,c);
  assert.equal(attempt(summary,points,null),null);
  assert.equal(attempt(summary,points,{...catalogue,profileInputIdentity:'forged'}),null);
  assert.equal(attempt(summary,points,{...catalogue,date:'2025-01-02'}),null);
  assert.equal(attempt(summary,points,{...catalogue,profileStartEvidence:{basis:'unknown'}}),null);
  assert.equal(attempt({...summary,profileStartEvidence:undefined}),null);
  assert.equal(attempt({...summary,source:'manual'}),null);
  assert.equal(attempt({...summary,powerZones:undefined}),null);
  assert.equal(attempt({...summary,powerProcessing:{origin:'virtual',virtualRiderMassKg:150}}),null);
  assert.equal(attempt(summary,points.map(p=>({...p,wPrimeBalance:undefined}))),null);
  const conflict=boundCache({cp:180,manualCP:200,cpMode:'manual'});
  assert.equal(prepareEquivalentReferenceCPRefresh(conflict.summary,conflict.points,conflict.current,defaults,conflict.catalogue),null);
  assert.equal(verifiedReceiptTransition(conflict.summary,conflict.current,'recalculated').method,'recalculated');
  assert.equal(sameProfileRefreshCatalogueEntry(catalogue,structuredClone(catalogue)),true);
  for (const change of [{id:'different'},{profileInputIdentity:'changed'},{bikeId:'different'},{name:'changed'},{profileStartEvidence:{basis:'unknown'}}]) {
    assert.equal(sameProfileRefreshCatalogueEntry(catalogue,{...catalogue,...change}),false);
  }
});
test('schema-4 editor projection excludes the retired override and qualifies benchmark labels', () => {
  assert.equal(activeAthleteParameter({schemaVersion:3},'manualCP'),true);
  assert.equal(activeAthleteParameter({schemaVersion:4},'manualCP'),false);
  for (const kind of ['cp','cpMode','manualWPrime','maxHR']) assert.equal(activeAthleteParameter({schemaVersion:4},kind),true);
  assert.match(referenceCPProvenance('default'),/not configured/);
  assert.match(referenceCPProvenance('estimated'),/not configured/);
  assert.match(referenceCPProvenance('legacy'),/Legacy/);
});

test('D8-F01 recovery preserves the first retired receipt across later corrections', async () => {
  const { preserveReferenceCPReceipt } = await import('../src/lib/referenceCriticalPowerReceiptCompatibility.ts');
  const {summary,points,current,catalogue} = boundCache();
  const migrated = prepareEquivalentReferenceCPRefresh(summary,points,current,defaults,catalogue).summary;
  const [, corrected] = snapshots({cp:195,manualCP:200,cpMode:'manual'});
  const archive = migrated.retiredReferenceCPReceipt;
  const recovered = preserveReferenceCPReceipt(migrated, corrected, 'recalculated');
  assert.deepEqual(recovered, archive);
  assert.notEqual(recovered, archive);
  assert.notEqual(recovered.targetKey, corrected.key);
  assert.deepEqual(preserveReferenceCPReceipt(summary,current,'recalculated'),
    verifiedReceiptTransition(summary,current,'recalculated'));
});

test('D8-F02 unknown cycling date remains unqualified even when receipt identity matches', async () => {
  const { canQualifyActivityProfileDate, catalogueProfileCurrent } = await import('../src/lib/athleteCalculationProfile.ts');
  const legacy = withGlobalZoneConfiguration(migrateLegacyAthleteProfile({cp:180},defaults),defaults,date.localDate);
  const migrated = migrateSingleReferenceCPProfile(legacy,defaults);
  const undated = snapshotForActivity(migrated, {basis:'unknown'}, defaults);
  const dated = snapshotForActivity(migrated,date,defaults);
  assert.equal(profileInputsMatch(undated,undated),true);
  assert.equal(canQualifyActivityProfileDate(undated,'cycling'),false);
  assert.equal(catalogueProfileCurrent(profileSemanticKey(undated),undated,undefined),false);
  assert.equal(catalogueProfileCurrent(profileSemanticKey(dated),dated,'cycling'),true);
  assert.equal(catalogueProfileCurrent(profileSemanticKey(undated),dated,'cycling'),false);
  assert.equal(canQualifyActivityProfileDate(undated,'strength'),true);
});

test('D8-F03 explicit absent estimates are distinct from missing or malformed evidence', async () => {
  const { validStoredPowerEstimates } = await import('../src/lib/powerModelEvidence.ts');
  for (const invalid of [null,undefined,{}, {cp:null}, {cp:null,wPrime:undefined}, {cp:0,wPrime:15000},
    {cp:NaN,wPrime:null}, {cp:'180',wPrime:null}, {cp:180,wPrime:Infinity}, []]) {
    assert.equal(validStoredPowerEstimates(invalid),false);
  }
  for (const valid of [{cp:null,wPrime:null},{cp:180,wPrime:null},{cp:null,wPrime:15000},{cp:180,wPrime:15000}]) {
    assert.equal(validStoredPowerEstimates(valid),true);
  }
});

test('D8-F04 recovered date reconciles complete catalogue projection for selection and batch', async () => {
  const { reconciledProfileCatalogueRow } = await import('../src/lib/profileCataloguePersistence.ts');
  const {summary,current,catalogue} = boundCache();
  const stale={...catalogue,date:'2024-12-31',profileStartEvidence:{basis:'unknown'},bikeScore:999,originalFileName:'original.fit'};
  const recovered={...summary,profileSnapshot:current,bikeScore:12,distance:321};
  const result=reconciledProfileCatalogueRow(stale,recovered);
  assert.equal(result.date,current.date.date);
  assert.equal(result.profileInputIdentity,profileSemanticKey(current));
  assert.deepEqual(result.profileStartEvidence,summary.profileStartEvidence);
  assert.equal(result.bikeScore,12);
  assert.equal(result.distance,321);
  assert.equal(result.originalFileName,stale.originalFileName);
  assert.equal(result.bikeId,stale.bikeId);
  assert.equal(stale.bikeScore,999);
});
