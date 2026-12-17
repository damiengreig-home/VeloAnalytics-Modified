import React, { useState } from 'react';
import { getZonesFromDefinitions } from '../../services/metrics';
import { motion, AnimatePresence } from 'motion/react';
import { Zap, Image } from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart, 
  CartesianGrid, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  Line,
  ReferenceArea
} from 'recharts';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { ActivitySummary, PowerCurvePoint, ZoneDefinition } from '../../types';
import { exportComponentAsImage } from '../../lib/chartExport';
import { METRIC_COLORS } from '../../constants/metricColors';

interface PowerCurveAnalysisProps {
  panelAction?: React.ReactNode;
  chartHeight?: number;
  isPowerCurveExpanded: boolean;
  setIsPowerCurveExpanded: (expanded: boolean) => void;
  selectedHistoryIds: string[];
  setSelectedHistoryIds: (ids: string[]) => void;
  summary: ActivitySummary | null;
  allTimeBestCurve: PowerCurvePoint[];
  rolling90DayBestCurve: PowerCurvePoint[];
  getComparisonCurves: () => { id: string, name: string, curve: PowerCurvePoint[] }[];
  mmpCurveRef: React.RefObject<HTMLDivElement>;
  theme: 'light' | 'dark';
  zoneReference: { cp: number; date: string | null; definitions: ZoneDefinition[]; label: string };
}

export const PowerCurveAnalysis: React.FC<PowerCurveAnalysisProps> = ({
  isPowerCurveExpanded,
  setIsPowerCurveExpanded,
  selectedHistoryIds,
  setSelectedHistoryIds,
  summary,
  allTimeBestCurve,
  rolling90DayBestCurve,
  getComparisonCurves,
  mmpCurveRef,
  theme,
  zoneReference,
  panelAction, chartHeight = 400
}) => {
  const [showPowerZones, setShowPowerZones] = useState(false);
  const validReference = Number.isFinite(zoneReference.cp) && zoneReference.cp > 0 && !!zoneReference.date;
  const zones = validReference && showPowerZones ? getZonesFromDefinitions(zoneReference.definitions, zoneReference.cp) : [];
  const exportActions: ExportAction[] = [
    {
      label: 'Full Panel (PNG)',
      icon: Image,
      onClick: async () => {
        if (mmpCurveRef.current) {
          const fileName = `Velo_PowerCurve_${summary?.name || 'History'}_${new Date().getTime()}.png`;
          await exportComponentAsImage(mmpCurveRef.current, fileName);
        }
      }
    }
  ];

  return (
    <div ref={mmpCurveRef} className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
      <SectionHeader hideToggle
        icon={Zap}
        title={summary ? "Power Curve" : "Historical Power Curve"}
        description={summary ? "Peak power output across different time durations" : "Best power in the selected cycling period and eligible comparisons"}
        isExpanded={isPowerCurveExpanded}
        onToggle={() => setIsPowerCurveExpanded(!isPowerCurveExpanded)}
        exportActions={exportActions}
        renderRight={panelAction}
        infoContent={{
          title: "Power Curve",
          description: summary ? "Compares your maximum power outputs against your 90-day and all-time bests." : "Best power across qualified cycling activities in the selected period."
        }}
      />

      <AnimatePresence>
        {isPowerCurveExpanded && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between export-ignore">
                <button type="button" aria-pressed={showPowerZones} disabled={!validReference} onClick={() => setShowPowerZones(value => !value)} className={'rounded-full px-3 py-2 border border-app-border text-xs font-bold disabled:opacity-50 ' + (showPowerZones ? 'bg-orange-500 text-black' : 'text-app-muted')}>Power Zones</button>
                {selectedHistoryIds.length >= 2 && (
                  <div className="flex items-center gap-4">
                    <div className="text-[10px] text-app-muted uppercase tracking-widest font-bold">
                      OVERLAYING {getComparisonCurves().length} AVAILABLE CURVES
                    </div>
                    <button 
                      onClick={() => setSelectedHistoryIds([])}
                      className="px-3 py-1 bg-white/[0.05] border border-app-border rounded-full text-[10px] font-bold uppercase tracking-widest text-orange-500 hover:bg-orange-500/10 transition-all"
                    >
                      CLEAR COMPARISON
                    </button>
                  </div>
                )}
              </div>
              
              {showPowerZones && validReference && <div className="text-xs text-app-muted space-y-2">
                <p>{zoneReference.label}: {Math.round(zoneReference.cp)} W · Reference date {zoneReference.date}. Power intensity bands, not time in zone.</p>
                <div className="flex flex-wrap gap-2">{zones.map(zone => <span key={zone.name} style={{ borderLeft: '4px solid ' + zone.color }} className="pl-2">{zone.name}: {Math.round(zone.min)}–{Number.isFinite(zone.max) ? Math.round(zone.max) + ' W' : 'unbounded'}</span>)}</div>
              </div>}
              {!validReference && <p className="text-xs text-app-muted">Power Zones unavailable: no dated positive reference CP.</p>}
              <div className="w-full min-w-0" style={{height:chartHeight}}>
                <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={chartHeight}>
                  <LineChart data={(() => {
                    const durations = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600];
                    const comparisons = getComparisonCurves();
                    return durations.map(d => {
                      const point: any = { duration: d };
                      const current = summary?.powerCurve?.find(p => p.duration === d);
                      if (current) point.current = current.power;
                      
                      const allTime = allTimeBestCurve.find(p => p.duration === d);
                      if (allTime) point.allTime = allTime.power;

                      const ninetyDay = rolling90DayBestCurve.find(p => p.duration === d);
                      if (ninetyDay) point.ninetyDay = ninetyDay.power;

                      comparisons.forEach(comp => {
                        const p = comp.curve.find(cp => cp.duration === d);
                        if (p) point[comp.id] = p.power;
                      });
                      
                      return point;
                    });
                  })()}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                    <XAxis 
                      dataKey="duration" 
                      type="number" 
                      scale="log" 
                      domain={[1, 3600]} 
                      ticks={[1, 2, 5, 10, 30, 60, 300, 600, 1200, 3600]}
                      tickFormatter={(tick) => {
                        if (tick < 60) return `${tick}S`;
                        if (tick < 3600) return `${tick / 60}M`;
                        return `${tick / 3600}H`;
                      }}
                      stroke="var(--app-muted)"
                      fontSize={10}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis stroke="var(--app-muted)" fontSize={10} unit="W" axisLine={false} tickLine={false} />
                    {zones.map(zone => <ReferenceArea key={zone.name} y1={zone.min} y2={Number.isFinite(zone.max) ? zone.max : undefined} fill={zone.color} fillOpacity={0.10} stroke="none" ifOverflow="hidden" />)}
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'var(--app-tooltip-bg)', 
                        backdropFilter: 'blur(8px)',
                        WebkitBackdropFilter: 'blur(8px)',
                        border: '1px solid var(--app-border)', 
                        borderRadius: '12px', 
                        fontSize: '12px', 
                        color: 'var(--app-text)',
                        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
                      }}
                      labelStyle={{ color: 'var(--app-text)', fontWeight: 'bold', marginBottom: '4px', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}
                      labelFormatter={(label) => {
                        const d = Number(label);
                        if (d < 60) return `${d} SECONDS`;
                        if (d < 3600) return `${d / 60} MINUTES`;
                        return `${d / 3600} HOURS`;
                      }}
                      formatter={(value: any) => [`${Math.round(value)} W`, 'Power']}
                    />
                    <Legend 
                      verticalAlign="top" 
                      align="right" 
                      iconType="circle"
                      wrapperStyle={{ 
                        fontSize: '10px', 
                        textTransform: 'uppercase', 
                        letterSpacing: '0.1em', 
                        paddingBottom: '20px', 
                        color: 'var(--app-muted)' 
                      }}
                    />
                    {summary && <Line type="monotone" dataKey="current" name="CURRENT ACTIVITY" stroke={METRIC_COLORS.power.hex} strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />}
                    <Line type="monotone" dataKey="allTime" name={summary ? "ALL-TIME BEST" : "PERIOD BEST"} stroke={theme === 'dark' ? '#f8fafc' : '#1e293b'} strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                    {summary && <Line type="monotone" dataKey="ninetyDay" name="90-DAY BEST" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="5 5" dot={false} />}
                    
                    {getComparisonCurves().map((comp, i) => (
                      <Line 
                        key={comp.id}
                        type="monotone" 
                        dataKey={comp.id} 
                        name={comp.name} 
                        stroke={['#3b82f6', '#10b981', '#a855f7', '#f43f5e'][i % 4]} 
                        strokeWidth={1.5} 
                        strokeDasharray="2 2"
                        dot={false} 
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              
              {summary && <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-4">
                {[5, 60, 300, 600, 1200, 1800, 3600].map(d => {
                  const p = summary?.powerCurve?.find(cp => cp.duration === d);
                  return (
                    <div key={d} className="bg-app-card/50 border border-app-border rounded-xl p-3 text-center">
                      <div className="text-[10px] text-app-muted uppercase tracking-widest mb-1">
                        {d < 60 ? `${d}S` : d < 3600 ? `${d / 60}M` : `${d / 3600}H`}
                      </div>
                      <div className="text-sm font-bold text-app-text">
                        {p ? `${p.power} W` : '-'}
                      </div>
                    </div>
                  );
                })}
              </div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
