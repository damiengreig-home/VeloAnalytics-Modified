import { useState } from 'react';
import type { ZoneDefinition } from '../../types';
import type { AthleteProfile } from '../../lib/athleteProfile';
import type { GlobalZoneKind } from '../../lib/globalZoneConfiguration';
import { TrainingZoneEditor } from '../pages/TrainingZoneEditor';

interface TrainingZoneConfigurationProps {
  profile: AthleteProfile;
  powerZones: ZoneDefinition[];
  hrZones: ZoneDefinition[];
  setPowerZones: (zones: ZoneDefinition[]) => void;
  setHrZones: (zones: ZoneDefinition[]) => void;
}

/** Settings owns the global zone policy; physiological history remains on Athlete. */
export function TrainingZoneConfiguration(p: TrainingZoneConfigurationProps) {
  const [expanded, setExpanded] = useState<Partial<Record<GlobalZoneKind, number>>>({});
  function toggleEditor(kind: GlobalZoneKind) {
    setExpanded(previous => ({ ...previous, [kind]: previous[kind] === undefined ? 0 : undefined }));
  }
  return (
    <section aria-label="Training Zone Configuration" className="space-y-3">
      <h3 className="font-bold">Training Zone Configuration</h3>
      <p className="text-xs text-app-muted mb-3">Global percentage ranges apply to every activity using its effective CP or maximum heart rate.</p>
      {p.profile.retiredZoneConfiguration && <p className="text-xs text-app-muted mb-3">Previous dated zone configuration was retired using the ranges effective on {p.profile.retiredZoneConfiguration.referenceDate}. Its history is retained in configuration exports.</p>}
      <div className="space-y-5">
        {([{ kind: 'powerZoneDefinitions', label: 'Power Zone', unit: '% CP', zones: p.powerZones },
          { kind: 'hrZoneDefinitions', label: 'Heart Rate Zone', unit: '% max HR', zones: p.hrZones }] as const).map(group => (
          <div key={group.kind}>
            <h4 className="font-bold mb-2">{group.label} <span className="text-xs font-normal text-app-muted">({group.unit})</span></h4>
            <div className="overflow-x-auto rounded-xl border border-app-border">
              <table aria-label={group.label} className="w-full min-w-[400px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[22%]" />
                  <col className="w-[48%]" />
                  <col className="w-[30%]" />
                </colgroup>
                <thead className="bg-app-bg/50 text-xs text-app-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2">Zone number</th>
                    <th scope="col" className="px-3 py-2">Zone title</th>
                    <th scope="col" className="px-3 py-2">Zone percent range</th>
                  </tr>
                </thead>
                <tbody>
                  {group.zones.map((zone, index) => (
                    <tr key={group.kind + '-' + index} className="border-t border-app-border">
                      <td className="px-3 py-2 tabular-nums">{index + 1}</td>
                      <th scope="row" className="px-3 py-2 font-medium">
                        <span className="flex items-center gap-2"><span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: zone.color }} /><span className="min-w-0 break-words">{zone.name.replace(/^Z\d+\s+/i, '')}</span></span>
                      </th>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{Number.isFinite(zone.percentMin) ? zone.percentMin + '%' : 'Invalid'} to {zone.percentMax >= 999 ? '∞' : Number.isFinite(zone.percentMax) ? zone.percentMax + '%' : 'Invalid'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" aria-expanded={expanded[group.kind] !== undefined}
              aria-controls={group.kind + '-editor'} onClick={() => toggleEditor(group.kind)}
              className="mt-3 w-full text-left rounded-lg border border-app-border px-3 py-2 font-bold text-sm text-orange-500 focus-visible:outline focus-visible:outline-2">
              Edit {group.label}s {expanded[group.kind] === undefined ? '▾' : '▴'}
            </button>
            {expanded[group.kind] !== undefined && <div id={group.kind + '-editor'}>
              <TrainingZoneEditor kind={group.kind} index={expanded[group.kind]!} zones={group.zones}
                onChange={group.kind === 'powerZoneDefinitions' ? p.setPowerZones : p.setHrZones} />
            </div>}
          </div>
        ))}
      </div>
    </section>
  );
}
