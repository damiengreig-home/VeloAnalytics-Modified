import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LineChart as LineChartIcon, Image } from 'lucide-react';
import { 
  ComposedChart, 
  Bar, 
  Line, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  ReferenceArea,
  ReferenceLine
} from 'recharts';
import { format } from 'date-fns';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { cn } from '../../lib/utils';
import { exportComponentAsImage } from '../../lib/chartExport';
import { METRIC_COLORS } from '../../constants/metricColors';

interface PmcAnalysisProps {
  isPmcExpanded: boolean;
  setIsPmcExpanded: (expanded: boolean) => void;
  currentPMC: any;
  pmcData: any[];
  pmcFocus: string | null;
  setPmcFocus: (focus: string | null) => void;
  panelAction?: React.ReactNode;
  chartHeight?: number;
}

export const PmcAnalysis: React.FC<PmcAnalysisProps> = ({
  isPmcExpanded,
  setIsPmcExpanded,
  currentPMC,
  pmcData,
  pmcFocus,
  setPmcFocus,
  panelAction, chartHeight = 400
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const exportActions: ExportAction[] = [
    {
      label: 'Full Panel (PNG)',
      icon: Image,
      onClick: async () => {
        if (containerRef.current) {
          const fileName = `Velo_PMC_Full_${new Date().getTime()}.png`;
          await exportComponentAsImage(containerRef.current, fileName);
        }
      }
    }
  ];

  return (
    <div ref={containerRef} className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
      <SectionHeader hideToggle
        icon={LineChartIcon}
        title="PMC Analysis"
        description="Fitness, fatigue and form over the selected period"
        isExpanded={isPmcExpanded}
        onToggle={() => setIsPmcExpanded(!isPmcExpanded)}
        exportActions={exportActions}
        renderRight={panelAction}
        infoContent={{
          title: "PMC Analysis",
          description: "Tracks continuous Long-Term Stress (Fitness), Short-Term Stress (Fatigue), and Stress Balance (Form) over time, driven by your daily training dose (BikeScore™ / PaceLoad / HRSS / sRPE) and Relative Intensity (RI) impulse history."
        }}
      />

      <AnimatePresence>
        {isPmcExpanded && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="space-y-6">
              {/* Top Canvas: Pure Banister Impulse-Response Curves (Fitness, Fatigue, Form) */}
              <div className="w-full min-w-0" style={{height:chartHeight}}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={pmcData} syncId="velo-pmc-sync">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                    <XAxis 
                      dataKey="date" 
                      stroke="var(--app-muted)" 
                      fontSize={10} 
                      tickFormatter={(str) => {
                        const [y, m, d] = str.split('-').map(Number);
                        return format(new Date(y, m - 1, d), 'MMM d');
                      }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis 
                      yAxisId="fitness" 
                      stroke="var(--app-muted)" 
                      fontSize={10} 
                      axisLine={false} 
                      tickLine={false} 
                      domain={['auto', 'auto']}
                    />
                    <YAxis 
                      yAxisId="form" 
                      orientation="right" 
                      stroke="var(--app-muted)" 
                      fontSize={10} 
                      axisLine={false} 
                      tickLine={false} 
                    />
                    <ReferenceLine yAxisId="form" y={0} stroke="var(--app-border)" strokeDasharray="3 3" />
                    <Tooltip
                      isAnimationActive={false} useTranslate3d={false}
                      itemStyle={{ fontWeight: 400 }} wrapperStyle={{ fontWeight: 400 }}
                      contentStyle={{
                        backgroundColor: 'var(--app-bg)',
                        fontWeight: 400,
                        border: '1px solid var(--app-border)', 
                        borderRadius: '12px', 
                        fontSize: '12px', 
                        color: 'var(--app-text)',
                        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
                      }}
                      labelStyle={{ color: 'var(--app-text)', fontWeight: 400, marginBottom: '4px', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}
                      labelFormatter={(label, payload) => {
                        const isPredictive = payload?.[0]?.payload?.isPredictive;
                        const [y, m, d] = label.split('-').map(Number);
                        const date = format(new Date(y, m - 1, d), 'EEEE, MMMM d, yyyy');
                        return isPredictive ? `${date} (Projected)` : date;
                      }}
                      formatter={(value: any, name: string) => {
                        return [`${Number(value).toFixed(1)} PTS`, name];
                      }}
                    />
                    <Legend 
                      verticalAlign="top" 
                      height={36}
                      labelStyle={{ fontWeight: 400 }}
                      onMouseEnter={(e) => setPmcFocus(e.dataKey as string)}
                      onMouseLeave={() => setPmcFocus(null)}
                      wrapperStyle={{ 
                        paddingTop: '6px',
                        fontSize: '10px',
                        fontWeight: 400,
                        textTransform: 'uppercase', 
                        letterSpacing: '0.1em', 
                        color: 'var(--app-muted)' 
                      }}
                    />
                    {pmcData.some(d => d.isPredictive) && (() => {
                      const firstPredictive = pmcData.find(d => d.isPredictive);
                      if (firstPredictive) {
                        return (
                          <ReferenceArea 
                            yAxisId="fitness"
                            x1={firstPredictive.date} 
                            fill="rgba(249, 115, 22, 0.05)" 
                            stroke="none"
                            label={{ 
                              value: 'PREDICTED DECAY', 
                              position: 'insideTopRight', 
                              fill: 'var(--app-muted)', 
                              fontSize: 9, 
                              fontWeight: 'bold',
                              letterSpacing: '0.1em',
                              offset: 10
                            }}
                          />
                        );
                      }
                      return null;
                    })()}
                    <Line 
                      yAxisId="fitness" 
                      type="monotone" 
                      dataKey="lts" 
                      stroke={METRIC_COLORS.fitnessLts.hex} 
                      strokeWidth={pmcFocus === 'lts' ? 3.5 : 2} 
                      opacity={pmcFocus === 'lts' ? 1 : pmcFocus ? 0.2 : 1}
                      dot={false} 
                      name="FITNESS (LTS)" 
                    />
                    <Line 
                      yAxisId="fitness" 
                      type="monotone" 
                      dataKey="sts" 
                      stroke={METRIC_COLORS.fatigueSts.hex} 
                      strokeWidth={pmcFocus === 'sts' ? 3.5 : 2} 
                      opacity={pmcFocus === 'sts' ? 1 : pmcFocus ? 0.2 : 1}
                      dot={false} 
                      name="FATIGUE (STS)" 
                    />
                    <Area 
                      yAxisId="form" 
                      type="monotone" 
                      dataKey="sb" 
                      fill={METRIC_COLORS.formSb.hex} 
                      stroke={METRIC_COLORS.formSb.hex} 
                      strokeWidth={pmcFocus === 'sb' ? 2.5 : 1}
                      fillOpacity={pmcFocus === 'sb' ? 0.35 : 0.12} 
                      opacity={pmcFocus === 'sb' ? 1 : pmcFocus ? 0.2 : 1}
                      name="FORM (SB)" 
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <p className="text-xs text-app-muted">{currentPMC ? 'Summary as at ' + currentPMC.date : 'No observed PMC summary in this period'}</p>
              {/* Summary Metrics: Banister States */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-app-border/50">
                <div 
                  className={cn(
                    "text-center cursor-pointer transition-all duration-300",
                    pmcFocus === 'lts' ? "scale-105" : pmcFocus && pmcFocus !== 'lts' ? "opacity-30" : ""
                  )}
                  onMouseEnter={() => setPmcFocus('lts')}
                  onMouseLeave={() => setPmcFocus(null)}
                >
                  <div className="text-2xl font-light tracking-tighter" style={{ color: METRIC_COLORS.fitnessLts.hex }}>{currentPMC ? Math.round(currentPMC.lts) : '--'}</div>
                  <div className="text-[10px] text-app-muted uppercase tracking-widest font-bold">FITNESS (LTS)</div>
                </div>

                <div 
                  className={cn(
                    "text-center cursor-pointer transition-all duration-300",
                    pmcFocus === 'sts' ? "scale-105" : pmcFocus && pmcFocus !== 'sts' ? "opacity-30" : ""
                  )}
                  onMouseEnter={() => setPmcFocus('sts')}
                  onMouseLeave={() => setPmcFocus(null)}
                >
                  <div className="text-2xl font-light tracking-tighter" style={{ color: METRIC_COLORS.fatigueSts.hex }}>{currentPMC ? Math.round(currentPMC.sts) : '--'}</div>
                  <div className="text-[10px] text-app-muted uppercase tracking-widest font-bold">FATIGUE (STS)</div>
                </div>

                <div 
                  className={cn(
                    "text-center cursor-pointer transition-all duration-300",
                    pmcFocus === 'sb' ? "scale-105" : pmcFocus && pmcFocus !== 'sb' ? "opacity-30" : ""
                  )}
                  onMouseEnter={() => setPmcFocus('sb')}
                  onMouseLeave={() => setPmcFocus(null)}
                >
                  <div className="text-2xl font-light tracking-tighter" style={{ color: METRIC_COLORS.formSb.hex }}>
                    {currentPMC ? (currentPMC.sb > 0 ? '+' : '') + Math.round(currentPMC.sb) : '--'}
                  </div>
                  <div className="text-[10px] text-app-muted uppercase tracking-widest font-bold">FORM (SB)</div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
