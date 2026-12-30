import React, { useRef } from 'react';
import { Calendar, Image } from 'lucide-react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from 'recharts';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { cn } from '../../lib/utils';
import { exportComponentAsImage } from '../../lib/chartExport';
import { METRIC_COLORS } from '../../constants/metricColors';
import { bucketAverage, coverage, formatOverviewValue } from './PerformanceOverview';
import type { PerformanceBucket, PerformanceGrain, PerformanceOverviewData } from '../../lib/performanceScope';

interface TrainingLoadAnalysisProps {
  isTrainingLoadExpanded: boolean;
  setIsTrainingLoadExpanded: (expanded: boolean) => void;
  trainingLoadRange: PerformanceGrain;
  setTrainingLoadRange: (range: PerformanceGrain) => void;
  overview: PerformanceOverviewData;
  trainingLoadData: PerformanceBucket[];
  panelAction?: React.ReactNode;
  chartHeight?: number;
}

export const TrainingLoadAnalysis: React.FC<TrainingLoadAnalysisProps> = ({
  isTrainingLoadExpanded, setIsTrainingLoadExpanded, trainingLoadRange, setTrainingLoadRange,
  trainingLoadData, overview, panelAction, chartHeight = 400
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const exportActions: ExportAction[] = [{label:'Full Panel (PNG)',icon:Image,onClick:async()=>{
    if(containerRef.current) await exportComponentAsImage(containerRef.current, 'Velo_TrainingDose_' + Date.now() + '.png');
  }}];
  return <div ref={containerRef} className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
    <SectionHeader hideToggle icon={Calendar} title="Daily Training Dose & Intensity"
      description="Training dose and Relative Intensity by calendar period"
      isExpanded={isTrainingLoadExpanded} onToggle={()=>setIsTrainingLoadExpanded(!isTrainingLoadExpanded)}
      renderRight={panelAction} exportActions={exportActions}
      infoContent={{title:'Training dose and intensity',description:'Dose is summed BikeScore (unified cycling training load). Relative Intensity is weighted by each activity’s positive training score, or weight 1 for a qualifying RI with zero score, consistent with the existing PMC daily aggregation. Missing RI remains unavailable; rest days have zero dose.'}} />
    {isTrainingLoadExpanded && <div className="space-y-4">
      <div className="flex items-center gap-1 bg-app-bg/50 p-1 rounded-full border border-app-border w-full lg:w-fit export-ignore">
        {(['daily','weekly','monthly','yearly'] as const).map(range=><button key={range} type="button" aria-pressed={trainingLoadRange===range} onClick={()=>setTrainingLoadRange(range)}
          className={cn('flex-1 lg:flex-none px-4 lg:px-6 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all',trainingLoadRange===range?'bg-orange-500 text-black shadow-lg shadow-orange-500/20':'text-app-muted hover:text-app-text')}>{range}</button>)}
      </div>
      {trainingLoadData.some(bucket => bucket.counts.bikeScore < bucket.activityCount) &&
        <p className="text-xs text-app-muted">Dose includes available scores only. Buckets without a qualified score have no bar.</p>}
      <div className="w-full min-w-0" style={{height:chartHeight}}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={trainingLoadData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
            <XAxis dataKey="label" stroke="var(--app-muted)" fontSize={10} axisLine={false} tickLine={false}/>
            <YAxis yAxisId="dose" domain={[0,'auto']} stroke="var(--app-muted)" fontSize={10} axisLine={false} tickLine={false}/>
            <YAxis yAxisId="ri" orientation="right" domain={[0,(max:number)=>Math.max(1.4,Number.isFinite(max)?max:0)]} stroke={METRIC_COLORS.relativeIntensity.hex} fontSize={10} axisLine={false} tickLine={false} tickFormatter={v=>Number(v).toFixed(1)}/>
            <ReferenceLine yAxisId="ri" y={1} stroke={METRIC_COLORS.relativeIntensity.hex} strokeDasharray="3 3" opacity={0.45}/>
            <Tooltip contentStyle={{backgroundColor:'var(--app-tooltip-bg)',border:'1px solid var(--app-border)',borderRadius:'12px',color:'var(--app-text)'}} formatter={(value:any,name:string)=>[Number(value).toFixed(name==='Relative Intensity (RI)'?2:1),name]}/>
            <Legend wrapperStyle={{fontSize:10}}/>
            <Bar yAxisId="dose" dataKey="bikeScore" name="Training dose" fill={METRIC_COLORS.trainingStress.hex} radius={[4,4,0,0]}/>
            <Line yAxisId="ri" dataKey="relativeIntensity" name="Relative Intensity (RI)" stroke={METRIC_COLORS.relativeIntensity.hex} strokeWidth={1.5} strokeDasharray="2 2" dot={{r:2}} connectNulls={false} isAnimationActive={false}/>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-4 gap-3 text-center border-t border-app-border/50 pt-4">
        {([
          ['Total dose', formatOverviewValue('bikeScore', overview.totals.bikeScore), coverage(overview, 'bikeScore')],
          ['Avg dose / bucket', formatOverviewValue('bikeScore', bucketAverage(overview, 'bikeScore', trainingLoadData.length)), trainingLoadData[0]?.sparse ? 'Occupied buckets only' : ''],
          ['Total work', formatOverviewValue('work', overview.totals.work), coverage(overview, 'work')],
          ['Total time', formatOverviewValue('duration', overview.totals.duration), coverage(overview, 'duration')],
        ]).map(([label, value, detail]) => <div key={label} className="min-w-0">
          <div className="text-lg tabular-nums">{value}</div>
          <div className="text-[10px] text-app-muted uppercase">{label}</div>
          <div className="text-xs text-app-muted">{detail}</div>
        </div>)}
      </div>
    </div>}
  </div>;
};
