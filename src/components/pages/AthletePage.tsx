import React, { useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { UserRound, History } from 'lucide-react';
import { SectionHeader } from '../ui/SectionHeader';
import type { AthleteProfile } from '../../lib/athleteProfile';
import type { LegacyProfileDefaults } from '../../lib/athleteProfileStorage';
import { AthleteProfileEditor, AthleteConfigurationHistory } from './AthleteProfileEditor';
import type { HistoryEditRequest } from '../../lib/athleteProfileHistory';

type Panel = { expanded: boolean; setExpanded: (value: boolean) => void };

interface AthletePageProps {
  profile: AthleteProfile;
  defaults: LegacyProfileDefaults;
  referenceDate: string;
  onSaveProfile: (candidate: AthleteProfile) => void;
  activityDuration: number;
  activityDistance: number;
  activityCount: number;
  physiology: Panel;
  configurationHistory: Panel;
}

function SettingPanel({ title, icon, panel, children }: {
  title: string;
  icon: React.ComponentProps<typeof SectionHeader>['icon'];
  panel: Panel;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-app-card border border-app-border rounded-3xl p-4 sm:p-8">
      <SectionHeader hideToggle icon={icon} title={title} isExpanded={panel.expanded} onToggle={() => panel.setExpanded(!panel.expanded)} />
      <AnimatePresence>
        {panel.expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {children}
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
  const [historyEditRequest, setHistoryEditRequest] = useState<HistoryEditRequest | null>(null);
  const consumeHistoryEdit = useCallback(() => setHistoryEditRequest(null), []);
  function editHistoryRecord(request: HistoryEditRequest) {
    p.physiology.setExpanded(true);
    setHistoryEditRequest(request);
  }
  return (
    <div className="space-y-6">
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
      <SettingPanel title="Athlete configuration" icon={UserRound} panel={p.physiology}>
        <AthleteProfileEditor profile={p.profile} defaults={p.defaults} referenceDate={p.referenceDate} onSave={p.onSaveProfile} historyEditRequest={historyEditRequest} onHistoryEditConsumed={consumeHistoryEdit} />
      </SettingPanel>
      <SettingPanel title="Parameter History" icon={History} panel={p.configurationHistory}>
        <AthleteConfigurationHistory profile={p.profile} defaults={p.defaults} onEditRecord={editHistoryRecord} onSaveProfile={p.onSaveProfile} />
      </SettingPanel>
    </div>
  );
}
