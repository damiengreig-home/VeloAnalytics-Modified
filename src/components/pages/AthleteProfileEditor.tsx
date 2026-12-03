import React, { useState, useEffect, useRef } from 'react';
import { isProfileDate, isProfileTimeZone, validateAthleteProfile, zoneDefinitionError } from '../../lib/athleteProfile';
import type { AthleteProfile, ProfileKind, ProfileRecord } from '../../lib/athleteProfile';
import { snapshotAtDate, snapshotForReferenceDate } from '../../lib/athleteCalculationProfile';
import type { LegacyProfileDefaults } from '../../lib/athleteProfileStorage';
import type { ZoneDefinition } from '../../types';
import { updateZoneLowerBoundary, appendZone, removeZone } from '../../lib/zoneEditing';
import { configurationHistoryRows, BASELINE_START, BASELINE_VERSION, baselineEnd, baselineEditKey, correctProfileBaseline } from '../../lib/athleteProfileHistory';
import type { HistoryEditRequest } from '../../lib/athleteProfileHistory';
import { prepareProfileEdit, applyProfileEdit, deleteProfileVersion } from '../../lib/athleteProfileVersion';
import type { ProfileEditIntent, ProfileEditPlan } from '../../lib/athleteProfileVersion';
import { projectZoneHistory, createAthleteZoneVersions, correctAthleteZoneVersion, deleteAthleteZoneVersion } from '../../lib/athleteZoneProfile';
import type { ZoneVersion, ZoneVersionValue } from '../../lib/zoneVersionHistory';

const parameterKinds = ['cp', 'manualCP', 'manualWPrime', 'bodyMassKg', 'maxHR', 'restingHR', 'cpMode'] as const satisfies readonly ProfileKind[];
export type ZoneProfileKind = 'powerZoneDefinitions' | 'hrZoneDefinitions';
export interface ZoneEditRequest {
  kind: ZoneProfileKind;
  index: number;
  date: string;
}
const labels: Record<(typeof parameterKinds)[number] | ZoneProfileKind, [string, string]> = {
  cp: ['Reference critical power', 'W'],
  manualCP: ['Manual CP override', 'W'],
  manualWPrime: ["Manual W' capacity", 'J'],
  bodyMassKg: ['Body mass', 'kg'],
  maxHR: ['Maximum heart rate', 'BPM'],
  restingHR: ['Resting heart rate', 'BPM'],
  cpMode: ['W’ analysis mode', ''],
  powerZoneDefinitions: ['Power zones', '% CP'],
  hrZoneDefinitions: ['Heart rate zones', '% maximum HR'],
};
const fieldClass = 'w-full rounded-lg border border-app-border bg-app-bg p-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500';
const buttonClass = 'rounded-lg border border-app-border px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500';
const editLinkClass = 'text-xs font-bold text-orange-500 underline focus-visible:outline focus-visible:outline-2';
const isZones = (kind: ProfileKind): kind is ZoneProfileKind => kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions';
type EditableKind = keyof typeof labels;
const isEditable = (kind: ProfileKind): kind is EditableKind => Object.prototype.hasOwnProperty.call(labels, kind);

type Draft = (ProfileEditPlan |
  { id: null; revision: 0; operation: 'baseline'; from: string; to: string; expectedKey: string } |
  { id: null; revision: 0; operation: 'zone-new'; from: string; to: string; minimumFrom: string; originalZones: ZoneDefinition[] } |
  { id: string; revision: number; operation: 'zone-correct'; from: string; to: string; zoneRecord: ZoneVersion; zoneValue: ZoneVersionValue | null }) & {
  kind: EditableKind;
  focusZoneIndex?: number;
  numberValue: string;
  mode: 'manual' | 'estimated';
  zones: ZoneDefinition[];
}
function makeDraft(kind: EditableKind, from: string, value: unknown, intent: ProfileEditIntent, record?: ProfileRecord): Draft {
  return {
    ...prepareProfileEdit(intent, from, record),
    kind,
    numberValue: typeof value === 'number' ? String(value) : '',
    mode: value === 'manual' ? 'manual' : 'estimated',
    zones: Array.isArray(value) ? structuredClone(value) : [],
  };
}

function displayValue(kind: EditableKind, value: unknown): React.ReactNode {
  if (value === null || value === undefined) return 'Unknown';
  if (Array.isArray(value)) return (
    <ul className="space-y-1">
      {value.map((z: ZoneDefinition, i: number) => (
        <li key={i} className="flex items-center gap-2">
          <span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: z.color }} />
          {z.name}: {z.percentMin}% to {z.percentMax === 999 ? 'unbounded' : z.percentMax + '%'}
        </li>
      ))}
    </ul>
  );
  return String(value) + (labels[kind][1] ? ' ' + labels[kind][1] : '');
}

export function AthleteConfigurationHistory({ profile, defaults, onEditRecord, onSaveProfile }: {
  profile: AthleteProfile;
  defaults: LegacyProfileDefaults;
  onEditRecord: (request: HistoryEditRequest) => void;
  onSaveProfile: (candidate: AthleteProfile) => void;
}) {
  const [deleteError, setDeleteError] = useState('');
  const visibleRecords = profile.records.filter(record => isEditable(record.kind));
  const baseline = snapshotAtDate(profile, { date: null, provenance: 'unknown' }, defaults).inputs;
  const { parameterRows } = configurationHistoryRows(visibleRecords, labels, baseline);
  const zoneRows = projectZoneHistory(profile, defaults);
  function removeVersion(record: ProfileRecord) {
    setDeleteError('');
    const subject = labels[record.kind as EditableKind][0];
    if (!window.confirm('Delete ' + subject + ' version ' + record.version + ' (' + record.from +
      ' to ' + (record.to ?? 'Open') + ')? ' +
      'The preceding version or baseline will cover the removed interval. Affected activity calculations may require refresh.')) return;
    try { onSaveProfile(deleteProfileVersion(profile, record.id, record.revision)); }
    catch (err) { setDeleteError(err instanceof Error ? err.message : 'Unable to delete version'); }
  }
  function removeZoneVersion(record: ZoneVersion) {
    setDeleteError('');
    if (!window.confirm('Delete ' + labels[record.kind][0] + ' zone ' + record.number +
      ', version ' + record.version + ' (' + record.from + ' to ' + (record.to ?? 'Open') +
      ')? Only this numbered-zone version will be removed. The preceding value or baseline will apply; compatible adjoining ranges will be reconciled. Deletion is rejected if it creates inconsistent intervals. Affected activity calculations may require refresh.')) return;
    try { onSaveProfile(deleteAthleteZoneVersion(profile, defaults, record)); }
    catch (err) { setDeleteError(err instanceof Error ? err.message : 'Unable to delete zone version'); }
  }
  const zoneActions = (record: ZoneVersion | null, kind: ZoneProfileKind, number: number, description: string) => (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <button type="button" className={editLinkClass}
        aria-label={'Edit ' + description + ', version ' + (record?.version ?? BASELINE_VERSION)}
        onClick={() => onEditRecord(record ? { zoneVersionId: record.id } : { baselineKind: kind, zoneIndex: number - 1 })}>Edit</button>
      {record && <> / <button type="button" className={editLinkClass}
        aria-label={'Delete ' + description + ', version ' + record.version}
        onClick={() => removeZoneVersion(record)}>Delete</button></>}
    </span>
  );
  const editAction = (record: ProfileRecord | null, kind: ProfileKind, description: string, zoneIndex?: number) => (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
    <button type="button" className={editLinkClass}
      aria-label={'Edit ' + description + ' from ' + (record?.from ?? BASELINE_START) + ', version ' + (record?.version ?? BASELINE_VERSION)}
      onClick={() => onEditRecord(record ? { recordId: record.id } : { baselineKind: kind, zoneIndex })}>Edit</button>
      {record && !isZones(kind) && <> / <button type="button" className={editLinkClass} aria-label={'Delete ' + description + ' version ' + record.version} onClick={() => removeVersion(record)}>Delete</button></>}
    </span>
  );
  return (
    <div className="space-y-5">
      <p className="text-xs text-app-muted">Each version ends at the next start date (exclusive); only the latest is open. Same-day superseded versions have identical dates. Edit corrects a version without incrementing it. Delete removes only the selected dated parameter or numbered-zone version, reconnects its preceding interval and resequences that history. New configuration edits version every changed range, including adjoining boundaries. Historical corrections keep version numbers and reconcile compatible adjoining records. A change that would give one version different ranges within its effective interval is rejected. Existing unresolved legacy range changes are shown explicitly. Baseline version 0 is editable but cannot be deleted; it also supplies fallback values for unknown activity dates.</p>
      {deleteError && <p role="alert" className="text-sm text-red-500">{deleteError}</p>}
      <h4 className="font-bold">Parameter History</h4>
      <div className="overflow-x-auto rounded-xl border border-app-border">
        <table aria-label="Parameter History" className="w-full text-left text-sm">
          <thead className="bg-app-bg/50 text-xs text-app-muted">
            <tr>
              <th scope="col" className="px-3 py-2">Parameter</th>
              <th scope="col" className="px-3 py-2">Value</th>
              <th scope="col" className="px-3 py-2">Version</th>
              <th scope="col" className="px-3 py-2 whitespace-nowrap">Start date</th>
              <th scope="col" className="px-3 py-2 whitespace-nowrap">End date</th>
              <th scope="col" aria-label="Actions" className="px-3 py-2 text-right" />
            </tr>
          </thead>
          <tbody>
            {parameterRows.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-3 text-app-muted">No dated parameter records configured.</td></tr>
            ) : parameterRows.map(({ record, kind, parameter, unit, value }) => (
              <tr key={record?.id ?? "baseline-" + kind} className="border-t border-app-border align-top">
                <th scope="row" className="px-3 py-2 font-medium">
                  {parameter}
                </th>
                <td className="px-3 py-2">
                  {value == null ? 'Unknown' : String(value) + (unit ? ' ' + unit : '')}
                  {record?.sourceActivityId && <div className="text-xs text-app-muted">Source activity: {record.sourceActivityId}</div>}
                </td>
                <td className="px-3 py-2 tabular-nums">{record?.version ?? BASELINE_VERSION}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{record?.from ?? BASELINE_START}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{(record ? record.to : baselineEnd(visibleRecords, kind)) ?? 'Open'}</td>
                <td className="px-3 py-2 text-right">{editAction(record, kind, parameter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {([{kind: 'powerZoneDefinitions', title: 'Power Zone History', unit: '% CP'},
        {kind: 'hrZoneDefinitions', title: 'Heart Rate Zone History', unit: '% maximum HR'}] as const).map(group => (
        <div key={group.kind} className="space-y-2">
          <h4 className="font-bold">{group.title} <span className="text-xs font-normal text-app-muted">({group.unit})</span></h4>
          <div className="overflow-x-auto rounded-xl border border-app-border">
            <table aria-label={group.title} className="w-full text-left text-sm">
              <thead className="bg-app-bg/50 text-xs text-app-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Zone number</th>
                  <th scope="col" className="px-3 py-2">Zone title</th>
                  <th scope="col" className="px-3 py-2">Zone percent range</th>
                  <th scope="col" className="px-3 py-2">Version</th>
                  <th scope="col" className="px-3 py-2 whitespace-nowrap">Start date</th>
                  <th scope="col" className="px-3 py-2 whitespace-nowrap">End date</th>
                  <th scope="col" aria-label="Actions" className="px-3 py-2 text-right" />
                </tr>
              </thead>
              <tbody>
                {zoneRows.filter(row => row.kind === group.kind).map(({ record, kind, number, name, color, from, to, ranges }) => (
                  <tr key={(record?.id ?? 'baseline-' + kind) + '-' + number} className="border-t border-app-border align-top">
                    <td className="px-3 py-2 tabular-nums">{number}</td>
                    <th scope="row" className="px-3 py-2 font-medium">
                      <span className="flex items-center gap-2">
                        {color && <span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />}
                        {name.replace(/^Z\d+\s+/i, '')}
                      </span>
                      {record?.sourceActivityId && <div className="text-xs text-app-muted">Source activity: {record.sourceActivityId}</div>}
                    </th>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{ranges.length ? ranges.map(range => <div key={range.from}>{range.min}% to {range.max >= 999 ? '∞' : range.max + '%'}{ranges.length > 1 && <span className="block text-xs text-app-muted">From {range.from}</span>}</div>) : '—'}</td>
                    <td className="px-3 py-2 tabular-nums">{record?.version ?? BASELINE_VERSION}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{from}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{to ?? 'Open'}</td>
                    <td className="px-3 py-2 text-right">{zoneActions(record, kind, number, group.title + ' zone ' + number)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AthleteProfileEditor({ profile, defaults, referenceDate, onSave, zoneEditRequest, onZoneEditConsumed, historyEditRequest, onHistoryEditConsumed }: {
  profile: AthleteProfile;
  defaults: LegacyProfileDefaults;
  referenceDate: string;
  onSave: (candidate: AthleteProfile) => void;
  zoneEditRequest: ZoneEditRequest | null;
  onZoneEditConsumed: () => void;
  historyEditRequest: HistoryEditRequest | null;
  onHistoryEditConsumed: () => void;
}) {
  const [asOf, setAsOf] = useState(referenceDate);
  const [timezone, setTimezone] = useState(profile.fallbackTimeZone ?? '');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [timezoneError, setTimezoneError] = useState('');
  const [notice, setNotice] = useState('');
  const effective = isProfileDate(asOf) ? snapshotForReferenceDate(profile, asOf, defaults) : null;
  const editorForm = useRef<HTMLFormElement>(null);
  const recordError = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error && recordError.current) recordError.current.focus();
  }, [error]);

  // Current training zones are a separate reference-date view. Open the
  // corresponding effective set, not the unrelated inspection-date record.
  useEffect(() => {
    if (!zoneEditRequest) return;
    const { kind, index, date } = zoneEditRequest;
    const input = snapshotForReferenceDate(profile, date, defaults).inputs[kind];
    const timeline=(profile.zoneVersions??[]).filter(r=>r.kind===kind&&r.number===index+1);
    const active=timeline.find(r=>r.from<=date&&(r.to===null||date<r.to));
    const to=active?active.to:timeline.map(r=>r.from).sort()[0]??null;
    setAsOf(date);
    setError('');
    setNotice('');
    const next = makeDraft(kind, date, input.value, 'new');
    setDraft({ ...next, id:null, revision:0, operation:'zone-new', from:date, to:to??'',
      minimumFrom:active?.from??BASELINE_START, originalZones:structuredClone(input.value??[]), focusZoneIndex: index });
    onZoneEditConsumed();
  }, [zoneEditRequest, profile, defaults, onZoneEditConsumed]);

  // A historical edit uses its own interval, even when the current
  // configuration panel was collapsed or inspecting a different date.
  useEffect(() => {
    if (!historyEditRequest) return;
    if ('zoneVersionId' in historyEditRequest) {
      const record=profile.zoneVersions?.find(r=>r.id===historyEditRequest.zoneVersionId);
      if(record){
        setAsOf(record.from);
        setError('');
        setNotice('');
        setDraft({...makeDraft(record.kind,record.from,null,'new'),id:record.id,revision:record.revision,
          operation:'zone-correct',from:record.from,to:record.to??'',zoneRecord:record,zoneValue:structuredClone(record.value)});
      }
    } else if ('baselineKind' in historyEditRequest) {
      const kind = historyEditRequest.baselineKind;
      if (isEditable(kind)) {
        const input = snapshotAtDate(profile, { date: null, provenance: 'unknown' }, defaults).inputs[kind];
        setError('');
        setNotice('');
        setDraft({ ...makeDraft(kind, BASELINE_START, input.value, 'new'),
          id: null, revision: 0, operation: 'baseline', from: BASELINE_START, to: (isZones(kind)
            ? (profile.zoneVersions??[]).filter(r=>r.kind===kind&&r.number===(historyEditRequest.zoneIndex??0)+1).map(r=>r.from).sort()[0]
            : baselineEnd(profile.records, kind)) ?? '',
          expectedKey: baselineEditKey(profile, kind), focusZoneIndex: historyEditRequest.zoneIndex });
      }
    } else {
      const record = profile.records.find(r => r.id === historyEditRequest.recordId);
      if (record && isEditable(record.kind)) {
        setAsOf(record.from);
        setError('');
        setNotice('');
        setDraft(makeDraft(record.kind, record.from, record.value, 'correct', record));
      }
    }
    onHistoryEditConsumed();
  }, [historyEditRequest, profile, defaults, onHistoryEditConsumed]);

  useEffect(() => {
    if (!draft || !editorForm.current) return;
    const target = draft.focusZoneIndex === undefined
      ? editorForm.current.querySelector<HTMLElement>(draft.operation === 'baseline'
          ? '[name="profileValue"], [name="profileCpMode"]' : '[name="effectiveFrom"]')
      : editorForm.current.querySelector<HTMLInputElement>('[name="zoneName' + draft.focusZoneIndex + '"]');
    editorForm.current.scrollIntoView({ block: 'nearest' });
    target?.focus({ preventScroll: true });
  }, [draft?.kind, draft?.id, draft?.operation, draft?.focusZoneIndex]);

  function save(candidate: AthleteProfile) {
    onSave(candidate);
    setError('');
    setNotice('Profile saved. Affected activity calculations are checked against the new configuration.');
  }

  function begin(kind: EditableKind, record?: ProfileRecord) {
    setError('');
    setNotice('');
    const next = makeDraft(kind, isProfileDate(asOf) ? asOf : referenceDate,
      record?.value ?? effective?.inputs[kind].value, 'new', record);
    setDraft(record ? next : { ...next, to: baselineEnd(profile.records, kind) ?? '' });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError('');
    try {
      if (!isProfileDate(draft.from)) throw new Error(draft.operation === 'version'
        ? 'Choose a new effective-from date on or after the existing version start.'
        : 'Enter a valid effective-from date.');
      if (draft.operation === 'version' && draft.to && draft.to <= draft.from) {
        throw new Error('New effective start must be earlier than the next version.');
      }
      if(draft.operation==='zone-correct'){
        save(correctAthleteZoneVersion(profile,defaults,draft.zoneRecord,draft.from,draft.zoneValue));
        setAsOf(draft.from);
        setDraft(null);
        return;
      }
      if(draft.operation==='zone-new'){
        if(!isZones(draft.kind))throw new Error('Invalid zone configuration type');
        if(draft.from<draft.minimumFrom||(draft.to&&draft.from>=draft.to)){
          throw new Error('Choose a start within the selected numbered-zone version interval.');
        }
        save(createAthleteZoneVersions(profile,defaults,draft.kind,draft.from,draft.originalZones,draft.zones,()=>crypto.randomUUID()));
        setAsOf(draft.from);
        setDraft(null);
        return;
      }
      const optionalBaseline = draft.operation === 'baseline' && ['manualCP', 'manualWPrime', 'bodyMassKg'].includes(draft.kind);
      if (isZones(draft.kind)) {
        const problem = zoneDefinitionError(draft.kind, draft.zones);
        if (problem) throw new Error(problem);
      } else if (draft.kind !== 'cpMode' &&
        !(optionalBaseline && !draft.numberValue.trim()) &&
        (!draft.numberValue.trim() || !Number.isFinite(Number(draft.numberValue)) || Number(draft.numberValue) <= 0)) {
        throw new Error(labels[draft.kind][0] + ': enter a positive numeric value.');
      }
      const value = isZones(draft.kind) ? draft.zones : draft.kind === 'cpMode'
        ? draft.mode : (draft.numberValue.trim() ? Number(draft.numberValue) : null);
      if (draft.operation === 'baseline') {
        save(correctProfileBaseline(profile, draft.kind, value, draft.expectedKey, defaults));
        setDraft(null);
        return;
      }
      const isVersion = draft.operation === 'version';
      const candidate = {
        id: isVersion ? crypto.randomUUID() : draft.id ?? crypto.randomUUID(),
        revision: isVersion ? 1 : draft.revision + 1,
        kind: draft.kind,
        from: draft.from,
        to: draft.to || null,
        value,
        provenance: 'configured',
      } as ProfileRecord;
      save(applyProfileEdit(profile, draft, candidate));
      setAsOf(candidate.from);
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save athlete record');
    }
  }

  function updateHistoricalZone(update: Partial<ZoneVersionValue>) {
    setDraft(prev => prev?.operation === 'zone-correct' && prev.zoneValue
      ? { ...prev, zoneValue: { ...prev.zoneValue, ...update } } : prev);
  }

  function updateZone(index: number, update: Partial<ZoneDefinition>) {
    setDraft(prev => prev && ({
      ...prev, zones: prev.zones.map((z, i) => i === index ? { ...z, ...update } : z),
    }));
  }

  return (
    <div className="space-y-5 pt-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="athlete-as-of" className="block text-sm font-bold mb-1">Inspect profile as of</label>
          <input id="athlete-as-of" name="athleteAsOf" type="date" className={fieldClass}
            value={asOf} onChange={e => setAsOf(e.target.value)} />
          <p className="text-xs text-app-muted mt-1">Inspection only. Activity calculations use their own attributable start date. Today's reference uses {profile.fallbackTimeZone ?? 'UTC'}.</p>
        </div>
        <form onSubmit={e => {
          e.preventDefault();
          setTimezoneError('');
          try {
            const value = timezone.trim();
            if (value && !isProfileTimeZone(value)) throw new Error('Enter a valid IANA timezone, or leave it blank.');
            save(validateAthleteProfile({ ...profile, fallbackTimeZone: value || null }));
          } catch (err) { setTimezoneError(err instanceof Error ? err.message : 'Invalid timezone'); }
        }}>
          <label htmlFor="athlete-timezone" className="block text-sm font-bold mb-1">Fallback activity timezone</label>
          <div className="flex gap-2">
            <input id="athlete-timezone" name="athleteTimezone" className={fieldClass}
              placeholder="Australia/Perth" value={timezone} onChange={e => setTimezone(e.target.value)} />
            <button className={buttonClass} type="submit">Save</button>
          </div>
          <p className="text-xs text-app-muted mt-1">IANA timezone or blank. Only used when an attributable instant exists but the local date is unavailable.</p>
          {timezoneError && <p role="alert" className="mt-2 text-sm text-red-500">{timezoneError}</p>}
        </form>
      </div>

      {notice && <p role="status" className="text-sm text-app-muted">{notice}</p>}
      <h3 className="font-bold">Effective parameters</h3>
      {effective ? (
        <div className="overflow-x-auto rounded-xl border border-app-border">
          <table aria-label="Effective parameters" className="w-full text-left text-sm">
            <thead className="bg-app-bg/50 text-xs text-app-muted">
              <tr>
                <th scope="col" className="px-3 py-2">Parameter</th>
                <th scope="col" className="px-3 py-2">Value</th>
                <th scope="col" className="px-3 py-2">Version</th>
                <th scope="col" aria-label="Actions" className="px-3 py-2 text-right" />
              </tr>
            </thead>
            <tbody>
              {parameterKinds.map(kind => {
                const input = effective.inputs[kind];
                const record = 'recordId' in input ? profile.records.find(r => r.id === input.recordId) : undefined;
                return (
                  <tr key={kind} className="border-t border-app-border">
                    <th scope="row" className="px-3 py-2 font-medium">{labels[kind][0]}</th>
                    <td className="px-3 py-2">
                      <div>{displayValue(kind, input.value)}</div>
                      {input.compatibility && <div className="text-xs text-app-muted">Original 125 W; inherited 250 W compatibility input</div>}
                    </td>
                    <td className="px-3 py-2">{'recordId' in input ? input.version ?? 'Not assigned' : BASELINE_VERSION}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" className={editLinkClass} aria-label={'Create new dated ' + labels[kind][0]}
                        onClick={() => begin(kind, record)}>Edit</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p role="status" className="text-sm text-app-muted">Choose a valid inspection date.</p>}

      {draft && <form ref={editorForm} noValidate onSubmit={submit} className="space-y-3 rounded-xl border border-app-border p-4">
        <h3 className="font-bold">{draft.operation === 'baseline' ? 'Correct baseline: ' : draft.operation === 'correct' || draft.operation === 'zone-correct' ? 'Correct existing version: ' : 'Create new dated configuration: '}{labels[draft.kind][0]}</h3>
        <p className="text-xs text-app-muted">
          {draft.operation === 'baseline'
            ? 'Corrects the fallback value only, retaining version 0 and derived baseline dates. Dated versions take precedence. Blank optional values remain unknown.'
            : draft.operation === 'zone-correct'
            ? 'Corrects zone ' + draft.zoneRecord.number + ', version ' + draft.zoneRecord.version + ', without creating a new version. Compatible adjoining ranges and uniquely linked dates are corrected in the same save.'
            : draft.operation === 'zone-new'
            ? 'Every changed range receives its own new version, including the adjoining zone whose upper boundary changes. Unchanged zones retain their versions. The end date shown belongs to the selected zone.'
            : draft.operation === 'correct'
            ? 'Configuration History: correction updates the selected record without changing its version number. It does not create a new effective version.'
            : draft.operation === 'version'
              ? 'Choose an effective date on or after the existing start, within the selected interval. Saving retains the previous value, closes its interval on that date and creates the next version. A same-day change retains the previous version with identical start and end dates.'
              : 'Saving creates a dated record with the next version number for this parameter or zone type.'}
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm">Effective from (inclusive)
            <input required name="effectiveFrom" type="date" readOnly={draft.operation === 'baseline'} className={fieldClass} value={draft.from}
              onChange={e => setDraft({ ...draft, from: e.target.value })} />
          </label>
          <label className="text-sm">Effective to (derived; blank = open)
            <input name="effectiveTo" type="date" readOnly className={fieldClass} value={draft.to}
              aria-describedby="profile-end-help" />
          </label>
          <p id="profile-end-help" className="text-xs text-app-muted sm:col-span-2">End dates are determined by the next version. The final version is open.</p>
        </div>
        {draft.operation === 'zone-correct' ? (
          draft.zoneValue ? <div className="grid sm:grid-cols-3 gap-2">
            <label className="text-xs">Zone name<input className={fieldClass} value={draft.zoneValue.name} onChange={e=>updateHistoricalZone({name:e.target.value})} /></label>
            <label className="text-xs">Lower boundary %<input className={fieldClass} type="number" step="any" min="0" readOnly={draft.zoneRecord.number===1 && draft.zoneValue.percentMin===0} value={Number.isFinite(draft.zoneValue.percentMin)?draft.zoneValue.percentMin:''} onChange={e=>updateHistoricalZone({percentMin:e.target.valueAsNumber})} /></label>
            <label className="text-xs">Colour<input className={fieldClass} type="color" value={draft.zoneValue.color} onChange={e=>updateHistoricalZone({color:e.target.value})} /></label>
            <p className="text-xs text-app-muted sm:col-span-3">Compatible adjoining upper boundaries are corrected in place. A uniquely linked adjoining date can move with this record. Conflicting intervals or ambiguous same-day corrections prevent saving.</p>
          </div> : <p className="text-sm">This version records an absent zone. Its effective start may be corrected, or the version deleted from Configuration History.</p>
        ) : isZones(draft.kind) ? (
          <div className="space-y-3">
            <p className="text-xs text-app-muted">Edit lower boundaries; the preceding upper boundary follows automatically. Upper boundaries are read-only. Zone 1 starts at 0%. The terminal range is retained; power maximum 999 represents the open upper range.</p>
            {draft.zones.map((zone, index) => (
              <div key={index} className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded border border-app-border p-2">
                <label className="text-xs">Zone name<input required className={fieldClass} name={'zoneName' + index} readOnly={draft.operation === 'baseline' && draft.focusZoneIndex !== index} value={zone.name} onChange={e => updateZone(index, { name: e.target.value })} /></label>
                <label className="text-xs">Lower boundary %<input required className={fieldClass} name={'zoneMin' + index} type="number" step="any" min="0" readOnly={(index === 0 && zone.percentMin === 0) || (draft.operation === 'baseline' && draft.focusZoneIndex !== index)} value={Number.isFinite(zone.percentMin) ? zone.percentMin : ''} onChange={e => {
                  const lower = e.target.valueAsNumber;
                  setDraft(prev => prev && ({ ...prev, zones: updateZoneLowerBoundary(prev.zones, index, lower) }));
                }} /></label>
                <label className="text-xs">Upper boundary % (derived)<input readOnly className={fieldClass + ' opacity-70'} name={'zoneMax' + index} value={Number.isFinite(zone.percentMax) ? (zone.percentMax === 999 ? '∞' : String(zone.percentMax)) : ''} /></label>
                <label className="text-xs">Colour<input className={fieldClass} name={'zoneColour' + index} type="color" disabled={draft.operation === 'baseline' && draft.focusZoneIndex !== index} value={zone.color} onChange={e => updateZone(index, { color: e.target.value })} /></label>
                {draft.operation === 'zone-new' && <button type="button" disabled={draft.zones.length <= 1} className={buttonClass + ' disabled:opacity-50'} onClick={() => {
                  try { setDraft({ ...draft, zones: removeZone(draft.zones, index) }); setError(''); }
                  catch (err) { setError(err instanceof Error ? err.message : 'Unable to remove zone'); }
                }}>Remove zone</button>}
              </div>
            ))}
            {draft.operation === 'zone-new' && <button type="button" className={buttonClass} onClick={() => {
              try { setDraft({ ...draft, zones: appendZone(draft.zones) }); setError(''); }
              catch (err) { setError(err instanceof Error ? err.message : 'Unable to add zone'); }
            }}>Add zone</button>}
          </div>
        ) : draft.kind === 'cpMode' ? (
          <label className="text-sm">Analysis mode
            <select name="profileCpMode" className={fieldClass} value={draft.mode}
              onChange={e => setDraft({ ...draft, mode: e.target.value === 'manual' ? 'manual' : 'estimated' })}>
              <option value="manual">Manual</option><option value="estimated">Estimated</option>
            </select>
          </label>
        ) : (
          <label className="text-sm">{labels[draft.kind][0]} ({labels[draft.kind][1]})
            <input required={!(draft.operation === 'baseline' && ['manualCP', 'manualWPrime', 'bodyMassKg'].includes(draft.kind))} name="profileValue" className={fieldClass} type="number" step="any"
              value={draft.numberValue} onChange={e => setDraft({ ...draft, numberValue: e.target.value })} />
          </label>
        )}
        {error && <p ref={recordError} role="alert" tabIndex={-1} className="rounded-lg border border-red-500 p-3 text-sm text-red-500">Record not saved: {error}</p>}
        <div className="flex gap-2">
          <button type="submit" className={buttonClass + ' bg-orange-500 text-black'}>{draft.operation === 'correct' || draft.operation === 'baseline' || draft.operation === 'zone-correct' ? 'Save correction' : 'Save new version'}</button>
          <button type="button" className={buttonClass} onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
        </div>
      </form>}
    </div>
  );
}
