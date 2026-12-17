import React, { useMemo, useRef, useState } from 'react';
import { activityAverage } from '../../lib/customChart';
import { motion, AnimatePresence } from 'motion/react';
import { Image, ChartArea, BarChart3 } from 'lucide-react';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { MetricOverlay } from './MetricOverlay';
import { cn } from '../../lib/utils';
import { ActivitySummary, CyclingDataPoint, SportCategory, ZoneDefinition } from '../../types';
import { exportComponentAsImage } from '../../lib/chartExport';

interface MetricAnalysisProps {
  isChartExpanded: boolean;
  setIsChartExpanded: (expanded: boolean) => void;
  metricsConfig: Record<string, { label: string, color: string, unit: string }>;
  activeMetrics: string[];
  setActiveMetrics: React.Dispatch<React.SetStateAction<string[]>>;
  smoothingWindow: number;
  setSmoothingWindow: (window: number) => void;
  smoothedData: CyclingDataPoint[];
  rawData: CyclingDataPoint[];
  summary: ActivitySummary;
  activePoint: number | null;
  setActivePoint: (index: number | null) => void;
  isPointLocked: boolean;
  setIsPointLocked: (locked: boolean) => void;
  estimatedCp: number | null;
  cp: number;
  manualCP: number | null;
  powerZoneDefinitions: ZoneDefinition[];
  hrZoneDefinitions: ZoneDefinition[];
  maxHR: number;
  cpMode: 'manual' | 'estimated';
  sportCategory?: SportCategory;
}

export const MetricAnalysis: React.FC<MetricAnalysisProps> = ({
  isChartExpanded,
  setIsChartExpanded,
  metricsConfig,
  activeMetrics,
  setActiveMetrics,
  smoothingWindow,
  setSmoothingWindow,
  smoothedData,
  rawData,
  summary,
  activePoint,
  setActivePoint,
  isPointLocked,
  setIsPointLocked,
  estimatedCp,
  cp,
  manualCP,
  powerZoneDefinitions,
  hrZoneDefinitions,
  maxHR,
  cpMode,
  sportCategory = 'cycling'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartAreaRef = useRef<HTMLDivElement>(null);
  const [showAverages, setShowAverages] = useState(false);
  const averages = useMemo(() => showAverages ? Object.fromEntries(activeMetrics.map(key => [key, activityAverage(key, summary, rawData)])) : {}, [showAverages, activeMetrics, summary, rawData]);

  const exportActions: ExportAction[] = [
    {
      label: 'Full Panel (PNG)',
      icon: Image,
      onClick: async () => {
        if (containerRef.current) {
          const fileName = `Velo_MetricAnalysis_Full_${new Date().getTime()}.png`;
          await exportComponentAsImage(containerRef.current, fileName);
        }
      }
    },
    {
      label: 'Chart Area (PNG)',
      icon: ChartArea,
      onClick: async () => {
        if (chartAreaRef.current) {
          const fileName = `Velo_MetricAnalysis_Chart_${new Date().getTime()}.png`;
          await exportComponentAsImage(chartAreaRef.current, fileName);
        }
      }
    }
  ];

  const toggleMetric = (key: string) => {
    setActiveMetrics(prev => {
      const next = prev.includes(key) 
        ? (prev.length > 1 ? prev.filter(m => m !== key) : prev)
        : [...prev, key];
      const order = Object.keys(metricsConfig);
      return [...next].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    });
  };

  return (
    <div ref={containerRef} className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
      <SectionHeader hideToggle
        icon={BarChart3}
        title="Metric Analysis"
        description={
          sportCategory === 'cycling'
            ? "Deep dive into your performance data with overlaid power, heart rate, and pacing series"
            : "Deep dive into overlaid telemetry channels including pace, heart rate, cadence, and elevation"
        }
        isExpanded={isChartExpanded}
        onToggle={() => setIsChartExpanded(!isChartExpanded)}
        exportActions={exportActions}
        infoContent={{
          title: "Metric Analysis",
          description: sportCategory === 'cycling'
            ? "Explore point-by-point data for Power, W' Balance, Heart Rate, Cadence, Speed, Altitude, and Slope. Use the smoothing controls to filter out raw data noise, inspect training zones, and evaluate Critical Power benchmarks."
            : "Explore point-by-point telemetry channels across your workout. Use the smoothing controls to filter sensor noise and inspect effort trends."
        }}
      />
      
      <AnimatePresence>
        {isChartExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="flex flex-col gap-4 mb-6 sm:mb-8 export-ignore">
              {/* Category: Ride / Session Metrics */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 w-full">
                <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted ml-1 sm:ml-0 shrink-0 w-24">
                  {sportCategory === 'cycling' ? 'Ride Metrics' : 'Session Metrics'}
                </span>
                <div className="flex min-w-0 flex-1 items-center overflow-x-auto pb-1 sm:pb-0 gap-1 bg-app-bg/50 p-1 rounded-full border border-app-border scrollbar-hide no-scrollbar max-w-full">
                  {Object.entries(metricsConfig).map(([key, config]) => {
                    const typedConfig = config as { label: string, color: string, unit: string };
                    const isActive = activeMetrics.includes(key);
                    return (
                      <button
                        key={key}
                        onClick={() => toggleMetric(key)}
                        className={cn(
                          "flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap shrink-0",
                          isActive 
                            ? "bg-orange-500 text-black shadow-lg shadow-orange-500/20" 
                            : "text-app-muted hover:text-app-text"
                        )}
                      >
                        {!isActive && (
                          <div 
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full flex-shrink-0" 
                            style={{ backgroundColor: typedConfig.color }} 
                          />
                        )}
                        {typedConfig.label}
                      </button>
                    );
                  })}
                </div>
                <button type="button" aria-pressed={showAverages} onClick={() => setShowAverages(value => !value)} className={cn('shrink-0 whitespace-nowrap px-4 py-2 rounded-full border border-app-border text-xs font-bold', showAverages ? 'bg-orange-500 text-black' : 'text-app-muted')}>Show Averages</button>
              </div>

              {/* Category: Smoothing Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted ml-1 sm:ml-0 shrink-0 w-24">
                  Smoothing
                </span>
                <div className="flex items-center overflow-x-auto pb-1 sm:pb-0 gap-1 bg-app-bg/50 p-1 rounded-full border border-app-border no-scrollbar shrink-0">
                  {[1, 3, 10, 30, 60].map((window) => (
                    <button
                      key={window}
                      onClick={() => setSmoothingWindow(window)}
                      className={cn(
                        "px-2.5 sm:px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap shrink-0",
                        smoothingWindow === window 
                          ? "bg-orange-500 text-black shadow-lg shadow-orange-500/20" 
                          : "text-app-muted hover:text-app-text"
                      )}
                    >
                      {window === 1 ? 'Raw' : `${window}S`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div ref={chartAreaRef} className="flex flex-col border border-app-border/50 rounded-2xl overflow-hidden bg-app-bg/20">
              <MetricOverlay
                metrics={activeMetrics.filter(key => key in metricsConfig)}
                config={metricsConfig}
                data={smoothedData}
                averages={averages}
                activePoint={activePoint}
                onMouseMove={e => { if (!isPointLocked && e?.activeTooltipIndex !== undefined) setActivePoint(Number(e.activeTooltipIndex)); }}
                onMouseLeave={() => { if (!isPointLocked) setActivePoint(null); }}
                onClick={e => {
                  if (e?.activeTooltipIndex === undefined) return;
                  const index = Number(e.activeTooltipIndex);
                  if (isPointLocked && activePoint === index) { setIsPointLocked(false); setActivePoint(null); }
                  else { setIsPointLocked(true); setActivePoint(index); }
                }}
                cp={cp} estimatedCp={estimatedCp} maxHR={maxHR}
                powerZoneDefinitions={powerZoneDefinitions} hrZoneDefinitions={hrZoneDefinitions}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
