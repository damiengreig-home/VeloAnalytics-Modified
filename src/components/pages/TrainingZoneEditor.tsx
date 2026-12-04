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
      <p className="text-xs text-app-muted">Boundaries are percentages. Edit lower boundaries; the preceding upper boundary adjusts automatically. Zone 1 starts at 0%. The final zone is unbounded.</p>
      <div className="overflow-x-auto rounded-lg border border-app-border">
        <table aria-label={kind === 'powerZoneDefinitions' ? 'Edit Power Zones' : 'Edit Heart Rate Zones'}
          className="w-full min-w-[540px] table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[35%]" />
            <col className="w-[19%]" />
            <col className="w-[19%]" />
            <col className="w-[15%]" />
            <col className="w-[12%]" />
          </colgroup>
          <thead className="bg-app-bg/50 text-xs text-app-muted">
            <tr>
              <th scope="col" className="px-2 py-2">Zone Name</th>
              <th scope="col" className="px-2 py-2">Lower Boundary</th>
              <th scope="col" className="px-2 py-2">Upper Boundary</th>
              <th scope="col" className="px-2 py-2">Colour</th>
              <th scope="col" aria-label="Actions" className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {zones.map((zone, position) => (
              <tr key={position} className="border-t border-app-border">
                <td className="px-2 py-2">
                  <input required aria-label={'Zone ' + (position + 1) + ' name'} className={fieldClass} name={'zoneName' + position} value={zone.name}
                    onChange={e => updateZone(position, { name: e.target.value })} />
                </td>
                <td className="px-2 py-2">
                  <input required aria-label={'Zone ' + (position + 1) + ' lower boundary (%)'} className={fieldClass} name={'zoneMin' + position}
                    type="number" step="any" min="0" readOnly={position === 0}
                    value={Number.isFinite(zone.percentMin) ? zone.percentMin : ''} onChange={e => {
                      const lower = e.target.valueAsNumber;
                      onChange(updateZoneLowerBoundary(zones, position, lower));
                    }} />
                </td>
                <td className="px-2 py-2">
                  <input readOnly aria-label={'Zone ' + (position + 1) + ' upper boundary (%)'} className={fieldClass + ' opacity-70'} name={'zoneMax' + position}
                    value={Number.isFinite(zone.percentMax) ? (zone.percentMax === 999 ? '∞' : String(zone.percentMax)) : ''} />
                </td>
                <td className="px-2 py-2">
                  <input aria-label={'Zone ' + (position + 1) + ' colour'} className={fieldClass + ' h-9 cursor-pointer p-1'} name={'zoneColour' + position}
                    type="color" value={zone.color} onChange={e => updateZone(position, { color: e.target.value })} />
                </td>
                <td className="px-2 py-2 text-right">
                  <button type="button" aria-label={'Delete zone ' + (position + 1)} disabled={zones.length <= 1}
                    className="text-xs font-bold text-orange-500 underline disabled:opacity-50 focus-visible:outline focus-visible:outline-2"
                    onClick={() => changeStructure(() => removeZone(zones, position))}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className={buttonClass} onClick={() => changeStructure(() => appendZone(zones, kind))}>Add zone</button>
      {error && <p ref={alert} role="alert" tabIndex={-1} className="rounded-lg border border-red-500 p-3 text-sm text-red-500">Configuration not saved: {error}</p>}
    </div>
  );
}
