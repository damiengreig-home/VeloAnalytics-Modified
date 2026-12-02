import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { UserRound, ChartBar, Bike } from 'lucide-react';
import { SectionHeader } from '../ui/SectionHeader';

type EditTab = 'general' | 'zones' | 'equipment';
type Panel = { expanded: boolean; setExpanded: (value: boolean) => void };

interface AthletePageProps {
  cp: number;
  maxHR: number;
  restingHR?: number | null;
  weight: number | null;
  weightUnit: 'kg' | 'lbs';
  manualCP: number | null;
  manualWPrime: number | null;
  powerZones: number;
  hrZones: number;
  equipmentCount: number;
  activityCount: number;
  physiology: Panel;
  zones: Panel;
  equipment: Panel;
  onEdit: (tab: EditTab) => void;
}

function SettingPanel({ title, icon, panel, tab, onEdit, children }: {
  title: string;
  icon: React.ComponentProps<typeof SectionHeader>['icon'];
  panel: Panel;
  tab: EditTab;
  onEdit: AthletePageProps['onEdit'];
  children: React.ReactNode;
}) {
  return (
    <section className="bg-app-card border border-app-border rounded-3xl p-4 sm:p-8">
      <SectionHeader icon={icon} title={title} isExpanded={panel.expanded} onToggle={() => panel.setExpanded(!panel.expanded)} />
      <AnimatePresence>
        {panel.expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {children}
            <button type="button" onClick={() => onEdit(tab)} className="mt-4 rounded-full border border-app-border px-4 py-2.5 text-sm font-bold text-orange-500">Edit {title.toLowerCase()}</button>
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
      <SettingPanel title="Physiological configuration" icon={UserRound} panel={p.physiology} tab="general" onEdit={p.onEdit}>
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Value label="Current CP" value={p.cp > 0 ? p.cp + ' W' : null} />
          <Value label="Manual CP" value={p.manualCP != null ? p.manualCP + ' W' : null} />
          <Value label="Manual W' capacity" value={p.manualWPrime != null ? p.manualWPrime + ' J' : null} />
          <Value label="Maximum heart rate" value={p.maxHR > 0 ? p.maxHR + ' BPM' : null} />
          <Value label="Resting heart rate" value={p.restingHR != null ? p.restingHR + ' BPM' : null} />
          <Value label="Body mass" value={p.weight != null ? p.weight + ' ' + p.weightUnit.toUpperCase() : null} />
        </dl>
      </SettingPanel>
      <SettingPanel title="Training zones" icon={ChartBar} panel={p.zones} tab="zones" onEdit={p.onEdit}>
        <dl className="grid grid-cols-2 gap-4"><Value label="Configured power zones" value={p.powerZones} /><Value label="Configured heart rate zones" value={p.hrZones} /></dl>
      </SettingPanel>
      <SettingPanel title="Equipment" icon={Bike} panel={p.equipment} tab="equipment" onEdit={p.onEdit}>
        <dl><Value label="Configured equipment profiles" value={p.equipmentCount} /></dl>
      </SettingPanel>
      <section className="bg-app-card border border-app-border rounded-3xl p-6">
        <h3 className="font-bold">Athlete summary</h3>
        <p className="text-sm text-app-muted mt-2">{p.activityCount === 0 ? 'No activities recorded.' : p.activityCount + ' activities in the local catalogue.'} Effective-dated configuration and further athlete summary analytics are not yet implemented.</p>
      </section>
    </div>
  );
}
