import React, { useState, useRef, useEffect } from 'react';
import type { AthleteProfile } from '../../lib/athleteProfile';
import type { GlobalZoneKind } from '../../lib/globalZoneConfiguration';
import { saveGlobalZoneConfiguration, zoneConfigurationKey } from '../../lib/globalZoneConfiguration';
import { updateZoneLowerBoundary, appendZone, removeZone } from '../../lib/zoneEditing';
import type { ZoneDefinition } from '../../types';

const fieldClass = 'w-full rounded-lg border border-app-border bg-app-bg p-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500';
const buttonClass = 'rounded-lg border border-app-border px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500';

export function TrainingZoneEditor({ profile, kind, index, onSave, onClose }: {
  profile: AthleteProfile; kind: GlobalZoneKind; index: number;
  onSave: (candidate: AthleteProfile) => void; onClose: () => void;
}) {
  const [zones, setZones] = useState<ZoneDefinition[]>(() => structuredClone(profile.fallbacks[kind]?.value ?? []));
  const [expectedKey] = useState(() => zoneConfigurationKey(profile, kind));
  const [error, setError] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest' });
    form.current?.querySelector<HTMLInputElement>('[name="zoneName' + index + '"]')?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);

  function updateZone(position: number, update: Partial<ZoneDefinition>) {
    setZones(prev => prev.map((z, i) => i === position ? { ...z, ...update } : z));
  }
  function changeStructure(next: () => ZoneDefinition[]) {
    try { setZones(next()); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to edit zone'); }
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    try {
      onSave(saveGlobalZoneConfiguration(profile, kind, zones, expectedKey));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save zone configuration');
    }
  }
  return (
    <form ref={form} noValidate onSubmit={submit} className="space-y-3 rounded-xl border border-app-border p-4 mt-4">
      <h4 className="font-bold">Edit {kind === 'powerZoneDefinitions' ? 'power zones' : 'heart rate zones'}</h4>
      <p className="text-xs text-app-muted">These ranges apply to every activity using its effective CP or maximum heart rate. Affected activity calculations may require refresh.</p>
      <p className="text-xs text-app-muted">Edit lower boundaries; the preceding upper boundary adjusts automatically. Zone 1 starts at 0%. The final zone is unbounded.</p>
      {zones.map((zone, position) => (
        <div key={position} className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded border border-app-border p-2">
          <label className="text-xs">Zone name
            <input required className={fieldClass} name={'zoneName' + position} value={zone.name} onChange={e => updateZone(position, { name: e.target.value })} />
          </label>
          <label className="text-xs">Lower boundary %
            <input required className={fieldClass} name={'zoneMin' + position} type="number" step="any" min="0" readOnly={position === 0}
              value={Number.isFinite(zone.percentMin) ? zone.percentMin : ''} onChange={e => {
                const lower = e.target.valueAsNumber;
                setZones(prev => updateZoneLowerBoundary(prev, position, lower));
              }} />
          </label>
          <label className="text-xs">Upper boundary % (derived)
            <input readOnly className={fieldClass + ' opacity-70'} name={'zoneMax' + position}
              value={Number.isFinite(zone.percentMax) ? (zone.percentMax === 999 ? '∞' : String(zone.percentMax)) : ''} />
          </label>
          <label className="text-xs">Colour
            <input className={fieldClass} name={'zoneColour' + position} type="color" value={zone.color} onChange={e => updateZone(position, { color: e.target.value })} />
          </label>
          <button type="button" disabled={zones.length <= 1} className={buttonClass + ' disabled:opacity-50'}
            onClick={() => changeStructure(() => removeZone(zones, position))}>Remove zone</button>
        </div>
      ))}
      <button type="button" className={buttonClass} onClick={() => changeStructure(() => appendZone(zones, kind))}>Add zone</button>
      {error && <p ref={alert} role="alert" tabIndex={-1} className="rounded-lg border border-red-500 p-3 text-sm text-red-500">Configuration not saved: {error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={buttonClass + ' bg-orange-500 text-black'}>Save zone configuration</button>
        <button type="button" className={buttonClass} onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
