import { meanMeasuredPco, peakDynamicsWindow, positionCoverage } from '../../lib/cyclingDynamicsEvidence';
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  RotateCw, 
  MoveHorizontal, 
  Image,
  FileSpreadsheet
} from 'lucide-react';
import { SectionHeader, ExportAction } from '../ui/SectionHeader';
import { ActivitySummary, CyclingDataPoint } from '../../types';
import { exportComponentAsImage } from '../../lib/chartExport';
import { exportToCSV } from '../../lib/csvExport';
import { cn } from '../../lib/utils';
import seatedSvg from '../../assets/images/seated_cyclist.svg';
import standingSvg from '../../assets/images/standing_cyclist.svg';
import { circularMean } from '../../lib/csvParser';
import { METRIC_COLORS } from '../../constants/metricColors';

interface CyclingDynamicsSectionProps {
  summary: ActivitySummary;
  data: CyclingDataPoint[];
  showPco: boolean;
  showPosition: boolean;
  hasPco: boolean;
  hasPosition: boolean;
  activePoint: number | null;
  setActivePoint: (index: number | null) => void;
  isExpanded: boolean;
  setIsExpanded: (expanded: boolean) => void;
}

function angleSpan(start?: number, end?: number): number | undefined {
  return start === undefined || end === undefined ? undefined : (end - start + 360) % 360;
}

function phaseFor(side: "left" | "right", points: CyclingDataPoint[], point?: CyclingDataPoint) {
  const starts = [], ends = [], peakStarts = [], peakEnds = [];
  for (const sample of point ? [point] : points) {
    const start = sample[side === "left" ? "leftPowerPhaseStart" : "rightPowerPhaseStart"];
    const end = sample[side === "left" ? "leftPowerPhaseEnd" : "rightPowerPhaseEnd"];
    const peakStart = sample[side === "left" ? "leftPowerPhasePeakStart" : "rightPowerPhasePeakStart"];
    const peakEnd = sample[side === "left" ? "leftPowerPhasePeakEnd" : "rightPowerPhasePeakEnd"];
    if (start !== undefined && end !== undefined) { starts.push(start); ends.push(end); }
    if (peakStart !== undefined && peakEnd !== undefined) { peakStarts.push(peakStart); peakEnds.push(peakEnd); }
  }
  return {
    start: starts.length ? circularMean(starts) : undefined,
    end: ends.length ? circularMean(ends) : undefined,
    peakStart: peakStarts.length ? circularMean(peakStarts) : undefined,
    peakEnd: peakEnds.length ? circularMean(peakEnds) : undefined,
  };
}

type MaxAvgPowerWindow = 'none' | '5s' | '1m' | '5m' | '20m' | '60m';

/**
 * Visualizer for 360-degree Crank Power Phase Dial (Garmin-style pedal clock)
 */
const PedalClock: React.FC<{
  side: 'Left' | 'Right';
  balance: number;
  hasBalanceData?: boolean;
  powerPhaseStart?: number;
  powerPhaseEnd?: number;
  peakPowerStart?: number;
  peakPowerEnd?: number;
  habitualStart?: number;
  habitualEnd?: number;
}> = ({
  side,
  balance,
  hasBalanceData = true,
  powerPhaseStart,
  powerPhaseEnd,
  peakPowerStart,
  peakPowerEnd,
  habitualStart,
  habitualEnd
}) => {
  const polarToCartesian = (centerX: number, centerY: number, radius: number, angleInDegrees: number) => {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians)
    };
  };

  const describeArc = (x: number, y: number, radius: number, startAngleDeg: number, endAngleDeg: number) => {
    let sweep = endAngleDeg - startAngleDeg;
    if (sweep < 0) sweep += 360;
    if (sweep >= 360) sweep = 359.99;

    const start = polarToCartesian(x, y, radius, startAngleDeg);
    const end = polarToCartesian(x, y, radius, startAngleDeg + sweep);
    const largeArcFlag = sweep <= 180 ? '0' : '1';

    return [
      'M', start.x, start.y,
      'A', radius, radius, 0, largeArcFlag, 1, end.x, end.y
    ].join(' ');
  };

  const cx = 180;
  const cy = 180;
  // Significantly enlarged radius: 240px interior circle gives massive open space for center text
  const radius = 120;
  const peakRadius = 120;

  const isLeft = side === 'Left';
  const phaseColor = isLeft ? METRIC_COLORS.leftPedal.hex : METRIC_COLORS.rightPedal.hex;
  const peakColor = METRIC_COLORS.peakPowerPhase.hex;

  const powerPhasePath = powerPhaseStart !== undefined && powerPhaseEnd !== undefined
    ? describeArc(cx, cy, radius, powerPhaseStart, powerPhaseEnd) : undefined;
  const peakPhasePath = peakPowerStart !== undefined && peakPowerEnd !== undefined
    ? describeArc(cx, cy, peakRadius, peakPowerStart, peakPowerEnd) : undefined;
  const habitualPath = (habitualStart !== undefined && habitualEnd !== undefined)
    ? describeArc(cx, cy, radius, habitualStart, habitualEnd)
    : null;

  // Compute power phase total arc length (accounting for crossing TDC)
  const arcLength = angleSpan(powerPhaseStart, powerPhaseEnd);

  return (
    <div className="flex flex-col items-center justify-center p-4 bg-app-bg/30 border border-app-border/40 rounded-3xl w-full max-w-[440px] relative">
      {/* Top Header Row: Side Label & Peak Power Angle Badge */}
      <div className="flex items-center justify-between w-full px-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: phaseColor }} />
          <span className="text-sm font-bold uppercase tracking-wider text-app-text">{side} Pedal</span>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-app-card border border-app-border text-[10px] font-mono shadow-sm">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: peakColor }} />
          <span className="text-app-muted font-bold">Peak Range:</span>
          <span className="text-app-text font-bold">{peakPowerStart !== undefined && peakPowerEnd !== undefined ? Math.round(peakPowerStart) + '°–' + Math.round(peakPowerEnd) + '°' : 'Unavailable'}</span>
        </div>
      </div>

      {/* Drive Start Callout */}
      <div className="flex items-center justify-center mb-1">
        <span className="text-xs font-semibold text-app-muted tracking-wide flex items-center gap-1.5">
          <span className="italic">Drive Start:</span>
          <span className="font-mono text-app-text font-bold">{powerPhaseStart === undefined ? 'Unavailable' : Math.round(powerPhaseStart) + '°'}</span>
        </span>
      </div>

      {/* Significantly Enlarged 360° Pedal Clock SVG */}
      <div className="relative w-full max-w-[368px] aspect-square flex items-center justify-center">
        <svg viewBox="-24 0 408 360" className="w-full h-full">
          {/* Base dial track */}
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="var(--app-border)" strokeWidth="11" opacity="0.3" />

          {/* Faint Habitual / Average Arc Baseline (when comparing against a live stroke) */}
          {habitualPath && (
            <path
              d={habitualPath}
              fill="none"
              stroke="var(--app-muted)"
              strokeWidth="11"
              strokeDasharray="4 4"
              opacity="0.35"
              strokeLinecap="round"
            />
          )}

          {/* Clock Face Cardinal Labels positioned with massive 25px+ clearance outside the circle */}
          <text x={cx} y={26} textAnchor="middle" fill="var(--app-muted)" fontSize="10" fontWeight="bold">12 (TDC 0°)</text>
          <text x={328} y={184} textAnchor="start" fill="var(--app-muted)" fontSize="10" fontWeight="bold">3 (90°)</text>
          <text x={cx} y={340} textAnchor="middle" fill="var(--app-muted)" fontSize="10" fontWeight="bold">6 (BDC 180°)</text>
          <text x={32} y={184} textAnchor="end" fill="var(--app-muted)" fontSize="10" fontWeight="bold">9 (270°)</text>

          {/* Power Phase Arc (Full propulsive sweep) */}
          <path
            d={powerPhasePath}
            fill="none"
            stroke={phaseColor}
            strokeWidth="12"
            strokeLinecap="round"
            className="transition-all duration-300"
          />

          {/* Peak Power Phase Arc (Max torque band) */}
          <path
            d={peakPhasePath}
            fill="none"
            stroke={peakColor}
            strokeWidth="15"
            strokeLinecap="round"
            className="transition-all duration-300"
          />

          {/* Clockwise Rotation Arrow at Top */}
          <path
            d={describeArc(cx, cy, radius + 18, 335, 30)}
            fill="none"
            stroke="var(--app-muted)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.5"
          />
          <polygon
            points={`${polarToCartesian(cx, cy, radius + 18, 30).x},${polarToCartesian(cx, cy, radius + 18, 30).y} ${polarToCartesian(cx, cy, radius + 13, 26).x},${polarToCartesian(cx, cy, radius + 13, 26).y} ${polarToCartesian(cx, cy, radius + 23, 26).x},${polarToCartesian(cx, cy, radius + 23, 26).y}`}
            fill="var(--app-muted)"
            opacity="0.5"
          />
        </svg>

        {/* Center Readout with generous whitespace, strictly contained inside the wide 220px+ inner hole */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6">
          {hasBalanceData ? (
            <>
              <div className="flex items-baseline">
                <span className="text-4xl sm:text-5xl font-bold font-mono tracking-tight text-app-text">
                  {Math.round(balance)}
                </span>
                <span className="text-base font-bold text-app-muted ml-0.5">%</span>
              </div>
              <span className="text-xs font-semibold text-app-muted mt-0.5">
                {side} Balance
              </span>
            </>
          ) : (
            <div className="flex flex-col items-center mb-1">
              <span className="text-3xl sm:text-4xl font-bold font-mono tracking-tight text-app-muted/60">
                --
              </span>
              <span className="text-[11px] font-medium text-app-muted text-center leading-tight mt-0.5">
                Balance unavailable
              </span>
            </div>
          )}

          <div className="text-[11px] sm:text-xs font-mono text-app-muted mt-3 flex items-center gap-1.5 whitespace-nowrap bg-app-bg/60 px-3.5 py-1 rounded-full border border-app-border/40 shadow-sm">
            <span className="text-app-muted font-semibold">Arc Span:</span>
            <strong className="text-app-text font-bold">{arcLength === undefined ? 'Unavailable' : Math.round(arcLength) + '°'}</strong>
          </div>
        </div>
      </div>

      {/* Drive End Callout */}
      <div className="flex items-center justify-center mt-1">
        <span className="text-xs font-semibold text-app-muted tracking-wide flex items-center gap-1.5">
          <span className="italic">Drive End:</span>
          <span className="font-mono text-app-text font-bold">{powerPhaseEnd === undefined ? 'Unavailable' : Math.round(powerPhaseEnd) + '°'}</span>
        </span>
      </div>
    </div>
  );
};

/**
 * Garmin Pedal Platform Center Offset (PCO) Graphic
 * Exact reproduction of Garmin pedal anatomy:
 * - Garmin Definition: Positive (+) is Outboard (away from frame), Negative (−) is Inboard (toward frame/crank).
 * - Left Pedal: Spindle attaches on the RIGHT (inboard towards frame). Outboard (+) is Left, Inboard (−) is Right.
 *   Labels above Left pedal: [+] on Left (outboard), [−] on Right (inboard). Red line moves towards [+] (left) for positive offset (+ mm).
 * - Right Pedal: Spindle attaches on the LEFT (inboard towards frame). Inboard (−) is Left, Outboard (+) is Right.
 *   Labels above Right pedal: [−] on Left (inboard), [+] on Right (outboard). Red line moves towards [+] (right) for positive offset (+ mm).
 */
const PedalGraphic: React.FC<{
  side: 'Left' | 'Right';
  offsetMm: number;
}> = ({ side, offsetMm }) => {
  const isLeft = side === 'Left';
  // Clamped pixel translation for the red offset indicator:
  // On Left pedal: positive offset shifts LEFT (-X in SVG towards outboard +).
  // On Right pedal: positive offset shifts RIGHT (+X in SVG towards outboard +).
  const maxVisualMm = 15;
  const clampedMm = Math.max(-maxVisualMm, Math.min(maxVisualMm, offsetMm));
  // 1.8px per mm offset across a 100px viewBox
  const visualPxOffset = isLeft ? -(clampedMm * 1.8) : (clampedMm * 1.8);

  return (
    <div className="flex flex-col items-center py-2">
      {/* Garmin Top Signage: Left pedal has + (outboard) on left, - (inboard) on right. Right pedal has - (inboard) on left, + (outboard) on right. */}
      <div className="flex items-center justify-between w-full max-w-[130px] text-xs font-bold text-app-muted px-2 mb-1 select-none">
        <span 
          title={isLeft ? "Outboard (+)" : "Inboard (−)"}
          className={cn("text-base font-extrabold transition-colors", (isLeft ? offsetMm >= 0 : offsetMm < 0) ? "text-app-text" : "text-app-muted/50")}
        >
          {isLeft ? '+' : '−'}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-app-muted/80 font-bold">
          {side}
        </span>
        <span 
          title={isLeft ? "Inboard (−)" : "Outboard (+)"}
          className={cn("text-base font-extrabold transition-colors", (!isLeft ? offsetMm >= 0 : offsetMm < 0) ? "text-app-text" : "text-app-muted/50")}
        >
          {isLeft ? '−' : '+'}
        </span>
      </div>

      <div className="relative w-28 h-28 flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {/* Pedal body outline */}
          <path
            d="M 30,22 L 70,22 C 75,22 78,26 76,32 L 70,75 C 69,80 65,84 60,84 L 40,84 C 35,84 31,80 30,75 L 24,32 C 22,26 25,22 30,22 Z"
            fill="none"
            stroke="var(--app-muted)"
            strokeWidth="3"
            strokeOpacity="0.6"
          />
          {/* Pedal cleat pocket */}
          <rect x="36" y="32" width="28" height="34" rx="4" fill="none" stroke="var(--app-border)" strokeWidth="2" />
          
          {/* Spindle attachment & threaded axle stub:
              Left Pedal spindle attaches to the crank on the RIGHT (x > 70).
              Right Pedal spindle attaches to the crank on the LEFT (x < 30). */}
          {isLeft ? (
            <>
              {/* Spindle barrel on right */}
              <rect x="74" y="44" width="12" height="12" rx="2" fill="var(--app-muted)" fillOpacity="0.4" stroke="var(--app-muted)" strokeWidth="1" />
              {/* Spindle threaded collar lines */}
              <line x1="86" y1="46" x2="86" y2="54" stroke="var(--app-muted)" strokeWidth="1.5" />
              <line x1="90" y1="47" x2="90" y2="53" stroke="var(--app-muted)" strokeWidth="1.5" />
              <line x1="94" y1="48" x2="94" y2="52" stroke="var(--app-muted)" strokeWidth="1.5" />
            </>
          ) : (
            <>
              {/* Spindle barrel on left */}
              <rect x="14" y="44" width="12" height="12" rx="2" fill="var(--app-muted)" fillOpacity="0.4" stroke="var(--app-muted)" strokeWidth="1" />
              {/* Spindle threaded collar lines */}
              <line x1="14" y1="46" x2="14" y2="54" stroke="var(--app-muted)" strokeWidth="1.5" />
              <line x1="10" y1="47" x2="10" y2="53" stroke="var(--app-muted)" strokeWidth="1.5" />
              <line x1="6" y1="48" x2="6" y2="52" stroke="var(--app-muted)" strokeWidth="1.5" />
            </>
          )}

          {/* Neutral Center reference line (dashed gray) */}
          <line x1="50" y1="12" x2="50" y2="88" stroke="var(--app-muted)" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />

          {/* Active Platform Center Offset Indicator Line */}
          <line
            x1={50 + visualPxOffset}
            y1="10"
            x2={50 + visualPxOffset}
            y2="90"
            stroke={isLeft ? METRIC_COLORS.pcoLeft.hex : METRIC_COLORS.pcoRight.hex}
            strokeWidth="3.5"
            strokeLinecap="round"
            className="transition-all duration-300"
          />
        </svg>
      </div>

      <div className="text-center mt-2">
        <div className="text-xl sm:text-2xl font-bold font-mono text-app-text">
          {offsetMm === 0 ? '0' : offsetMm > 0 ? '+' + offsetMm.toFixed(1) : '−' + Math.abs(offsetMm).toFixed(1)} MM
        </div>
        <span className="text-[11px] text-app-muted font-medium block">
          PCO {side} <span className="text-[10px] text-app-muted/80">({Math.abs(offsetMm) < 0.5 ? 'Center' : offsetMm > 0 ? 'Outboard' : 'Inboard'})</span>
        </span>
      </div>
    </div>
  );
};

/**
 * Garmin Exact Silhouette Rider & Bike Graphic
 * Renders the user's exact SVG files directly.
 */
const GarminRiderGraphic: React.FC<{
  position: 'seated' | 'standing';
}> = ({ position }) => {
  const isStanding = position === 'standing';
  const src = isStanding ? standingSvg : seatedSvg;
  const alt = isStanding ? "Standing Position Cyclist" : "Seated Position Cyclist";

  return (
    <img
      src={src}
      alt={alt}
      className="w-28 h-28 sm:w-32 sm:h-32 object-contain select-none pointer-events-none"
    />
  );
};

export const CyclingDynamicsSection: React.FC<CyclingDynamicsSectionProps> = ({
  summary,
  data,
  showPco, showPosition, hasPco, hasPosition,
  activePoint,
  setActivePoint,
  isExpanded,
  setIsExpanded
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [maxAvgPowerWindow, setMaxAvgPowerWindow] = useState<MaxAvgPowerWindow>('none');

  const dynamics = summary.cyclingDynamics;
  const sourcePower = summary.powerProcessing?.origin === "source";
  const peakWindowIndices = useMemo(() => {
    const seconds = { none: 0, "5s": 5, "1m": 60, "5m": 300, "20m": 1200, "60m": 3600 };
    return peakDynamicsWindow(data, seconds[maxAvgPowerWindow]);
  }, [data, maxAvgPowerWindow]);
  const ridePosition = useMemo(() => positionCoverage(data, Infinity, sourcePower), [data, sourcePower]);
  const ridePco = useMemo(() => ({ left: meanMeasuredPco(data, "left"), right: meanMeasuredPco(data, "right") }), [data]);
  const computedMetrics = useMemo(() => {
    const window = peakWindowIndices;
    const point = !window && activePoint !== null ? data[activePoint] : undefined;
    const subset = window ? data.slice(window.start, window.end + 1) : data;
    const observations = window ? subset.filter(sample => new Date(sample.timestamp).getTime() >= window.startTime) : subset;
    const balances = point ? [] : observations.flatMap(p => p.leftRightBalance !== undefined ? [p.leftRightBalance] : []);
    const leftBalance = point ? point.leftRightBalance : balances.length > 0
      ? balances.reduce((sum, value) => sum + value, 0) / balances.length : undefined;
    return {
      isInstantaneous: Boolean(point),
      pointTimestamp: point?.timestamp,
      riderPosition: point?.riderPosition,
      riderPositionEvidence: point?.riderPositionEvidence,
      power: point?.power,
      cadence: point?.cadence,
      leftBalance,
      rightBalance: leftBalance === undefined ? undefined : 100 - leftBalance,
      leftPco: point ? point.leftPco : window ? meanMeasuredPco(observations, "left") : ridePco.left,
      rightPco: point ? point.rightPco : window ? meanMeasuredPco(observations, "right") : ridePco.right,
      leftPcoEvidence: point?.leftPcoEvidence,
      rightPcoEvidence: point?.rightPcoEvidence,
      leftPP: phaseFor("left", observations, point),
      rightPP: phaseFor("right", observations, point),
      ...(window ? positionCoverage(subset, window.endTime, sourcePower, window.startTime) : ridePosition),
    };
  }, [activePoint, data, peakWindowIndices, ridePco, ridePosition, sourcePower]);
  const exportActions: ExportAction[] = [
    {
      label: 'Dynamics Panel (PNG)',
      icon: Image,
      onClick: async () => {
        if (containerRef.current) {
          const fileName = `Velo_CyclingDynamics_${new Date().getTime()}.png`;
          await exportComponentAsImage(containerRef.current, fileName);
        }
      }
    },
    {
      label: 'Dynamics Summary & Position Breakdown (CSV)',
      icon: FileSpreadsheet,
      onClick: async () => {
        const positionRows = [
          ["Seated", ridePosition.seatedSeconds, ridePosition.seatedAvgPower],
          ["Standing", ridePosition.standingSeconds, ridePosition.standingAvgPower],
          ["Transition", ridePosition.transitionSeconds, undefined],
          ["Unknown", ridePosition.unknownPositionSeconds, undefined],
          ["Unqualified", ridePosition.unqualifiedPositionSeconds, undefined],
        ] as const;
        const totalDuration = positionRows.reduce((total, [, seconds]) => total + (seconds ?? 0), 0);
        const leftPhase = phaseFor("left", data);
        const rightPhase = phaseFor("right", data);
        const leftArc = angleSpan(leftPhase.start, leftPhase.end)?.toFixed(1) ?? "";
        const rightArc = angleSpan(rightPhase.start, rightPhase.end)?.toFixed(1) ?? "";
        const leftPeakArc = angleSpan(leftPhase.peakStart, leftPhase.peakEnd)?.toFixed(1) ?? "";
        const rightPeakArc = angleSpan(rightPhase.peakStart, rightPhase.peakEnd)?.toFixed(1) ?? "";
        const rows = [
          {
            'Category': 'Overall Ride',
            'Subcategory': 'Averages',
            'Time (s)': summary.duration || '',
            'Share of Ride (%)': '100%',
            'Avg Power (W)': summary.avgPower || '',
            'L/R Balance (% Left)': dynamics?.avgLeftBalance !== undefined ? `${Math.round(dynamics?.avgLeftBalance)}%` : '',
            'L/R Balance (% Right)': dynamics?.avgRightBalance !== undefined ? `${Math.round(dynamics?.avgRightBalance)}%` : '',
            ...(showPco ? { 'Left PCO (mm)': ridePco.left?.toFixed(1) ?? '', 'Right PCO (mm)': ridePco.right?.toFixed(1) ?? '' } : {}),
            'Left PP Start (°)': leftPhase.start ?? '',
            'Left PP End (°)': leftPhase.end ?? '',
            'Left PP Arc (°)': leftArc,
            'Right PP Start (°)': rightPhase.start ?? '',
            'Right PP End (°)': rightPhase.end ?? '',
            'Right PP Arc (°)': rightArc,
            'Left Peak PP Start (°)': leftPhase.peakStart ?? '',
            'Left Peak PP End (°)': leftPhase.peakEnd ?? '',
            'Left Peak PP Arc (°)': leftPeakArc,
            'Right Peak PP Start (°)': rightPhase.peakStart ?? '',
            'Right Peak PP End (°)': rightPhase.peakEnd ?? '',
            'Right Peak PP Arc (°)': rightPeakArc
          },
        ];

        const columns = Object.fromEntries(Object.keys(rows[0]).map(key => [key, ""]));
        const positions = showPosition ? positionRows.flatMap(([name, seconds, power]) => seconds === undefined ? [] : [{
          ...columns, Category: "Rider Position", Subcategory: name, "Time (s)": seconds,
          "Share of Ride (%)": totalDuration > 0 ? Math.round((seconds / totalDuration) * 100) + "%" : "",
          "Avg Power (W)": power ?? "",
        }]) : [];
        await exportToCSV([...rows, ...positions], `Velo_Dynamics_Summary_Postural_${Date.now()}.csv`);
      }
    },
    {
      label: 'Peak Power Window Dynamics (CSV)',
      icon: FileSpreadsheet,
      onClick: async () => {
        if (!peakWindowIndices) {
          const rows = [{
            'Status': 'No Peak Power Window Selected',
            'Note': 'Select a Peak Power Window (5s, 1m, 5m, 20m, 60m) above the dials to export interval dynamics.'
          }];
          await exportToCSV(rows, `Velo_Dynamics_PeakPower_None_${Date.now()}.csv`);
          return;
        }

        const { start, end } = peakWindowIndices;
        const windowData = data.slice(start, end + 1).filter(sample => new Date(sample.timestamp).getTime() >= peakWindowIndices.startTime);

        const lArc = angleSpan(computedMetrics.leftPP.start, computedMetrics.leftPP.end)?.toFixed(1) ?? "";
        const rArc = angleSpan(computedMetrics.rightPP.start, computedMetrics.rightPP.end)?.toFixed(1) ?? "";
        const lPeakArc = angleSpan(computedMetrics.leftPP.peakStart, computedMetrics.leftPP.peakEnd)?.toFixed(1) ?? "";
        const rPeakArc = angleSpan(computedMetrics.rightPP.peakStart, computedMetrics.rightPP.peakEnd)?.toFixed(1) ?? "";
        const avgPower = peakWindowIndices.avgPower;
        const rows = windowData.map(pt => ({
          'Interval Window': maxAvgPowerWindow,
          'Interval Avg Power (W)': avgPower,
          'Interval L/R Balance (% Left)': computedMetrics.leftBalance?.toFixed(1) ?? '',
          ...(showPco ? { 'Interval Left PCO (mm)': computedMetrics.leftPco?.toFixed(1) ?? '', 'Interval Right PCO (mm)': computedMetrics.rightPco?.toFixed(1) ?? '' } : {}),
          'Interval Left PP Arc (°)': lArc,
          'Interval Right PP Arc (°)': rArc,
          'Interval Left Peak PP Arc (°)': lPeakArc,
          'Interval Right Peak PP Arc (°)': rPeakArc,
          'Second in Window': (new Date(pt.timestamp).getTime() - peakWindowIndices.startTime) / 1000,
          'Timestamp': pt.timestamp || '',
          'Instant Power (W)': pt.power ?? '',
          'Instant Cadence (rpm)': pt.cadence ?? '',
          'Instant L/R Balance (% Left)': pt.leftRightBalance ?? '',
          ...(showPco ? { 'Instant Left PCO (mm)': pt.leftPco ?? '', 'Left PCO Evidence': pt.leftPcoEvidence ?? '', 'Instant Right PCO (mm)': pt.rightPco ?? '', 'Right PCO Evidence': pt.rightPcoEvidence ?? '' } : {}),
          'Instant Left PP Start (°)': pt.leftPowerPhaseStart ?? '',
          'Instant Left PP End (°)': pt.leftPowerPhaseEnd ?? '',
          'Instant Right PP Start (°)': pt.rightPowerPhaseStart ?? '',
          'Instant Right PP End (°)': pt.rightPowerPhaseEnd ?? '',
          ...(showPosition ? { 'Rider Position': pt.riderPosition ?? '', 'Rider Position Evidence': pt.riderPositionEvidence ?? '' } : {}),
        }));

        await exportToCSV(rows, `Velo_Dynamics_PeakPower_${maxAvgPowerWindow}_${Date.now()}.csv`);
      }
    }
  ];

  return (
    <div ref={containerRef} className="bg-app-card border border-app-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8">
      <SectionHeader hideToggle
        icon={RotateCw}
        title="Cycling Dynamics"
        description="Dual-sided pedal stroke power phase, platform center offset, and seated/standing telemetry"
        isExpanded={isExpanded}
        onToggle={() => setIsExpanded(!isExpanded)}
        exportActions={exportActions}
        infoContent={{
          title: "Garmin Cycling Dynamics",
          description: "Dual-sided pedal telemetry showing Left/Right power balance, crank angle Power Phase (PP), Peak Power Phase (PPP), and Platform Center Offset (PCO) foot placement."
        }}
      />

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6 sm:space-y-8"
          >
            {/* Top Garmin "Max Avg Power" segmented button bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-b border-app-border/40 pb-4">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-app-muted">
                  Max Avg Power
                </span>
                {peakWindowIndices && 'avgPower' in peakWindowIndices && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 font-bold">
                    {peakWindowIndices.avgPower} W Peak
                  </span>
                )}
              </div>

              {/* Segmented control buttons */}
              <div className="flex bg-app-bg/60 p-1 rounded-full border border-app-border self-start sm:self-auto overflow-x-auto no-scrollbar">
                {(['none', '5s', '1m', '5m', '20m', '60m'] as MaxAvgPowerWindow[]).map((window) => {
                  const labelMap: Record<MaxAvgPowerWindow, string> = {
                    none: 'None',
                    '5s': '5 sec',
                    '1m': '1 min',
                    '5m': '5 min',
                    '20m': '20 min',
                    '60m': '60 min'
                  };
                  const isActive = maxAvgPowerWindow === window;
                  return (
                    <button
                      key={window}
                      onClick={() => setMaxAvgPowerWindow(window)}
                      className={cn(
                        "px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap",
                        isActive
                          ? "bg-orange-500 text-black shadow-lg shadow-orange-500/20"
                          : "text-app-muted hover:text-app-text"
                      )}
                    >
                      {labelMap[window]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Power Phase Heading & Dual Crank Circles */}
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-2 mb-2 flex-wrap justify-center">
                <h3 className="text-base sm:text-lg font-bold tracking-tight text-app-text">
                  Power Phase
                </h3>
                {maxAvgPowerWindow !== 'none' && peakWindowIndices ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 font-bold border border-orange-500/30">
                    Peak {maxAvgPowerWindow}: {peakWindowIndices.avgPower} W Avg
                  </span>
                ) : computedMetrics.isInstantaneous && (
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30 flex items-center gap-1.5 flex-wrap justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    <span>Live Stroke: {computedMetrics.pointTimestamp ? new Date(computedMetrics.pointTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}</span>
                    {computedMetrics.power !== undefined && (
                      <span className="text-orange-400 font-extrabold">• {computedMetrics.power} W</span>
                    )}
                    {computedMetrics.cadence !== undefined && computedMetrics.cadence > 0 && (
                      <span className="text-app-text">• {computedMetrics.cadence} RPM</span>
                    )}
                    {showPosition && computedMetrics.riderPosition && (
                      <span
                        className="uppercase text-[9px] px-1.5 py-0.2 rounded font-bold ml-0.5"
                        style={{
                          backgroundColor: computedMetrics.riderPosition === 'standing'
                            ? `${METRIC_COLORS.riderStanding.hex}26`
                            : `${METRIC_COLORS.riderPosition.hex}26`,
                          color: computedMetrics.riderPosition === 'standing'
                            ? METRIC_COLORS.riderStanding.hex
                            : METRIC_COLORS.riderPosition.hex
                        }}
                      >
                        {computedMetrics.riderPosition}{computedMetrics.riderPositionEvidence === "carried-forward" && " · carried forward"}
                      </span>
                    )}
                  </span>
                )}
              </div>

              {/* Intuitive Visual Legend for Crank Arcs */}
              <div className="flex items-center justify-center gap-4 text-[10px] text-app-muted font-bold uppercase tracking-wider mb-3 flex-wrap">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-1.5 rounded-full inline-block" style={{ backgroundColor: METRIC_COLORS.leftPedal.hex }} />
                  <span className="w-3 h-1.5 rounded-full inline-block" style={{ backgroundColor: METRIC_COLORS.rightPedal.hex }} /> Power Phase (L / R)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-full inline-block" style={{ backgroundColor: METRIC_COLORS.peakPowerPhase.hex }} /> Peak Torque (Max)
                </span>
                {computedMetrics.isInstantaneous && (
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-1 rounded-full border border-dashed border-app-muted inline-block" /> Habitual Ride Avg
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 sm:gap-12 w-full max-w-5xl justify-items-center">
                <PedalClock
                  side="Left"
                  balance={computedMetrics.leftBalance ?? 0}
                  hasBalanceData={computedMetrics.leftBalance !== undefined}
                  powerPhaseStart={computedMetrics.leftPP.start}
                  powerPhaseEnd={computedMetrics.leftPP.end}
                  peakPowerStart={computedMetrics.leftPP.peakStart}
                  peakPowerEnd={computedMetrics.leftPP.peakEnd}
                  habitualStart={computedMetrics.isInstantaneous ? dynamics?.avgLeftPowerPhase?.start : undefined}
                  habitualEnd={computedMetrics.isInstantaneous ? dynamics?.avgLeftPowerPhase?.end : undefined}
                />
                <PedalClock
                  side="Right"
                  balance={computedMetrics.rightBalance ?? 0}
                  hasBalanceData={computedMetrics.leftBalance !== undefined}
                  powerPhaseStart={computedMetrics.rightPP.start}
                  powerPhaseEnd={computedMetrics.rightPP.end}
                  peakPowerStart={computedMetrics.rightPP.peakStart}
                  peakPowerEnd={computedMetrics.rightPP.peakEnd}
                  habitualStart={computedMetrics.isInstantaneous ? dynamics?.avgRightPowerPhase?.start : undefined}
                  habitualEnd={computedMetrics.isInstantaneous ? dynamics?.avgRightPowerPhase?.end : undefined}
                />
              </div>
            </div>

            {/* Horizontal Divider */}
            <div className="w-full border-t border-app-border/40" />

            {/* Bottom 2-Column Section: Platform Center Offset (PCO) & Position */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 divide-y md:divide-y-0 md:divide-x divide-app-border/40">
              {/* Left Column: Platform Center Offset (PCO) */}
              {showPco && <div className="flex flex-col items-center pt-4 md:pt-0 md:pr-6">
                <h4 className="text-sm font-bold tracking-tight text-app-text mb-4">
                  Platform Center Offset (PCO)
                </h4>
                {!hasPco ? <p className="text-sm text-app-muted">No qualified PCO readings in this recording.</p> : (
                  <div className="grid grid-cols-2 gap-4 w-full justify-items-center">
                    {(["Left", "Right"] as const).map(side => {
                      const value = side === "Left" ? computedMetrics.leftPco : computedMetrics.rightPco;
                      const evidence = side === "Left" ? computedMetrics.leftPcoEvidence : computedMetrics.rightPcoEvidence;
                      return <div className="w-full text-center" key={side}>
                        {value === undefined ? <p className="text-sm text-app-muted">{side} PCO unavailable</p>
                          : <PedalGraphic side={side} offsetMm={value} />}
                        {evidence === "carried-forward" && <p className="text-xs text-app-muted">Carried forward</p>}
                      </div>;
                    })}
                  </div>
                )}
              </div>}

              {showPosition && <div className="flex flex-col items-center pt-6 md:pt-0 md:pl-6">
                <h4 className="text-sm font-bold tracking-tight text-app-text mb-4">
                  Rider Position
                </h4>
                {!hasPosition && <p className="text-sm text-app-muted">No qualified rider position readings in this recording.</p>}
                {hasPosition && computedMetrics.isInstantaneous && !computedMetrics.riderPosition && <p className="text-sm text-app-muted">Position unavailable at cursor.</p>}
                {hasPosition && computedMetrics.seatedSeconds === undefined && <p className="text-sm text-app-muted">No timed rider position coverage in this view.</p>}
                {hasPosition && computedMetrics.seatedSeconds !== undefined && <>

                <div className="grid grid-cols-2 gap-4 w-full justify-items-center">
                  {/* Seated Cyclist */}
                  <div className="flex flex-col items-center py-2">
                    <GarminRiderGraphic position="seated" />
                    <div className="text-center mt-2">
                      <div className="text-xl sm:text-2xl font-bold font-mono text-app-text">
                        {computedMetrics.seatedSeconds !== undefined ? `${Number(computedMetrics.seatedSeconds.toFixed(1))} S` : '--'}
                      </div>
                      <span className="text-[11px] text-app-muted font-medium block">Seated Time</span>
                      {computedMetrics.seatedAvgPower !== undefined && (
                        <span className="text-[10px] font-mono text-orange-400 font-bold block mt-0.5">
                          {computedMetrics.seatedAvgPower} W avg
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Standing Cyclist */}
                  <div className="flex flex-col items-center py-2">
                    <GarminRiderGraphic position="standing" />
                    <div className="text-center mt-2">
                      <div className="text-xl sm:text-2xl font-bold font-mono text-app-text">
                        {computedMetrics.standingSeconds !== undefined ? `${Number(computedMetrics.standingSeconds.toFixed(1))} S` : '--'}
                      </div>
                      <span className="text-[11px] text-app-muted font-medium block">Standing Time</span>
                      {computedMetrics.standingAvgPower !== undefined && (
                        <span className="text-[10px] font-mono text-orange-400 font-bold block mt-0.5">
                          {computedMetrics.standingAvgPower} W avg
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-app-muted">
                  Transition {computedMetrics.transitionSeconds ?? 0} S · Unknown {computedMetrics.unknownPositionSeconds ?? 0} S · Unqualified {computedMetrics.unqualifiedPositionSeconds ?? 0} S
                </p>
                </>}
              </div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
