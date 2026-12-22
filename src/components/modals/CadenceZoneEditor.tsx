import type { CadenceZone } from '../../lib/cadenceZones';

const inputClass = 'w-full rounded-lg border border-app-border bg-app-bg p-2 text-sm';

export function CadenceZoneEditor({ zones, onChange }: {
  zones: CadenceZone[];
  onChange: (zones: CadenceZone[]) => void;
}) {
  function update(index: number, changes: Partial<CadenceZone>) {
    onChange(zones.map((zone, i) => i === index ? { ...zone, ...changes } : zone));
  }

  function addZone() {
    let number = zones.length + 1;
    while (zones.some(zone => zone.name.trim().toLowerCase() === 'zone ' + number)) number++;
    onChange([...zones, { name: 'Zone ' + number, minimumRpm: zones.length ? NaN : 0, color: '#0891b2' }]);
  }

  function removeZone(index: number) {
    onChange(zones.filter((_, i) => i !== index).map((zone, i) => i === 0 ? { ...zone, minimumRpm: 0 } : zone));
  }

  return (
    <section className="space-y-3" aria-label="Cycling cadence zones">
      <h4 className="font-bold">Cycling cadence zones (RPM)</h4>
      <p className="text-xs text-app-muted">Measured 0 RPM is Coasting. Positive ranges start above zero. Each upper boundary is the start of the next range.</p>
      {zones.length === 0 ? <p className="text-sm text-app-muted">Cadence zones are unconfigured.</p> :
        <div className="overflow-x-auto rounded-lg border border-app-border">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="bg-app-bg/50 text-xs text-app-muted">
              <tr>
                <th scope="col" className="p-2">Zone name</th>
                <th scope="col" className="p-2">Lower RPM</th>
                <th scope="col" className="p-2">Upper RPM</th>
                <th scope="col" className="p-2">Colour</th>
                <th scope="col" className="p-2" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {zones.map((zone, index) => (
                <tr key={index} className="border-t border-app-border">
                  <td className="p-2"><input className={inputClass} aria-label={'Cadence zone ' + (index + 1) + ' name'}
                    value={zone.name} onChange={event => update(index, { name: event.target.value })} /></td>
                  <td className="p-2"><input className={inputClass} aria-label={'Cadence zone ' + (index + 1) + ' lower RPM'}
                    type="number" min="0" step="any" readOnly={index === 0}
                    value={Number.isFinite(zone.minimumRpm) ? zone.minimumRpm : ''}
                    onChange={event => update(index, { minimumRpm: event.target.valueAsNumber })} /></td>
                  <td className="p-2 tabular-nums">{index === zones.length - 1 ? 'Open' :
                    Number.isFinite(zones[index + 1].minimumRpm) ? zones[index + 1].minimumRpm : '—'}</td>
                  <td className="p-2"><input aria-label={'Cadence zone ' + (index + 1) + ' colour'} type="color"
                    value={zone.color} onChange={event => update(index, { color: event.target.value })} /></td>
                  <td className="p-2"><button type="button" aria-label={'Delete cadence zone ' + (index + 1)}
                    className="font-bold text-orange-500 underline" onClick={() => removeZone(index)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      <button type="button" className="rounded-lg border border-app-border px-3 py-2 text-sm font-bold"
        onClick={addZone}>Add cadence zone</button>
    </section>
  );
}
