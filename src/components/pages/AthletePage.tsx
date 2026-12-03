import React, { useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { UserRound, ChartBar, Bike, History } from 'lucide-react';
import { SectionHeader } from '../ui/SectionHeader';
import type { Equipment, ZoneDefinition } from '../../types';
import type { AthleteProfile } from '../../lib/athleteProfile';
import type { LegacyProfileDefaults } from '../../lib/athleteProfileStorage';
import { AthleteProfileEditor, AthleteConfigurationHistory } from './AthleteProfileEditor';
import { TrainingZoneEditor } from './TrainingZoneEditor';
import type { GlobalZoneKind } from '../../lib/globalZoneConfiguration';
import type { HistoryEditRequest } from '../../lib/athleteProfileHistory';

type EditTab = 'general' | 'zones' | 'equipment';
type Panel = { expanded: boolean; setExpanded: (value: boolean) => void };

interface AthletePageProps {
  profile: AthleteProfile;
  defaults: LegacyProfileDefaults;
  referenceDate: string;
  onSaveProfile: (candidate: AthleteProfile) => void;
  activityDuration: number;
  activityDistance: number;
  powerZones: ZoneDefinition[];
  hrZones: ZoneDefinition[];
  equipment: Equipment[];
  activeBikeId: string;
  activityCount: number;
  physiology: Panel;
  configurationHistory: Panel;
  zones: Panel;
  equipmentPanel: Panel;
  onEdit: (tab: EditTab) => void;
}

function SettingPanel({ title, icon, panel, tab, onEdit, children }: {
  title: string;
  icon: React.ComponentProps<typeof SectionHeader>['icon'];
  panel: Panel;
  tab: EditTab;
  onEdit?: AthletePageProps['onEdit'];
  children: React.ReactNode;
}) {
  return (
    <section className="bg-app-card border border-app-border rounded-3xl p-4 sm:p-8">
      <SectionHeader icon={icon} title={title} isExpanded={panel.expanded} onToggle={() => panel.setExpanded(!panel.expanded)} />
      <AnimatePresence>
        {panel.expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {children}
            {onEdit && <button type="button" onClick={() => onEdit(tab)} className="mt-4 rounded-full border border-app-border px-4 py-2.5 text-sm font-bold text-orange-500">Edit {title.toLowerCase()}</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Value({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><dt className="text-[10px] uppercase tracking-widest font-bold text-app-muted">{label}</dt><dd className="mt-1 font-bold">{value ?? 'Not configured'}</dd></div>;
}

export function AthletePage(p: AthletePageProps) {
  const [zoneEditRequest, setZoneEditRequest] = useState<{ kind: GlobalZoneKind; index: number } | null>(null);
  const [zoneNotice, setZoneNotice] = useState('');
  const [historyEditRequest, setHistoryEditRequest] = useState<HistoryEditRequest | null>(null);
  const consumeHistoryEdit = useCallback(() => setHistoryEditRequest(null), []);
  function editHistoryRecord(request: HistoryEditRequest) {
    p.physiology.setExpanded(true);
    setZoneEditRequest(null);
    setHistoryEditRequest(request);
  }
  function editZone(kind: GlobalZoneKind, index: number) {
    setZoneNotice('');
    setZoneEditRequest({ kind, index });
  }
  return (
    <div className="space-y-6">
      <SettingPanel title="Athlete configuration" icon={UserRound} panel={p.physiology} tab="general">
        <AthleteProfileEditor profile={p.profile} defaults={p.defaults} referenceDate={p.referenceDate} onSave={p.onSaveProfile} historyEditRequest={historyEditRequest} onHistoryEditConsumed={consumeHistoryEdit} />
      </SettingPanel>
      <SettingPanel title="Training Zone Configuration" icon={ChartBar} panel={p.zones} tab="zones">
        <p className="text-xs text-app-muted mb-3">Global percentage ranges apply to every activity using its effective CP or maximum heart rate.</p>
        {p.profile.retiredZoneConfiguration && <p className="text-xs text-app-muted mb-3">Previous dated zone configuration was retired using the ranges effective on {p.profile.retiredZoneConfiguration.referenceDate}. Its history is retained in configuration exports.</p>}
        <div className="space-y-5">
          {([{ kind: 'powerZoneDefinitions', label: 'Power Zone', unit: '% CP', zones: p.powerZones },
            { kind: 'hrZoneDefinitions', label: 'Heart Rate Zone', unit: '% max HR', zones: p.hrZones }] as const).map(group => (
            <div key={group.kind}>
              <h4 className="font-bold mb-2">{group.label} <span className="text-xs font-normal text-app-muted">({group.unit})</span></h4>
              <div className="overflow-x-auto rounded-xl border border-app-border">
                <table aria-label={group.label} className="w-full text-left text-sm">
                  <thead className="bg-app-bg/50 text-xs text-app-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2">Zone number</th>
                      <th scope="col" className="px-3 py-2">Zone title</th>
                      <th scope="col" className="px-3 py-2">Zone percent range</th>
                      <th scope="col" aria-label="Actions" className="px-3 py-2 text-right" />
                    </tr>
                  </thead>
                  <tbody>
                    {group.zones.map((zone, index) => (
                      <tr key={group.kind + '-' + index} className="border-t border-app-border">
                        <td className="px-3 py-2 tabular-nums">{index + 1}</td>
                        <th scope="row" className="px-3 py-2 font-medium">
                          <span className="flex items-center gap-2"><span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: zone.color }} />{zone.name.replace(/^Z\d+\s+/i, '')}</span>
                        </th>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums">{zone.percentMin}% to {zone.percentMax >= 999 ? '∞' : zone.percentMax + '%'}</td>
                        <td className="px-3 py-2 text-right">
                          <button type="button" aria-label={'Edit ' + group.label + ' ' + (index + 1)} onClick={() => editZone(group.kind, index)}
                            className="text-xs font-bold text-orange-500 underline focus-visible:outline focus-visible:outline-2">Edit</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
        {zoneNotice && <p role="status" className="text-sm text-app-muted mt-3">{zoneNotice}</p>}
        {zoneEditRequest && <TrainingZoneEditor key={zoneEditRequest.kind + ':' + zoneEditRequest.index} profile={p.profile} kind={zoneEditRequest.kind} index={zoneEditRequest.index}
          onSave={candidate => { p.onSaveProfile(candidate); setZoneNotice('Zone configuration saved. Affected calculations are checked against the new policy.'); }} onClose={() => setZoneEditRequest(null)} />}
      </SettingPanel>
      <SettingPanel title="Parameter History" icon={History} panel={p.configurationHistory} tab="general">
        <AthleteConfigurationHistory profile={p.profile} defaults={p.defaults} onEditRecord={editHistoryRecord} onSaveProfile={p.onSaveProfile} />
      </SettingPanel>
      <SettingPanel title="Equipment" icon={Bike} panel={p.equipmentPanel} tab="equipment" onEdit={p.onEdit}>
        {p.equipment.length === 0 ? <p className="text-sm text-app-muted">No equipment configured.</p> : (
          <div className="grid md:grid-cols-2 gap-4">
            {p.equipment.map(bike => (
              <div key={bike.id} className="border border-app-border rounded-2xl p-4">
                <h4 className="font-bold">{bike.name}{bike.id === p.activeBikeId ? ' (active)' : ''}</h4>
                <dl className="mt-3 grid grid-cols-2 gap-4">
                  <Value label="Bike weight" value={bike.bikeWeight + ' KG'} />
                  <Value label="Starting odometer" value={Math.round(bike.startingMileage / 1000) + ' KM'} />
                </dl>
              </div>
            ))}
          </div>
        )}
      </SettingPanel>
      <section className="bg-app-card border border-app-border rounded-3xl p-6">
        <h3 className="font-bold">Athlete summary</h3>
        <p className="text-sm text-app-muted mt-2">{p.activityCount === 0 ? 'No activities recorded.' : p.activityCount + ' activities in the local catalogue.'}</p>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4">
          <Value label="Activities" value={p.activityCount} />
          <Value label="Recorded duration" value={(p.activityDuration / 3600).toFixed(1) + ' h'} />
          <Value label="Recorded distance" value={(p.activityDistance / 1000).toFixed(1) + ' km'} />
        </dl>
        <p className="text-xs text-app-muted mt-3">Catalogue totals of available recorded values, not a fitness assessment.</p>
      </section>
    </div>
  );
}
