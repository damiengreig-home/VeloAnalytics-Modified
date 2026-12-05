import React, { useMemo, useRef, useState } from 'react';
import { BarChart3, Image } from 'lucide-react';
import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, XAxis, YAxis } from 'recharts';
import { METRIC_COLORS } from '../../constants/metricColors';
import type { CyclingDataPoint, SportCategory } from '../../types';
import { AXES, type Axis, type AxisSelection, type Field, pairKey, pointValue, possiblePairs, validateAxes } from '../../lib/customChart';
import { exportComponentAsImage } from '../../lib/chartExport';
import { SectionHeader } from '../ui/SectionHeader';

type Props = { visible: boolean; data: CyclingDataPoint[]; sportCategory?: SportCategory; metricsConfig: Record<string, { label: string; unit: string; color: string }> };
const axisLabels: Record<Axis, string> = {
  primaryX: 'Primary X (bottom)', secondaryX: 'Secondary X (top)',
  primaryY: 'Primary Y (left)', secondaryY: 'Secondary Y (right)'
};
const emptySelection = (): AxisSelection => ({ primaryX: [], secondaryX: [], primaryY: [], secondaryY: [] });

function fieldCatalogue(metrics: Props['metricsConfig'], sportCategory: SportCategory = 'cycling'): Field[] {
  const core = {
    power: { label: 'Power', unit: 'W', color: METRIC_COLORS.power.hex },
    wPrimeBalance: { label: "W' Balance", unit: 'J', color: METRIC_COLORS.wPrimeBalance.hex },
    heartRate: { label: 'Heart Rate', unit: 'BPM', color: METRIC_COLORS.heartRate.hex },
    cadence: { label: sportCategory === 'swimming' ? 'Stroke Rate' : 'Cadence', unit: sportCategory === 'cycling' ? 'RPM' : 'SPM', color: METRIC_COLORS.cadence.hex },
    speed: { label: 'Speed', unit: 'KM/H', color: METRIC_COLORS.speed.hex },
    pace: { label: 'Pace', unit: 'MIN/KM', color: METRIC_COLORS.pace.hex },
    altitude: { label: 'Altitude', unit: 'M', color: METRIC_COLORS.altitude.hex },
    slope: { label: 'Slope', unit: '%', color: METRIC_COLORS.slope.hex }
  };
  // Presence is tested against finite raw values, including recorded zero.
  const numericMetrics = { ...core, ...metrics };
  const entries: Field[] = [
    { key: 'elapsedTime', label: 'Elapsed time', unit: 'S', quantity: 'elapsedTime', colour: '#64748b' },
    { key: 'timestamp', label: 'Time (device local)', unit: 'TIME', quantity: 'timestamp', colour: '#64748b' },
    { key: 'distance', label: 'Distance', unit: 'M', quantity: 'distance', colour: METRIC_COLORS.distance.hex },
    ...Object.entries(numericMetrics).map(([key, value]) => ({ key, label: value.label, unit: value.unit, quantity: key, colour: value.color })),
    { key: 'leftRightBalance', label: 'Left balance', unit: '%', quantity: 'balance', colour: METRIC_COLORS.leftRightBalance.hex },
    { key: 'leftPco', label: 'Left PCO', unit: 'MM', quantity: 'pco', colour: METRIC_COLORS.pcoLeft.hex },
    { key: 'rightPco', label: 'Right PCO', unit: 'MM', quantity: 'pco', colour: METRIC_COLORS.pcoRight.hex }
  ];
  for (const side of ['left', 'right'] as const) {
    const label = side === 'left' ? 'Left' : 'Right';
    const colour = METRIC_COLORS[side === 'left' ? 'leftPedal' : 'rightPedal'].hex;
    for (const [suffix, title, quantity, unit, circular] of [
      ['TorqueEffectiveness', 'torque effectiveness', 'torqueEffectiveness', '%', false],
      ['PedalSmoothness', 'pedal smoothness', 'pedalSmoothness', '%', false],
      ['PowerPhaseStart', 'power phase start', 'phaseStart', '°', true],
      ['PowerPhaseEnd', 'power phase end', 'phaseEnd', '°', true],
      ['PowerPhasePeakStart', 'peak phase start', 'peakStart', '°', true],
      ['PowerPhasePeakEnd', 'peak phase end', 'peakEnd', '°', true]
    ] as const) entries.push({ key: side + suffix, label: label + ' ' + title, quantity, unit, circular, colour });
  }
  return entries;
}

function axisFormat(field: Field, value: number) {
  if (field.key === 'timestamp') return new Date(value).toLocaleTimeString([], { hour12: false });
  return Number(value.toFixed(2)).toString();
}

export function CustomChart({ visible, data, metricsConfig, sportCategory }: Props) {
  const start = data.length ? new Date(data[0].timestamp).getTime() : NaN;
  const fields = useMemo(() => fieldCatalogue(metricsConfig, sportCategory).filter(field =>
    data.some(point => pointValue(point, field.key, start) !== null)), [data, metricsConfig, sportCategory, start]);
  const byKey = useMemo(() => new Map(fields.map(field => [field.key, field])), [fields]);
  const [selection, setSelection] = useState<AxisSelection>(() => {
    const value = emptySelection();
    value.primaryX = fields.some(f => f.key === 'elapsedTime') ? ['elapsedTime'] : [];
    const y = fields.find(f => f.key === 'power') ?? fields.find(f => f.key !== 'timestamp' && f.key !== 'elapsedTime');
    if (y) value.primaryY = [y.key];
    return value;
  });
  const [selectedPairs, setSelectedPairs] = useState<string[] | null>(null);
  const [chartType, setChartType] = useState<'line' | 'scatter'>('line');
  const [expanded, setExpanded] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const invalid = validateAxes(selection, fields);
  const candidates = useMemo(() => invalid ? [] : possiblePairs(selection), [invalid, selection]);
  const xSideCount = Number(selection.primaryX.length > 0) + Number(selection.secondaryX.length > 0);
  // When two X axes are populated, require explicit series associations.
  const pairs = useMemo(() => candidates.filter(pair => selectedPairs === null ? xSideCount === 1 : selectedPairs.includes(pairKey(pair))), [candidates, selectedPairs, xSideCount]);
  const circular = pairs.some(pair => byKey.get(pair.x)?.circular || byKey.get(pair.y)?.circular);
  const effectiveType = circular ? 'scatter' : chartType;
  const series = useMemo(() => !visible ? [] : pairs.map(pair => ({
    ...pair, id: pairKey(pair), xField: byKey.get(pair.x)!, yField: byKey.get(pair.y)!,
    data: data.map(point => {
      const x = pointValue(point, pair.x, start), y = pointValue(point, pair.y, start);
      return { x, y: x === null ? null : y };
    })
  })), [visible, pairs, byKey, data, start]);
  const hasPoints = series.some(item => item.data.some(point => point.x !== null && point.y !== null));
  const primaryReady = selection.primaryX.length > 0 && selection.primaryY.length > 0;
  const multiAxis = AXES.find(axis => selection[axis].length > 1);

  function changeAxis(axis: Axis, keys: string[]) {
    const next = { ...selection, [axis]: keys };
    const issue = validateAxes(next, fields);
    if (issue) { setError(issue); return; }
    const nextPairs = possiblePairs(next).map(pairKey);
    const nextXCount = Number(next.primaryX.length > 0) + Number(next.secondaryX.length > 0);
    // Retain existing valid associations; adding another X scale never silently pairs it.
    setSelectedPairs(selectedPairs === null && nextXCount === 1 ? null : pairs.map(pairKey).filter(key => nextPairs.includes(key)));
    setSelection(next);
    setError(null);
  }

  function togglePair(id: string) {
    const current = selectedPairs ?? (xSideCount === 1 ? candidates.map(pairKey) : []);
    setSelectedPairs(current.includes(id) ? current.filter(key => key !== id) : [...current, id]);
  }

  const axisUsed = (axis: Axis) => series.some(item => item.xAxis === axis || item.yAxis === axis);
  const ready = primaryReady && hasPoints && axisUsed('primaryX') && axisUsed('primaryY');
  if (!visible) return null;
  return <div className="bg-app-card border border-app-border rounded-3xl p-4 md:p-8">
    <SectionHeader icon={BarChart3} title="Custom chart" description="Explore recorded activity telemetry"
      isExpanded={expanded} onToggle={() => setExpanded(!expanded)}
      exportActions={[{ label: 'Chart Area (PNG)', icon: Image, onClick: async () => {
        if (chartRef.current && ready) await exportComponentAsImage(chartRef.current, 'Velo_Custom_' + Date.now() + '.png');
      } }]} />
    {expanded && <div className="space-y-4">
      <p className="text-xs text-app-muted">Select fields for each axis. Only one axis may have multiple compatible fields. Raw telemetry; missing values are not replaced.</p>
      <div className="grid grid-cols-2 gap-3 export-ignore">
        {AXES.map(axis => {
          const keys = selection[axis];
          const multiAllowed = !multiAxis || multiAxis === axis;
          return <div key={axis} className="min-w-0 text-xs font-semibold space-y-1">
            <label htmlFor={'custom-' + axis}>{axisLabels[axis]}</label>
            {multiAllowed ? <details className="bg-app-bg border border-app-border rounded-lg p-2">
              <summary id={'custom-' + axis} className="cursor-pointer focus-visible:outline focus-visible:outline-orange-500" aria-label={axisLabels[axis]}>
                {keys.length ? keys.map(key => byKey.get(key)?.label ?? key).join(', ') : 'Select fields'}
              </summary>
              <div className="max-h-48 overflow-y-auto space-y-2 mt-2 custom-scrollbar">
                {fields.map(field => {
                  const checked = keys.includes(field.key);
                  const next = checked ? keys.filter(key => key !== field.key) : [...keys, field.key];
                  const disabled = !checked && !!validateAxes({ ...selection, [axis]: next }, fields);
                  return <label key={field.key} className={'flex items-center gap-2 ' + (disabled ? 'opacity-50' : '')}>
                    <input type="checkbox" checked={checked} disabled={disabled} onChange={() => changeAxis(axis, next)} />
                    {field.label} ({field.unit})
                  </label>;
                })}
              </div>
            </details> : <select id={'custom-' + axis} value={keys[0] ?? ''}
              onChange={event => changeAxis(axis, event.currentTarget.value ? [event.currentTarget.value] : [])}
              className="block w-full bg-app-bg border border-app-border rounded-lg p-2 focus-visible:outline focus-visible:outline-orange-500">
              <option value="">None</option>
              {fields.map(field => <option key={field.key} value={field.key}>{field.label} ({field.unit})</option>)}
            </select>}
            {keys.length > 0 && <button type="button" aria-label={'Clear ' + axisLabels[axis]} onClick={() => changeAxis(axis, [])} className="text-orange-500">Clear selection</button>}
          </div>;
        })}
      </div>
      {(error || invalid) && <p role="alert" className="text-sm text-orange-500">{error ?? invalid}</p>}
      {primaryReady && candidates.length > 0 && <fieldset className="space-y-2 export-ignore">
        <legend className="text-xs font-bold uppercase tracking-widest">Series associations</legend>
        <div className="flex flex-wrap gap-3">
          {candidates.map(pair => <label key={pairKey(pair)} className="text-xs">
            <input type="checkbox" checked={pairs.some(item => pairKey(item) === pairKey(pair))}
              onChange={() => togglePair(pairKey(pair))} /> {byKey.get(pair.y)?.label} by {byKey.get(pair.x)?.label}
              {' (' + axisLabels[pair.xAxis] + ' / ' + axisLabels[pair.yAxis] + ')'}
          </label>)}
        </div>
      </fieldset>}
      <div className="flex gap-2 export-ignore" aria-label="Chart type">
        {(['line', 'scatter'] as const).map(type => <button key={type} type="button" aria-pressed={effectiveType === type}
          disabled={circular && type === 'line'} onClick={() => setChartType(type)}
          className={'rounded-full px-4 py-2 text-xs border border-app-border disabled:opacity-50 ' + (effectiveType === type ? 'bg-orange-500 text-black' : 'text-app-muted')}>{type === 'line' ? 'Line' : 'Scatter'}</button>)}
      </div>
      {circular && <p className="text-xs text-app-muted">Angular fields use scatter to avoid misleading lines across the circular boundary.</p>}
      {effectiveType === 'line' && <p className="text-xs text-app-muted">Lines connect observations in recording order, not sorted X order.</p>}
      <div ref={chartRef} className="min-w-0">
        {!ready ? <p role="status" className="text-sm text-app-muted">Select primary X and Y fields and series associations using both primary axes, with paired observations.</p> :
          <div className="h-[420px] min-w-0 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart margin={{ top: 24, right: 24, bottom: 24, left: 24 }}>
                <CartesianGrid stroke="var(--app-border)" strokeDasharray="3 3" vertical={false} />
                {(['primaryX', 'secondaryX'] as const).filter(axisUsed).map(axis => {
                  const field = byKey.get(selection[axis][0])!;
                  return <XAxis key={axis} xAxisId={axis} dataKey="x" type="number" domain={['auto', 'auto']}
                    orientation={axis === 'primaryX' ? 'bottom' : 'top'} tickFormatter={value => axisFormat(field, Number(value))}
                    label={{ value: selection[axis].map(key => byKey.get(key)!.label).join(' / ') + ' (' + field.unit + ')', position: axis === 'primaryX' ? 'insideBottom' : 'insideTop', offset: -10 }}
                    height={48} stroke="var(--app-muted)" fontSize={10} tickLine={false} axisLine={false} />;
                })}
                {(['primaryY', 'secondaryY'] as const).filter(axisUsed).map(axis => {
                  const field = byKey.get(selection[axis][0])!;
                  return <YAxis key={axis} yAxisId={axis} dataKey="y" type="number" domain={['auto', 'auto']}
                    orientation={axis === 'primaryY' ? 'left' : 'right'} tickFormatter={value => axisFormat(field, Number(value))}
                    label={{ value: selection[axis].map(key => byKey.get(key)!.label).join(' / ') + ' (' + field.unit + ')', angle: axis === 'primaryY' ? -90 : 90, position: axis === 'primaryY' ? 'insideLeft' : 'insideRight' }}
                    width={86} stroke="var(--app-muted)" fontSize={10} tickLine={false} axisLine={false} />;
                })}
                <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em' }} />
                {series.map((item, index) => {
                  const colour = selection[item.xAxis].length > 1 ? item.xField.colour : item.yField.colour;
                  const name = item.yField.label + ' by ' + item.xField.label + ' (' + (item.xAxis === 'primaryX' ? 'X1' : 'X2') + '/' + (item.yAxis === 'primaryY' ? 'Y1' : 'Y2') + ')';
                  return effectiveType === 'line'
                    ? <Line key={item.id} name={name} xAxisId={item.xAxis} yAxisId={item.yAxis} data={item.data}
                        dataKey="y" stroke={colour} strokeDasharray={index % 3 === 0 ? undefined : index % 3 === 1 ? '6 3' : '2 3'} type="linear" dot={false} connectNulls={false} isAnimationActive={false} />
                    : <Scatter key={item.id} name={name} xAxisId={item.xAxis} yAxisId={item.yAxis}
                        data={item.data.filter(point => point.x !== null && point.y !== null)} fill={colour} isAnimationActive={false} />;
                })}
              </ComposedChart>
            </ResponsiveContainer>
          </div>}
      </div>
    </div>}
  </div>;
}
