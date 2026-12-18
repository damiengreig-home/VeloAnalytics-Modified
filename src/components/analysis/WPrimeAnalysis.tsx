import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Image, ChartArea, TrendingUp, Zap } from 'lucide-react';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { MetricLane } from './MetricLane';
import { cn } from '../../lib/utils';
import { CyclingDataPoint } from '../../types';
import type { PowerModelEvidence } from '../../lib/powerModelEvidence';
import { exportComponentAsImage } from '../../lib/chartExport';
import { METRIC_COLORS } from '../../constants/metricColors';

interface WPrimeAnalysisProps {
  isWPrimeExpanded: boolean;
  setIsWPrimeExpanded: (expanded: boolean) => void;
  powerModel?: PowerModelEvidence;
  singleReferenceCP?: boolean;
  smoothedData: CyclingDataPoint[];
  activePoint: number | null;
  setActivePoint: (index: number | null) => void;
  isPointLocked: boolean;
  setIsPointLocked: (locked: boolean) => void;
  cpMode: 'manual' | 'estimated';
  onEditProfile: () => void;
}

export const WPrimeAnalysis: React.FC<WPrimeAnalysisProps> = ({
  isWPrimeExpanded,
  setIsWPrimeExpanded,
  powerModel,
  singleReferenceCP,
  smoothedData,
  activePoint,
  setActivePoint,
  isPointLocked,
  setIsPointLocked,
  cpMode,
  onEditProfile
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartAreaRef = useRef<HTMLDivElement>(null);

  const exportActions: ExportAction[] = [
    {
      label: 'Full Panel (PNG)',
      icon: Image,
      onClick: async () => {
        if (containerRef.current) {
          const fileName = `Velo_WPrime_Full_${new Date().getTime()}.png`;
          await exportComponentAsImage(containerRef.current, fileName);
        }
      }
    },
    {
      label: 'Chart Area (PNG)',
      icon: ChartArea,
      onClick: async () => {
        if (chartAreaRef.current) {
          const fileName = `Velo_WPrime_Chart_${new Date().getTime()}.png`;
          await exportComponentAsImage(chartAreaRef.current, fileName);
        }
      }
    }
  ];

  return (
    <div ref={containerRef} className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
      <SectionHeader 
        icon={TrendingUp}
        title="W' Balance Analysis"
        description="Anaerobic capacity utilization and recovery tracking"
        isExpanded={isWPrimeExpanded}
        onToggle={() => setIsWPrimeExpanded(!isWPrimeExpanded)}
        exportActions={exportActions}
        infoContent={{
          title: "W' Balance",
          description: "Your real-time anaerobic capacity reservoir (W'). It depletes when your power output exceeds Critical Power (CP) and recovers when you ride below it. The recovery model is fatigue-adjusted, meaning it becomes less efficient over the duration of long rides."
        }}
      />

      <AnimatePresence>
        {isWPrimeExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div ref={chartAreaRef} className="flex flex-col border border-app-border/50 rounded-2xl overflow-hidden bg-app-bg/20">
                {/* Power Lane */}
                <MetricLane 
                  metric="power"
                  config={{ label: 'Power', color: METRIC_COLORS.power.hex, unit: 'W' }}
                  data={smoothedData}
                  activePoint={activePoint}
                  onMouseMove={(e) => {
                    if (!isPointLocked && e && e.activeTooltipIndex !== undefined) {
                      setActivePoint(e.activeTooltipIndex);
                    }
                  }}
                  onMouseLeave={() => {
                    if (!isPointLocked) setActivePoint(null);
                  }}
                  onClick={(e) => {
                    if (e && e.activeTooltipIndex !== undefined) {
                      setActivePoint(e.activeTooltipIndex);
                      setIsPointLocked(true);
                    } else {
                      setIsPointLocked(false);
                      setActivePoint(null);
                    }
                  }}
                  isLast={false}
                  syncId="activityAnalysis"
                  height={160}
                  cp={powerModel?.applied.cp}
                  cpLineLabel="Applied CP"
                  showCP={!!powerModel}
                  showECP={false}
                />
                {/* W' Balance Lane */}
                <MetricLane 
                  metric="wPrimeBalance"
                  config={{ label: "W' Balance", color: METRIC_COLORS.wPrimeBalance.hex, unit: 'KJ' }}
                  data={smoothedData}
                  activePoint={activePoint}
                  onMouseMove={(e) => {
                    if (!isPointLocked && e && e.activeTooltipIndex !== undefined) {
                      setActivePoint(e.activeTooltipIndex);
                    }
                  }}
                  onMouseLeave={() => {
                    if (!isPointLocked) setActivePoint(null);
                  }}
                  onClick={(e) => {
                    if (e && e.activeTooltipIndex !== undefined) {
                      setActivePoint(e.activeTooltipIndex);
                      setIsPointLocked(true);
                    } else {
                      setIsPointLocked(false);
                      setActivePoint(null);
                    }
                  }}
                  isLast={true}
                  syncId="activityAnalysis"
                  height={160}
                />
              </div>

              <div className="flex items-center justify-center gap-3 py-3 border-t border-app-border/30 bg-app-card/10 export-ignore">
                <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted">Analysis Mode</span>
                <span className="text-xs font-bold">{cpMode === 'manual' ? 'Manual' : 'Estimated'}</span>
                <button type="button" onClick={onEditProfile} className="rounded-full border border-app-border px-3 py-2 text-xs font-bold">Manage profile</button>
              </div>

              {/* CP & W' Analysis */}
              <div className="bg-app-card border border-app-border rounded-3xl p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[10px] font-bold tracking-widest text-app-muted uppercase">
                    {cpMode === 'manual' ? 'Manual Performance Model' : 'Estimated Performance Model'}
                  </h3>
                  <Zap className="w-4 h-4 text-orange-500" />
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] tracking-widest text-app-muted/60 font-medium uppercase">
                      Applied CP
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-light tracking-tighter text-app-text">
                        {powerModel ? Math.round(powerModel.applied.cp) : 'Unknown'}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted">W</span>
                    </div>
                    <span className="text-xs text-app-muted">{singleReferenceCP && powerModel?.applied.cpSource === "manual" ? "Effective Reference CP" : powerModel?.applied.cpSource.replaceAll("_", " ") ?? "Unavailable"}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] tracking-widest text-app-muted/60 font-medium uppercase">
                      Applied W'
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-light tracking-tighter text-app-text">
                        {powerModel ? (powerModel.applied.wPrime / 1000).toFixed(2) : 'Unknown'}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted">kJ</span>
                    </div>
                    <span className="text-xs text-app-muted">{powerModel?.applied.wPrimeSource.replaceAll("_", " ") ?? "Unavailable"}</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
