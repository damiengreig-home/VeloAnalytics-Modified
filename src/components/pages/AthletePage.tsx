import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { UserRound, ChartBar, Bike } from 'lucide-react';
import { SectionHeader } from '../ui/SectionHeader';
import type { Equipment, ZoneDefinition } from '../../types';
import type { AthleteProfile } from '../../lib/athleteProfile';
import type { LegacyProfileDefaults } from '../../lib/athleteProfileStorage';
import { AthleteProfileEditor } from './AthleteProfileEditor';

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
  return (
    <div className="space-y-6">
      <SettingPanel title="Athlete configuration and history" icon={UserRound} panel={p.physiology} tab="general">
        <AthleteProfileEditor profile={p.profile} defaults={p.defaults} referenceDate={p.referenceDate} onSave={p.onSaveProfile} />
      </SettingPanel>
      <SettingPanel title="Current training zones" icon={ChartBar} panel={p.zones} tab="zones">
        <p className="text-xs text-app-muted mb-3">Reference date: {p.referenceDate}. Edit dated sets in Athlete configuration and history.</p>
        <div className="grid md:grid-cols-2 gap-6">
          {([{ label: 'Power zones (% CP)', zones: p.powerZones }, { label: 'Heart rate zones (% maximum HR)', zones: p.hrZones }]).map(group => (
            <div key={group.label}>
              <h4 className="font-bold text-sm mb-3">{group.label}</h4>
              <dl className="space-y-2">
                {group.zones.map((zone, index) => (
                  <div key={index} className="flex items-center justify-between gap-2 text-sm border-b border-app-border pb-2">
                    <dt className="flex items-center gap-2"><span aria-hidden="true" className="w-3 h-3 rounded-full" style={{ backgroundColor: zone.color }} />{zone.name}</dt>
                    <dd>{zone.percentMin}% to {zone.percentMax >= 999 ? '∞' : zone.percentMax + '%'}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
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
