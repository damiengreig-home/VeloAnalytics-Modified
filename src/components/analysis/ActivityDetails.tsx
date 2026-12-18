import { referenceCPProvenance } from '../../lib/referenceCriticalPowerPolicy';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Table, FileDown, Download, Info, Pencil, Check, XCircle } from 'lucide-react';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { ActivitySummary, CyclingDataPoint } from '../../types';
import { minimumObserved, localSourceTime, localInstantTime } from '../../lib/activityDetailStats';
import { activityTelemetry, activityEndTime, crankTorque, finite, sampleStatistics } from '../../lib/activityAnalytics';
import { formatNumericalDuration, cn } from '../../lib/utils';
import { exportToCSV } from '../../lib/csvExport';
import { format } from 'date-fns';
import { SPORT_CONFIG, formatPace, normalizeStressSource } from '../../services/sportUtils';
import { METRIC_COLORS } from '../../constants/metricColors';

interface ActivityDetailsProps {
  isDetailsExpanded: boolean;
  setIsDetailsExpanded: (expanded: boolean) => void;
  summary: ActivitySummary | null;
  isEditingName: boolean;
  setIsEditingName: (editing: boolean) => void;
  editedName: string;
  setEditedName: (name: string) => void;
  updateActivityName: (id: string, newName: string) => void;
  currentActivityId: string | null;
  equipmentName?: string;
  points: CyclingDataPoint[];
  localTimeZone: string | null;
  estimatedCp: number | null;
  userWeight: number | null;
  weightUnit: 'kg' | 'lbs';
  exportOriginal: () => void;
  exportGPX: () => void;
  exportFullCSV: () => void;
}

function numeric(value: number | null | undefined, unit = '', decimals = 0): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) + (unit ? ' ' + unit : '') : '—';
}

function MetadataGroup({title,entries}: {title:string; entries:[string,string][]}) {
  return <section className="rounded-xl border border-app-border p-4 min-w-0">
    <h4 className="text-sm font-semibold mb-2">{title}</h4>
    <dl className="text-xs">{entries.map(([label,value]) => <div key={label} className="flex justify-between gap-3 py-2 border-b border-app-border/40 last:border-0"><dt className="text-app-muted">{label}</dt><dd className="text-right font-medium break-words tabular-nums">{value}</dd></div>)}</dl>
  </section>;
}

export const ActivityDetails: React.FC<ActivityDetailsProps> = ({
  isDetailsExpanded,
  setIsDetailsExpanded,
  summary,
  isEditingName,
  setIsEditingName,
  editedName,
  setEditedName,
  updateActivityName,
  currentActivityId,
  equipmentName,
  points,
  localTimeZone,
  estimatedCp,
  weightUnit,
  exportOriginal,
  exportGPX,
  exportFullCSV
}) => {
  const observations = React.useMemo(() => summary?.source === 'manual' ? [] : points, [summary?.source, points]);
  const minima = React.useMemo(() => ({ power: minimumObserved(observations, 'power'), heartRate: minimumObserved(observations, 'heartRate'), cadence: minimumObserved(observations, 'cadence'), speed: minimumObserved(observations, 'speed') }), [observations]);
  const telemetry = React.useMemo(() => summary ? activityTelemetry(summary, points) : null, [summary, points]);
  const additional = React.useMemo(() => ({
    torque: sampleStatistics(observations, point => crankTorque(point, telemetry?.powerAvailable ?? false)),
    elevation: sampleStatistics(observations, point => finite(point.altitude)),
    temperature: sampleStatistics(observations, point => finite(point.temperature)),
  }), [observations, telemetry]);
  if (!summary || !telemetry) return null;

  const sportCategory = summary.sportCategory || 'cycling';
  const sportMeta = SPORT_CONFIG[sportCategory] || SPORT_CONFIG.other;
  const isCycling = sportCategory === 'cycling';
  const isStrength = sportCategory === 'strength';
  const isSwimming = sportCategory === 'swimming';
  const isRowing = sportCategory === 'rowing';
  const hasPower = summary.powerProcessing?.origin !== 'none' && (telemetry.powerAvailable || (finite(summary.avgPower) ?? 0) > 0);
  const normalizedStressSource = normalizeStressSource(summary.stressSource);
  const stressTitle = normalizedStressSource === 'paceLoad'
    ? 'Training Load (PaceLoad)'
    : normalizedStressSource === 'hrss'
      ? 'Training Load (HRSS)'
      : normalizedStressSource === 'srpe'
        ? 'Training Load (sRPE)'
        : 'BikeScore™';

  const handleExportSummaryCSV = () => {
    if (!summary) return;
    
    const data = [{
      Name: summary.name,
      Sport: sportMeta.label,
      LoadSource: normalizedStressSource,
      Date: format(new Date(summary.startTime), 'yyyy-MM-dd HH:mm:ss'),
      Duration: formatNumericalDuration(summary.duration),
      Distance: (summary.distance / 1000).toFixed(2),
      xPower: Math.round(summary.xPower || 0),
      TrainingStress: Math.round(summary.bikeScore || 0),
      RelIntensity: (summary.relativeIntensity || 0).toFixed(2),
      AvgPower: Math.round(summary.avgPower || 0),
      MaxPower: Math.round(summary.maxPower || 0),
      AvgHR: Math.round(summary.avgHeartRate || 0),
      MaxHR: Math.round(summary.maxHeartRate || 0),
      AvgCadence: Math.round(summary.avgCadence || 0),
      MaxCadence: Math.round(summary.maxCadence || 0),
      AvgSpeed: (summary.avgSpeed || 0).toFixed(1),
      MaxSpeed: (summary.maxSpeed || 0).toFixed(1),
      AvgPace: summary.avgPaceSecPerKm ? formatPace(summary.avgPaceSecPerKm) : '',
      Work_KJ: Math.round(summary.work || 0),
      ElevationGain_M: Math.round(summary.totalAscent || 0),
      Tonnage_KG: summary.strengthSummary?.totalVolumeKg || 0,
      RPE: summary.rpe || '',
      Calories: summary.calories || 0
    }];

    const fileName = `Velo_Details_${summary.name || 'Activity'}_${new Date().getTime()}.csv`;
    exportToCSV(data, fileName);
  };

  const exportActions: ExportAction[] = [
    {
      label: 'Summary (CSV)',
      icon: Table,
      onClick: handleExportSummaryCSV
    },
    ...(summary.source !== 'manual' ? [{
      label: 'Original File',
      icon: FileDown,
      onClick: exportOriginal
    }] : []),
    ...(!isStrength ? [{
      label: 'GPX File',
      icon: Download,
      onClick: exportGPX
    }] : [])
  ];

  const tonnageDisplay = summary.strengthSummary
    ? (weightUnit === 'lbs'
        ? `${Math.round(summary.strengthSummary.totalVolumeKg * 2.20462).toLocaleString()} LBS`
        : `${Math.round(summary.strengthSummary.totalVolumeKg).toLocaleString()} KG`)
    : null;

  const weightKg = finite(summary.profileSnapshot?.inputs.bodyMassKg.value);
  const perKilo = (value: number | undefined) => hasPower && weightKg !== null && weightKg > 0 && finite(value) !== null ? value! / weightKg : null;
  const duration = (value: number | null) => value === null ? '—' : formatNumericalDuration(Math.round(value));
  const elapsed = telemetry.elapsed;
  const active = isCycling ? telemetry.active : null;
  const activeRatio = active !== null && elapsed !== null && elapsed > 0 ? active / elapsed * 100 : null;
  const endTime = activityEndTime(summary, telemetry.timeline);
  const ascent = telemetry.elevationPairs > 0 || (finite(summary.totalAscent) ?? 0) > 0 ? finite(summary.totalAscent) : null;
  const bodyMass = weightKg !== null && weightKg > 0 ? (weightUnit === 'lbs' ? weightKg / 0.45359237 : weightKg) : null;
  const powerOrigin = summary.powerProcessing?.origin;
  const powerOriginLabel = powerOrigin === 'source' ? 'Source' : powerOrigin === 'virtual' ? 'Virtual' : powerOrigin === 'none' ? 'None' : 'Unattributed';
  const coreRows = [
    { label:'Power (W)', color:METRIC_COLORS.power.hex, min:numeric(hasPower ? minima.power : null), avg:numeric(hasPower ? summary.avgPower : null), max:numeric(hasPower ? summary.maxPower : null) },
    { label:'xPower (W)', color:METRIC_COLORS.power.hex, min:'—', avg:numeric(hasPower ? summary.xPower : null), max:'—' },
    { label:'Power per Kilo (W/KG)', color:METRIC_COLORS.power.hex, min:numeric(perKilo(minima.power),'',2), avg:numeric(perKilo(summary.avgPower),'',2), max:numeric(perKilo(summary.maxPower),'',2) },
    { label:'Heart Rate (BPM)', color:METRIC_COLORS.heartRate.hex, min:numeric(minima.heartRate), avg:numeric(summary.avgHeartRate), max:numeric(summary.maxHeartRate) },
    { label:'Speed (KM/H)', color:METRIC_COLORS.speed.hex, min:numeric(minima.speed,'',1), avg:numeric(summary.avgSpeed,'',1), max:numeric(summary.maxSpeed,'',1) },
    { label:isSwimming || isRowing ? 'Stroke Rate (SPM)' : 'Cadence (' + (isCycling ? 'RPM' : 'SPM') + ')', color:METRIC_COLORS.cadence.hex, min:numeric(minima.cadence), avg:numeric(summary.avgCadence), max:numeric(summary.maxCadence) },
    { label:'Torque (N·m)', color:METRIC_COLORS.power.hex, min:numeric(isCycling ? additional.torque.min : null,'',1), avg:numeric(isCycling ? additional.torque.avg : null,'',1), max:numeric(isCycling ? additional.torque.max : null,'',1) },
    { label:'Grade (%)', color:METRIC_COLORS.slope.hex, min:numeric(telemetry.grade.min,'',1), avg:numeric(telemetry.grade.avg,'',1), max:numeric(telemetry.grade.max,'',1) },
    { label:'Elevation (M)', color:METRIC_COLORS.altitude.hex, min:numeric(additional.elevation.min,'',1), avg:numeric(additional.elevation.avg,'',1), max:numeric(additional.elevation.max,'',1) },
    { label:'Temperature (°C)', color:METRIC_COLORS.temperature.hex, min:numeric(additional.temperature.min,'',1), avg:numeric(additional.temperature.avg,'',1), max:numeric(additional.temperature.max,'',1) },
  ];

  return (
    <div className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
      <SectionHeader hideToggle
        icon={Info}
        title="Activity Details"
        description="Key performance indicators and summary statistics"
        isExpanded={isDetailsExpanded}
        onToggle={() => setIsDetailsExpanded(!isDetailsExpanded)}
        exportActions={exportActions}
        infoContent={{
          title: "Activity Details",
          description: isCycling
            ? "High-level summary of your session, including duration, distance, total work (KJ), and physiological power and load metrics like xPower and BikeScore™."
            : `Detailed ${sportMeta.label.toLowerCase()} session breakdown including duration, ${isStrength ? 'volume tonnage, sets, RPE' : 'distance, pace'}, heart rate, and unified training stress.`
        }}
      />
      
      <AnimatePresence>
        {isDetailsExpanded && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="space-y-5">
              <div className="flex justify-between items-center gap-3 pb-3 border-b border-app-border/50">
                <span className="text-[10px] uppercase tracking-widest font-bold text-app-muted">Activity Name</span>
                {isEditingName ? (
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" aria-label="Activity name"
                      value={editedName}
                      onChange={(e) => setEditedName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (currentActivityId) {
                            updateActivityName(currentActivityId, editedName);
                          }
                          setIsEditingName(false);
                        } else if (e.key === 'Escape') {
                          setIsEditingName(false);
                        }
                      }}
                      className="bg-app-bg border border-app-border rounded px-2 py-1 text-xs focus:border-orange-500 outline-none w-48"
                      autoFocus
                    />
                    <button 
                      onClick={() => {
                        if (currentActivityId) {
                          updateActivityName(currentActivityId, editedName);
                        }
                        setIsEditingName(false);
                      }}
                      type="button" aria-label="Save activity name" className="p-1 hover:bg-orange-500/10 rounded text-orange-500"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button 
                      onClick={() => setIsEditingName(false)}
                      type="button" aria-label="Cancel activity name edit" className="p-1 hover:bg-red-500/10 rounded text-red-500"
                    >
                      <XCircle className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">{summary.name}</span>
                    <button 
                      onClick={() => {
                        setEditedName(summary.name);
                        setIsEditingName(true);
                      }}
                      className="p-1 hover:bg-app-card rounded text-app-muted hover:text-orange-500 transition-colors export-ignore"
                      title="Edit Activity Name"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <MetadataGroup title="Activity Information" entries={[
                  ['Activity Date', summary.profileSnapshot?.date.date ?? 'Unresolved'],
                  ['Start Time', localSourceTime(summary.profileStartEvidence, localTimeZone)],
                  ['End Time', localInstantTime(endTime, localTimeZone)],
                ]} />
                <MetadataGroup title="Activity Duration" entries={[
                  ['Elapsed Duration', duration(elapsed)],
                  ['Active Duration', duration(active)],
                  ['Active Ratio', activeRatio === null ? '—' : numeric(activeRatio,'%',1)],
                ]} />
                <MetadataGroup title="Distance & Elevation" entries={[
                  ['Distance', numeric(summary.distance / 1000, 'KM', 2)],
                  ['Ascent', numeric(ascent, 'M')],
                  ['Descent', numeric(telemetry.descent, 'M')],
                ]} />
              </div>
              <p className="text-xs text-app-muted">Start uses source evidence; end is the last coherent processed record, not a verified session-end field.
                {isCycling && (' Cadence coverage: ' + duration(telemetry.cadenceCoverage) + (elapsed !== null && elapsed > 0 ? ' / ' + duration(elapsed) : '') + '. Active time is observed cadence above zero; uncovered intervals are not counted as inactive.')}
                {' Descent uses adjacent finite elevation differences; missing elevation can understate loss.'}
              </p>
              <div className="rounded-xl border border-app-border overflow-hidden">
                <table aria-label="Activity performance statistics" className="w-full text-xs table-fixed">
                  <thead className="bg-app-bg text-app-muted"><tr>{['Metric','Min','Avg','Max'].map((label,index) => <th key={label} scope="col" className={'px-3 py-3 font-semibold ' + (index === 0 ? 'text-left' : 'text-right')}>{label}</th>)}</tr></thead>
                  <tbody>
                    {coreRows.map(row => <tr key={row.label} className="border-t border-app-border/50"><th scope="row" className="px-3 py-3 text-left font-medium"><span className="inline-block w-2 h-2 rounded-full mr-2" style={{backgroundColor:row.color}} />{row.label}</th><td className="px-3 py-3 text-right tabular-nums">{row.min}</td><td className="px-3 py-3 text-right tabular-nums">{row.avg}</td><td className="px-3 py-3 text-right tabular-nums">{row.max}</td></tr>)}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-app-muted">Power, heart rate, speed and cadence retain existing summary averages and maxima. xPower is an activity aggregate. Torque is derived crank torque from power and positive cadence; grade uses the same qualified geometry as By Gradient. New torque, elevation and temperature statistics use finite unsmoothed processed samples; grade averages are time-weighted. A dash means unavailable.</p>
              <div className="grid grid-cols-2 gap-4">
                <MetadataGroup title="Training Load & Energy" entries={[
                  [stressTitle, numeric(summary.bikeScore,'pts')],
                  ['Relative Intensity',numeric(summary.relativeIntensity,'',2)],
                  ['Total Work',numeric(hasPower ? summary.work : null,'KJ')],
                  ['Calories',numeric(summary.calories,'KCAL')],
                  ['Session RPE',numeric(summary.rpe,'/ 10')],
                  ['Aerobic Decoupling',numeric(summary.aerobicDecoupling,'%',1)],
                  ...(summary.strengthSummary ? [['Volume tonnage',tonnageDisplay ?? '—'],['Active sets',numeric(summary.strengthSummary.activeSets)],['Total reps',numeric(summary.strengthSummary.totalReps)]] as [string,string][] : []),
                  ...(summary.swimSummary?.avgSwolf !== undefined ? [['Average SWOLF',numeric(summary.swimSummary.avgSwolf)]] as [string,string][] : []),
                  ...(summary.avgPaceSecPerKm ? [['Average pace', isSwimming ? formatPace(summary.swimSummary?.avgPaceSecPer100m || summary.avgPaceSecPerKm / 10) + ' /100 m' : isRowing ? formatPace(summary.avgPaceSecPerKm / 2) + ' /500 m' : formatPace(summary.avgPaceSecPerKm) + ' /km']] as [string,string][] : []),
                ]} />
                <MetadataGroup title="Athlete Configuration" entries={[
                  ['Effective Date', summary.profileSnapshot?.date.date ?? 'Unresolved'],
                  ['Reference CP', numeric(summary.profileSnapshot?.inputs.cp.value,'W')],
                  ...(summary.profileSnapshot?.schemaVersion === 2 ? [['Reference CP provenance', referenceCPProvenance(summary.profileSnapshot.inputs.cp.provenance)]] as [string,string][] : []),
                  ['Estimate CP', numeric(estimatedCp,'W')],
                  ['Body Mass', numeric(bodyMass,weightUnit.toUpperCase(),1)],
                  ['Power Origin', powerOriginLabel],
                  ['Equipment', equipmentName ?? 'Not assigned'],
                ]} />
              </div>
            </div>

            <div className={cn(
              "mt-8 grid gap-3 export-ignore",
              summary.source === 'manual' && isStrength ? "grid-cols-1" : (summary.source === 'manual' || isStrength) ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-3"
            )}>
              {summary.source !== 'manual' && (
                <button 
                  onClick={exportOriginal}
                  className="flex items-center justify-center gap-2 py-3 bg-app-card/50 hover:bg-app-card/80 border border-app-border hover:border-orange-500/30 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all group"
                  title="Download Original File"
                >
                  <FileDown className="w-3 h-3 text-orange-500 group-hover:scale-110 transition-transform" />
                  ORIGINAL
                </button>
              )}
              {!isStrength && (
                <button 
                  onClick={exportGPX}
                  className="flex items-center justify-center gap-2 py-3 bg-app-card/50 hover:bg-app-card/80 border border-app-border hover:border-orange-500/30 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all group"
                  title="Download GPX File"
                >
                  <Download className="w-3 h-3 text-orange-500 group-hover:scale-110 transition-transform" />
                  GPX
                </button>
              )}
              <button 
                onClick={exportFullCSV}
                className="flex items-center justify-center gap-2 py-3 bg-app-card/50 hover:bg-app-card/80 border border-app-border hover:border-orange-500/30 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all group"
                title="Download Full Activity CSV"
              >
                <Table className="w-3 h-3 text-orange-500 group-hover:scale-110 transition-transform" />
                CSV
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
