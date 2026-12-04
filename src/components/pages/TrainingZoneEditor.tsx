import { useState, useRef, useEffect } from 'react';
import type { GlobalZoneKind } from '../../lib/globalZoneConfiguration';
import { updateZoneLowerBoundary, appendZone, removeZone } from '../../lib/zoneEditing';
import type { ZoneDefinition } from '../../types';

const fieldClass = 'w-full rounded-lg border border-app-border bg-app-bg p-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500';
const buttonClass = 'rounded-lg border border-app-border px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500';

export function TrainingZoneEditor({ kind, index, zones, onChange }: {
  kind: GlobalZoneKind; index: number; zones: ZoneDefinition[];
  onChange: (zones: ZoneDefinition[]) => void;
}) {
  const [error, setError] = useState('');
  const form = useRef<HTMLDivElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest' });
    form.current?.querySelector<HTMLInputElement>('[name="zoneName' + index + '"]')?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);

  function updateZone(position: number, update: Partial<ZoneDefinition>) {
    onChange(zones.map((z, i) => i === position ? { ...z, ...update } : z));
  }
  function changeStructure(next: () => ZoneDefinition[]) {
    try { onChange(next()); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to edit zone'); }
  }
  return (
    <div ref={form} className="space-y-3 rounded-xl border border-app-border p-4 mt-2">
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
                onChange(updateZoneLowerBoundary(zones, position, lower));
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
    </div>
  );
}
