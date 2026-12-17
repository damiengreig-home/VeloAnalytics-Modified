import React, { useMemo, useRef, useState } from 'react';
import { BarChart3, Image } from 'lucide-react';
import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts';
import { METRIC_COLORS } from '../../constants/metricColors';
import type { CyclingDataPoint, SportCategory } from '../../types';
import { type Field, assignFieldColours, customSelectionError, pointValue } from '../../lib/customChart';
import { exportComponentAsImage } from '../../lib/chartExport';
import { SectionHeader } from '../ui/SectionHeader';

type Props = { visible: boolean; data: CyclingDataPoint[]; sportCategory?: SportCategory; metricsConfig: Record<string, { label: string; unit: string; color: string }> };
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
  const numericMetrics = { ...metrics, ...core };
  const entries: Field[] = [
    { key: 'elapsedTime', label: 'Elapsed Time', unit: 'S', quantity: 'elapsedTime', colour: '#64748b' },
    { key: 'timestamp', label: 'Time (Browser Local)', unit: 'TIME', quantity: 'timestamp', colour: '#64748b' },
    { key: 'distance', label: 'Distance', unit: 'M', quantity: 'distance', colour: METRIC_COLORS.distance.hex },
    ...Object.entries(numericMetrics).map(([key, value]) => ({ key, label: value.label.replace(/\b[a-z]/g, letter => letter.toUpperCase()), unit: value.unit, quantity: key, colour: value.color })),
    { key: 'leftRightBalance', label: 'Left Balance', unit: '%', quantity: 'balance', colour: METRIC_COLORS.leftRightBalance.hex },
    { key: 'leftPco', label: 'Left PCO', unit: 'MM', quantity: 'pco', colour: METRIC_COLORS.pcoLeft.hex },
    { key: 'rightPco', label: 'Right PCO', unit: 'MM', quantity: 'pco', colour: METRIC_COLORS.pcoRight.hex }
  ];
  for (const side of ['left', 'right'] as const) {
    const label = side === 'left' ? 'Left' : 'Right';
    const colour = METRIC_COLORS[side === 'left' ? 'leftPedal' : 'rightPedal'].hex;
    for (const [suffix, title, quantity, unit, circular] of [
      ['TorqueEffectiveness', 'Torque Effectiveness', 'torqueEffectiveness', '%', false],
      ['PedalSmoothness', 'Pedal Smoothness', 'pedalSmoothness', '%', false],
      ['PowerPhaseStart', 'Power Phase Start', 'phaseStart', '°', true],
      ['PowerPhaseEnd', 'Power Phase End', 'phaseEnd', '°', true],
      ['PowerPhasePeakStart', 'Peak Phase Start', 'peakStart', '°', true],
      ['PowerPhasePeakEnd', 'Peak Phase End', 'peakEnd', '°', true]
    ] as const) entries.push({ key: side + suffix, label: label + ' ' + title, quantity, unit, circular, colour });
  }
  return assignFieldColours(entries, Object.values(METRIC_COLORS).map(entry => entry.hex));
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
  const [primaryX, setPrimaryX] = useState(() => fields.find(f => f.key === 'elapsedTime')?.key ?? '');
  const [primaryY, setPrimaryY] = useState<string[]>(() => {
    const y = fields.find(f => f.key === 'power') ?? fields.find(f => f.key !== 'timestamp' && f.key !== 'elapsedTime');
    return y ? [y.key] : [];
  });
  const [chartType, setChartType] = useState<'line' | 'scatter'>('line');
  const chartRef = useRef<HTMLDivElement>(null);
  const invalid = customSelectionError(primaryX, primaryY, fields);
  const xField = byKey.get(primaryX);
  const yFields = primaryY.flatMap(key => byKey.has(key) ? [byKey.get(key)!] : []);
  const circular = !!xField?.circular || yFields.some(field => field.circular);
  const effectiveType = circular ? 'scatter' : chartType;
  const series = useMemo(() => !visible || invalid || !primaryX ? [] : primaryY.flatMap(key => {
    const field = byKey.get(key);
    if (!field) return [];
    return [{ field, data: data.map(point => {
      const x = pointValue(point, primaryX, start);
      return { x, y: x === null ? null : pointValue(point, key, start) };
    }) }];
  }), [visible, invalid, primaryX, primaryY, byKey, data, start]);
  const ready = !!xField && !invalid && series.some(item => item.data.some(point => point.x !== null && point.y !== null));
  const units = new Set(yFields.map(field => field.unit));
  const yLabel = units.size > 1 ? 'Value (Mixed Units)' : 'Value (' + (yFields[0]?.unit ?? '') + ')';

  if (!visible) return null;
  return <div className="bg-app-card border border-app-border rounded-3xl p-4 md:p-8">
    <SectionHeader hideToggle icon={BarChart3} title="Custom Chart" description="Explore recorded activity telemetry"
      isExpanded={true} onToggle={() => {}}
      exportActions={[{ label: 'Chart Area (PNG)', icon: Image, onClick: async () => {
        if (chartRef.current && ready) await exportComponentAsImage(chartRef.current, 'Velo_Custom_' + Date.now() + '.png');
      } }]} />
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 export-ignore">
        <div className="min-w-0 text-xs font-semibold space-y-1">
          <label htmlFor="custom-primary-x">Primary X</label>
          <select id="custom-primary-x" value={primaryX} onChange={event => setPrimaryX(event.currentTarget.value)}
            className="block w-full bg-app-bg border border-app-border rounded-lg p-2 focus-visible:outline focus-visible:outline-orange-500">
            <option value="">Select Field</option>
            {fields.map(field => <option key={field.key} value={field.key}>{field.label} ({field.unit})</option>)}
          </select>
        </div>
        <div className="min-w-0 text-xs font-semibold space-y-1">
          <span id="custom-primary-y-label">Primary Y</span>
          <details className="bg-app-bg border border-app-border rounded-lg p-2">
            <summary aria-labelledby="custom-primary-y-label" className="cursor-pointer focus-visible:outline focus-visible:outline-orange-500">
              {yFields.length ? yFields.map(field => field.label).join(', ') : 'Select Metrics'}
            </summary>
            <div className="max-h-48 overflow-y-auto space-y-2 mt-2 custom-scrollbar">
              {fields.filter(field => field.key !== 'timestamp').map(field => <label key={field.key} className="flex items-center gap-2">
                <input type="checkbox" checked={primaryY.includes(field.key)} onChange={event => {
                  const checked = event.currentTarget.checked;
                  setPrimaryY(previous => checked ? [...new Set([...previous, field.key])] : previous.filter(key => key !== field.key));
                }} />
                <span className="w-2 h-2 rounded-full shrink-0" style={{backgroundColor:field.colour}} />
                {field.label} ({field.unit})
              </label>)}
            </div>
          </details>
          {primaryY.length > 0 && <button type="button" onClick={() => setPrimaryY([])} className="text-orange-500">Clear Selection</button>}
        </div>
      </div>
      {invalid && <p role="alert" className="text-sm text-orange-500">{invalid}</p>}
      <div className="flex gap-2 export-ignore" aria-label="Chart type">
        {(['line', 'scatter'] as const).map(type => <button key={type} type="button" aria-pressed={effectiveType === type}
          disabled={circular && type === 'line'} onClick={() => setChartType(type)}
          className={'rounded-full px-4 py-2 text-xs border border-app-border disabled:opacity-50 ' + (effectiveType === type ? 'bg-orange-500 text-black' : 'text-app-muted')}>{type === 'line' ? 'Line' : 'Scatter'}</button>)}
      </div>
      <div ref={chartRef} className="min-w-0">
        {units.size > 1 && <p className="text-xs text-app-muted">Mixed units share one raw numeric scale; values are not normalised. Read each metric's unit in the legend.</p>}
        {circular && <p className="text-xs text-app-muted">Angular fields use scatter to avoid misleading lines across the circular boundary.</p>}
        {effectiveType === 'line' && <p className="text-xs text-app-muted">Lines connect observations in recording order. Missing values are not filled.</p>}
        {!ready || !xField ? <p role="status" className="text-sm text-app-muted">Select one Primary X field and at least one Primary Y metric with paired observations.</p> :
          <div className="h-[420px] min-w-0 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart margin={{ top: 24, right: 24, bottom: 24, left: 24 }}>
                <CartesianGrid stroke="var(--app-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis xAxisId="x" dataKey="x" type="number" domain={['auto', 'auto']}
                    tickFormatter={value => axisFormat(xField, Number(value))}
                    label={{ value: xField.label + ' (' + xField.unit + ')', position: 'insideBottom', offset: -10 }}
                    height={48} stroke="var(--app-muted)" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis yAxisId="y" dataKey="y" type="number" domain={['auto', 'auto']}
                    tickFormatter={value => Number(Number(value).toFixed(2)).toString()}
                    label={{ value: yLabel, angle: -90, position: 'insideLeft' }}
                    width={86} stroke="var(--app-muted)" fontSize={10} tickLine={false} axisLine={false} />
                <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', letterSpacing: '0.1em' }} />
                <Tooltip contentStyle={{ backgroundColor:'var(--app-tooltip-bg)', backdropFilter:'blur(8px)', WebkitBackdropFilter:'blur(8px)', border:'1px solid var(--app-border)', borderRadius:'12px', fontSize:'12px', boxShadow:'0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                {series.map(item => {
                  const name = item.field.label + ' (' + item.field.unit + ')';
                  return effectiveType === 'line'
                    ? <Line key={item.field.key} name={name} xAxisId="x" yAxisId="y" data={item.data}
                        dataKey="y" stroke={item.field.colour} type="linear" dot={false} connectNulls={false} isAnimationActive={false} />
                    : <Scatter key={item.field.key} name={name} xAxisId="x" yAxisId="y"
                        data={item.data.filter(point => point.x !== null && point.y !== null)} fill={item.field.colour} isAnimationActive={false} />;
                })}
              </ComposedChart>
            </ResponsiveContainer>
          </div>}
      </div>
    </div>
  </div>;
}
