import React, { useState, useEffect, useRef } from 'react';
import { isProfileDate, isProfileTimeZone, putProfileRecord, validateAthleteProfile, zoneDefinitionError } from '../../lib/athleteProfile';
import type { AthleteProfile, ProfileKind, ProfileRecord } from '../../lib/athleteProfile';
import { snapshotForReferenceDate } from '../../lib/athleteCalculationProfile';
import type { LegacyProfileDefaults } from '../../lib/athleteProfileStorage';
import type { ZoneDefinition } from '../../types';
import { updateZoneLowerBoundary, appendZone, removeZone } from '../../lib/zoneEditing';
import { configurationHistoryRows } from '../../lib/athleteProfileHistory';
import { createProfileVersion } from '../../lib/athleteProfileVersion';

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
const isZones = (kind: ProfileKind): kind is ZoneProfileKind => kind === 'powerZoneDefinitions' || kind === 'hrZoneDefinitions';
type EditableKind = keyof typeof labels;
const isEditable = (kind: ProfileKind): kind is EditableKind => Object.prototype.hasOwnProperty.call(labels, kind);

interface Draft {
  id: string | null;
  revision: number;
  operation: 'add' | 'correct' | 'version';
  originalFrom: string;
  originalTo: string;
  suggestedFrom: string;
  kind: EditableKind;
  focusZoneIndex?: number;
  from: string;
  to: string;
  numberValue: string;
  mode: 'manual' | 'estimated';
  zones: ZoneDefinition[];
}
function makeDraft(kind: EditableKind, from: string, value: unknown, record?: ProfileRecord): Draft {
  return {
    id: record?.id ?? null, revision: record?.revision ?? 0,
    operation: record ? 'correct' : 'add',
    originalFrom: record?.from ?? '', originalTo: record?.to ?? '',
    suggestedFrom: record && from > record.from && (record.to === null || from < record.to) ? from : '',
    kind, from: record?.from ?? from, to: record?.to ?? '',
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

export function AthleteConfigurationHistory({ profile, onEditRecord }: {
  profile: AthleteProfile;
  onEditRecord: (recordId: string) => void;
}) {
  const visibleRecords = profile.records.filter(record => isEditable(record.kind));
  const { parameterRows, zoneRows } = configurationHistoryRows(visibleRecords, labels);
  const editAction = (record: ProfileRecord, description: string) => (
    <button type="button" className="mt-1 block text-xs font-bold text-orange-500 underline focus-visible:outline focus-visible:outline-2"
      aria-label={'Edit or close ' + description + ' from ' + record.from}
      onClick={() => onEditRecord(record.id)}>Edit / close</button>
  );
  return (
    <div className="space-y-5">
      <p className="text-xs text-app-muted">Intervals are inclusive at the start and exclusive at the end. New effective versions automatically close the preceding interval and retain its value. Corrections update the selected interval in place. Gaps use labelled compatibility values or remain unknown.</p>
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
            </tr>
          </thead>
          <tbody>
            {parameterRows.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-3 text-app-muted">No dated parameter records configured.</td></tr>
            ) : parameterRows.map(({ record, parameter, unit }) => (
              <tr key={record.id} className="border-t border-app-border align-top">
                <th scope="row" className="px-3 py-2 font-medium">
                  {parameter}
                  {editAction(record, parameter)}
                </th>
                <td className="px-3 py-2">
                  {String(record.value)}{unit ? ' ' + unit : ''}
                  <div className="text-xs text-app-muted">{record.provenance}</div>
                  {record.sourceActivityId && <div className="text-xs text-app-muted">Source activity: {record.sourceActivityId}</div>}
                </td>
                <td className="px-3 py-2 tabular-nums">{record.version ?? 'Not assigned'}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{record.from}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{record.to ?? 'Open'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4 className="font-bold">Zone History</h4>
      <p className="text-xs text-app-muted">Edit / close opens the complete dated zone set, retaining shared boundaries and validation.</p>
      <div className="overflow-x-auto rounded-xl border border-app-border">
        <table aria-label="Zone History" className="w-full text-left text-sm">
          <thead className="bg-app-bg/50 text-xs text-app-muted">
            <tr>
              <th scope="col" className="px-3 py-2">Type</th>
              <th scope="col" className="px-3 py-2">Zone number</th>
              <th scope="col" className="px-3 py-2">Zone title</th>
              <th scope="col" className="px-3 py-2">Zone percent range</th>
              <th scope="col" className="px-3 py-2 whitespace-nowrap">Start date</th>
              <th scope="col" className="px-3 py-2 whitespace-nowrap">End date</th>
            </tr>
          </thead>
          <tbody>
            {zoneRows.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-3 text-app-muted">No dated zone records configured.</td></tr>
            ) : zoneRows.map(({ record, type, number, zone }) => (
              <tr key={record.id + '-' + number} className="border-t border-app-border align-top">
                <td className="px-3 py-2 text-app-muted">
                  {type}
                  <div className="text-xs">{record.provenance} · version {record.version ?? 'Not assigned'}</div>
                  {record.sourceActivityId && <div className="text-xs">Source activity: {record.sourceActivityId}</div>}
                </td>
                <td className="px-3 py-2 tabular-nums">{number}</td>
                <th scope="row" className="px-3 py-2 font-medium">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: zone.color }} />
                    {zone.name.replace(/^Z\d+\s+/i, '')}
                  </span>
                  {editAction(record, type + ' zone ' + number)}
                </th>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{zone.percentMin}% to {zone.percentMax >= 999 ? '∞' : zone.percentMax + '%'}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{record.from}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{record.to ?? 'Open'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
  historyEditRequest: string | null;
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
    const record = 'recordId' in input ? profile.records.find(r => r.id === input.recordId) : undefined;
    setAsOf(date);
    setError('');
    setNotice('');
    const next = makeDraft(kind, date, input.value, record);
    setDraft({ ...next, ...(next.suggestedFrom ? { operation: 'version' as const, from: next.suggestedFrom } : {}), focusZoneIndex: index });
    onZoneEditConsumed();
  }, [zoneEditRequest, profile, defaults, onZoneEditConsumed]);

  // A historical edit uses its own interval, even when the current
  // configuration panel was collapsed or inspecting a different date.
  useEffect(() => {
    if (!historyEditRequest) return;
    const record = profile.records.find(r => r.id === historyEditRequest);
    if (record && isEditable(record.kind)) {
      setAsOf(record.from);
      setError('');
      setNotice('');
      setDraft(makeDraft(record.kind, record.from, record.value, record));
    }
    onHistoryEditConsumed();
  }, [historyEditRequest, profile, onHistoryEditConsumed]);

  useEffect(() => {
    if (!draft || !editorForm.current) return;
    const target = draft.focusZoneIndex === undefined
      ? editorForm.current.querySelector<HTMLInputElement>('[name="effectiveFrom"]')
      : editorForm.current.querySelector<HTMLInputElement>('[name="zoneName' + draft.focusZoneIndex + '"]');
    editorForm.current.scrollIntoView({ block: 'nearest' });
    target?.focus({ preventScroll: true });
  }, [draft?.kind, draft?.id, draft?.focusZoneIndex]);

  function save(candidate: AthleteProfile) {
    onSave(candidate);
    setError('');
    setNotice('Profile saved. Affected activity calculations are checked against the new configuration.');
  }

  function begin(kind: EditableKind, record?: ProfileRecord) {
    setError('');
    setNotice('');
    const next = makeDraft(kind, isProfileDate(asOf) ? asOf : referenceDate,
      record?.value ?? effective?.inputs[kind].value, record);
    setDraft(next.suggestedFrom ? { ...next, operation: 'version', from: next.suggestedFrom } : next);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError('');
    try {
      if (!isProfileDate(draft.from)) throw new Error('Enter a valid effective-from date.');
      if (draft.to && (!isProfileDate(draft.to) || draft.to <= draft.from)) {
        throw new Error('Effective-to date must be later than effective-from date.');
      }
      if (isZones(draft.kind)) {
        const problem = zoneDefinitionError(draft.kind, draft.zones);
        if (problem) throw new Error(problem);
      } else if (draft.kind !== 'cpMode' &&
        (!draft.numberValue.trim() || !Number.isFinite(Number(draft.numberValue)) || Number(draft.numberValue) <= 0)) {
        throw new Error(labels[draft.kind][0] + ': enter a positive numeric value.');
      }
      const value = isZones(draft.kind) ? draft.zones : draft.kind === 'cpMode'
        ? draft.mode : (draft.numberValue.trim() ? Number(draft.numberValue) : NaN);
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
      if (isVersion) {
        if (!draft.id) throw new Error('Select an existing record to create a new version.');
        save(createProfileVersion(profile, draft.id, draft.revision, candidate));
      } else {
        save(putProfileRecord(profile, candidate));
      }
      setAsOf(candidate.from);
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save athlete record');
    }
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
                <th scope="col" className="px-3 py-2 text-right">Edit</th>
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
                      <div className="text-xs text-app-muted">{input.provenance === 'legacy' ? 'Undated legacy fallback' : input.provenance}</div>
                      {input.compatibility && <div className="text-xs text-app-muted">Original 125 W; inherited 250 W compatibility input</div>}
                    </td>
                    <td className="px-3 py-2">{'recordId' in input ? input.version ?? 'Not assigned' : 'Not dated'}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" className={buttonClass} aria-label={(record ? 'Edit ' : 'Add dated ') + labels[kind][0]}
                        onClick={() => begin(kind, record)}>{record ? 'Edit' : 'Add'}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p role="status" className="text-sm text-app-muted">Choose a valid inspection date.</p>}

      {draft && <form ref={editorForm} noValidate onSubmit={submit} className="space-y-3 rounded-xl border border-app-border p-4">
        <h3 className="font-bold">{labels[draft.kind][0]}</h3>
        {draft.id && (
          <div className="space-y-2">
            <label className="text-sm">Change type
              <select name="profileChangeType" className={fieldClass} value={draft.operation}
                onChange={e => {
                  const operation = e.target.value === 'version' ? 'version' : 'correct';
                  setDraft({ ...draft, operation,
                    from: operation === 'version' ? draft.suggestedFrom : draft.originalFrom,
                    to: draft.originalTo });
                  setError('');
                }}>
                <option value="version">New effective version (retain previous value)</option>
                <option value="correct">Correct / close existing interval</option>
              </select>
            </label>
            <p className="text-xs text-app-muted">
              {draft.operation === 'version'
                ? 'Choose a later date within the selected interval. Saving closes the previous version on that date and inserts a new record, retaining the existing end boundary.'
                : 'Correction updates the value or dates of this exact record without changing its version number. It does not create a new effective version.'}
            </p>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm">Effective from (inclusive)
            <input required name="effectiveFrom" type="date" className={fieldClass} value={draft.from}
              onChange={e => setDraft({ ...draft, from: e.target.value })} />
          </label>
          <label className="text-sm">Effective to (exclusive; blank = open)
            <input name="effectiveTo" type="date" readOnly={draft.operation === 'version'} className={fieldClass} value={draft.to}
              onChange={e => setDraft({ ...draft, to: e.target.value })} />
          </label>
        </div>
        {isZones(draft.kind) ? (
          <div className="space-y-3">
            <p className="text-xs text-app-muted">Edit lower boundaries; the preceding upper boundary follows automatically. Upper boundaries are read-only. Zone 1 starts at 0%. The terminal range is retained; power maximum 999 represents the open upper range.</p>
            {draft.zones.map((zone, index) => (
              <div key={index} className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded border border-app-border p-2">
                <label className="text-xs">Zone name<input required className={fieldClass} name={'zoneName' + index} value={zone.name} onChange={e => updateZone(index, { name: e.target.value })} /></label>
                <label className="text-xs">Lower boundary %<input required className={fieldClass} name={'zoneMin' + index} type="number" step="any" min="0" readOnly={index === 0 && zone.percentMin === 0} value={Number.isFinite(zone.percentMin) ? zone.percentMin : ''} onChange={e => {
                  const lower = e.target.valueAsNumber;
                  setDraft(prev => prev && ({ ...prev, zones: updateZoneLowerBoundary(prev.zones, index, lower) }));
                }} /></label>
                <label className="text-xs">Upper boundary % (derived)<input readOnly className={fieldClass + ' opacity-70'} name={'zoneMax' + index} value={Number.isFinite(zone.percentMax) ? (zone.percentMax === 999 ? '∞' : String(zone.percentMax)) : ''} /></label>
                <label className="text-xs">Colour<input className={fieldClass} name={'zoneColour' + index} type="color" value={zone.color} onChange={e => updateZone(index, { color: e.target.value })} /></label>
                <button type="button" disabled={draft.zones.length <= 1} className={buttonClass + ' disabled:opacity-50'} onClick={() => {
                  try { setDraft({ ...draft, zones: removeZone(draft.zones, index) }); setError(''); }
                  catch (err) { setError(err instanceof Error ? err.message : 'Unable to remove zone'); }
                }}>Remove zone</button>
              </div>
            ))}
            <button type="button" className={buttonClass} onClick={() => {
              try { setDraft({ ...draft, zones: appendZone(draft.zones) }); setError(''); }
              catch (err) { setError(err instanceof Error ? err.message : 'Unable to add zone'); }
            }}>Add zone</button>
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
            <input required name="profileValue" className={fieldClass} type="number" step="any"
              value={draft.numberValue} onChange={e => setDraft({ ...draft, numberValue: e.target.value })} />
          </label>
        )}
        {error && <p ref={recordError} role="alert" tabIndex={-1} className="rounded-lg border border-red-500 p-3 text-sm text-red-500">Record not saved: {error}</p>}
        <div className="flex gap-2">
          <button type="submit" className={buttonClass + ' bg-orange-500 text-black'}>{draft.operation === 'version' ? 'Save new version' : 'Save record'}</button>
          <button type="button" className={buttonClass} onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
        </div>
      </form>}
    </div>
  );
}
