import React from 'react';
import { ComposedChart, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip, Line, ReferenceLine, ReferenceArea } from 'recharts';
import type { CyclingDataPoint, ZoneDefinition } from '../../types';
import { getZonesFromDefinitions } from '../../services/metrics';
import { formatPace } from '../../services/sportUtils';

interface Config { label: string; color: string; unit: string }
interface Props {
  metrics: string[]; config: Record<string, Config>; data: CyclingDataPoint[];
  activePoint: number | null;
  averages?: Record<string, number | null>;
  onMouseMove: (e: any) => void; onMouseLeave: () => void; onClick: (e: any) => void;
  cp: number; estimatedCp: number | null; maxHR: number;
  powerZoneDefinitions: ZoneDefinition[]; hrZoneDefinitions: ZoneDefinition[];
}

const RefLine = ReferenceLine as any;
const RefArea = ReferenceArea as any;
const formatValue = (metric: string, value: number) => metric === 'pace' ? formatPace(value * 60) : ['speed', 'slope'].includes(metric) ? value.toFixed(1) : Math.round(value).toString();

export function MetricOverlay(p: Props) {
  const axes = [...new Set(p.metrics.map(key => p.config[key].unit))];
  const axis = (key: string) => p.config[key].unit;
  const point = p.activePoint !== null ? p.data[p.activePoint] : undefined;
  const zoneBands = (metric: string, definitions: ZoneDefinition[], threshold: number) =>
    p.metrics.includes(metric) && threshold > 0 ? getZonesFromDefinitions(definitions, threshold).map(z =>
      <RefArea key={metric + z.name} yAxisId={axis(metric)} y1={z.min} y2={z.max >= 9999 ? (metric === 'power' ? 10000 : 1000) : z.max} fill={z.color} fillOpacity={0.035} stroke="none" />) : null;
  return (
    <div className="p-3 min-w-0">
      <div className="flex flex-wrap gap-3 px-2 pb-2 text-xs" aria-label="Selected metric values">
        {p.metrics.map(key => {
          const value = point?.[key as keyof CyclingDataPoint];
          return <span key={key} style={{ color: p.config[key].color }}>{p.config[key].label} ({p.config[key].unit}){typeof value === 'number' && Number.isFinite(value) ? ': ' + formatValue(key, value) : ''}</span>;
        })}
      </div>
      {p.averages && p.metrics.some(key => typeof p.averages?.[key] === 'number') && <div aria-label="Activity average reference lines" className="flex flex-wrap gap-3 px-2 pb-2 text-xs">
        {p.metrics.map(key => {
          const value = p.averages?.[key];
          return typeof value === 'number' && Number.isFinite(value) ? <span key={key} style={{ color: p.config[key].color }} className="flex items-center gap-1"><span aria-hidden="true" className="w-4 border-t-2 border-dashed" />Avg {p.config[key].label}: {formatValue(key, value)} {p.config[key].unit}</span> : null;
        })}
        <span className="text-app-muted">Activity summary averages; altitude, slope and W' Balance use finite raw-sample means.</span>
      </div>}
      <div className="h-[420px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={p.data} syncId="activity-sync" margin={{ top: 24, right: 12, left: 12, bottom: 10 }} onMouseMove={p.onMouseMove} onMouseLeave={p.onMouseLeave} onClick={p.onClick}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} opacity={0.4} />
            <XAxis dataKey="timestamp" stroke="var(--app-muted)" fontSize={10} tickFormatter={value => {
              const date = new Date(value); return Number.isFinite(date.getTime()) ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
            }} />
            {axes.map((unit, index) => {
              const key = p.metrics.find(metric => axis(metric) === unit)!;
              return <YAxis key={unit} yAxisId={unit} orientation={index % 2 === 0 ? 'left' : 'right'} width={60} stroke={p.config[key].color} fontSize={10} tickLine={false} reversed={key === 'pace'} domain={['auto', 'auto']} tickFormatter={value => formatValue(key, Number(value)) + (key === 'pace' ? '' : ' ' + unit)} />;
            })}
            {zoneBands('power', p.powerZoneDefinitions, p.cp)}
            {zoneBands('heartRate', p.hrZoneDefinitions, p.maxHR)}
            {p.metrics.includes('power') && p.cp > 0 && <RefLine yAxisId={axis('power')} y={p.cp} stroke="var(--app-muted)" strokeDasharray="4 4" ifOverflow="extendDomain" label={{ value: 'Reference CP: ' + Math.round(p.cp) + ' W', position: 'insideTopLeft', fill: 'var(--app-text)', fontSize: 10 }} />}
            {p.metrics.includes('power') && typeof p.estimatedCp === 'number' && p.estimatedCp > 0 && <RefLine yAxisId={axis('power')} y={p.estimatedCp} stroke="var(--app-muted)" strokeDasharray="2 4" ifOverflow="extendDomain" label={{ value: 'Activity Estimate: ' + Math.round(p.estimatedCp) + ' W', position: 'insideTopRight', fill: 'var(--app-text)', fontSize: 10 }} />}
            {p.metrics.map(key => {
              const value = p.averages?.[key];
              return typeof value === 'number' && Number.isFinite(value) ? <RefLine key={'average-' + key} yAxisId={axis(key)} y={value} stroke={p.config[key].color} strokeDasharray="6 3" ifOverflow="extendDomain" /> : null;
            })}
            {point && axes.length > 0 && <RefLine yAxisId={axes[0]} x={point.timestamp} stroke="var(--app-muted)" />}
            <Tooltip isAnimationActive={false} content={({active, payload}) => active && payload?.length ? <div className="bg-app-card border border-app-border rounded-xl p-3 text-xs space-y-1">{payload.map(entry => {
              const key = String(entry.dataKey);
              return typeof entry.value === 'number' && p.config[key] ? <div key={key} style={{color:p.config[key].color}}>{p.config[key].label}: {formatValue(key, entry.value)} {p.config[key].unit}</div> : null;
            })}</div> : null} />
            {p.metrics.map(key => <Line key={key} yAxisId={axis(key)} dataKey={key} name={p.config[key].label} type="linear" stroke={p.config[key].color} strokeWidth={1.4} dot={false} connectNulls={false} isAnimationActive={false} />)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
