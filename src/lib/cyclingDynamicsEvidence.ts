import type { CyclingDataPoint, DynamicsEvidence, RiderPosition, RiderPositionInterval } from '../types';

const MAX_PCO_AGE_MS = 2500;
// A longer interval cannot establish continuous coverage from adjacent records.
const MAX_POSITION_GAP_MS = 2500;

export function parsePco(value: unknown): number | undefined {
  const mm = typeof value === 'string' && /^[+-]?[0-9]+(?:[.]0+)?$/.test(value.trim()) ? Number(value) : value;
  // Native FIT PCO is sint8 in millimetres. 127 is its invalid sentinel.
  return typeof mm === 'number' && Number.isInteger(mm) && mm >= -128 && mm <= 126 ? mm : undefined;
}

function positionValue(value: unknown): RiderPosition | undefined {
  switch (value) {
    case 0: case 'seated': return 'seated';
    case 1: case 'standing': return 'standing';
    case 2: case 3: case 'transition_to_seated': case 'transition_to_standing': return 'transition';
    default: return undefined;
  }
}

function nativeTime(value: unknown): number | undefined {
  const time = value instanceof Date ? value.getTime()
    : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value)
    : typeof value === 'number' && Number.isInteger(value) && value >= 0x10000000 && value < 0xFFFFFFFF
      ? (value + 631065600) * 1000 : NaN;
  return Number.isFinite(time) ? time : undefined;
}

type FitEvent = { timestamp?: unknown; event?: unknown; event_type?: unknown; data?: unknown };
type FitRecord = { timestamp?: unknown; left_pco?: unknown; right_pco?: unknown; rider_position?: unknown; position?: unknown };
type TimedEvent = { time: number; timer?: 'start' | 'stop' | 'unknown'; position?: RiderPosition; positionEvent?: true };
type PcoReading = { value: number; time: number };

function readEvent(event: FitEvent): TimedEvent[] {
  const time = nativeTime(event.timestamp);
  if (time === undefined) return [];
  if (event.event === 'timer' || event.event === 0) {
    switch (event.event_type) {
      case 'start': case 0:
        return [{ time, timer: 'start' }];
      case 'stop': case 'stop_all': case 'stop_disable': case 'stop_disable_all':
      case 1: case 4: case 8: case 9:
        return [{ time, timer: 'stop' }];
      default:
        return [{ time, timer: 'unknown' }];
    }
  }
  if (event.event === 'rider_position_change' || event.event === 44) {
    return [{ time, positionEvent: true, position: positionValue(event.data) }];
  }
  return [];
}

export function fitCyclingDynamics(rawEvents: unknown, descriptions?: unknown) {
  const developerNames = new Set<string>();
  if (Array.isArray(descriptions)) {
    for (const description of descriptions) {
      if (typeof description?.field_name === "string") developerNames.add(description.field_name);
    }
  }
  // fit-file-parser can merge developer fields into the native field namespace.
  const eventsUsable = !["timestamp", "event", "event_type", "data"].some(name => developerNames.has(name));
  const events = (eventsUsable && Array.isArray(rawEvents) ? rawEvents : [])
    .filter((event): event is FitEvent => event !== null && typeof event === 'object')
    .flatMap(readEvent)
    .sort((a, b) => a.time - b.time);
  const hasTimerEvents = events.some(event => event.timer !== undefined);
  let index = 0;
  let lastTime: number | undefined;
  let lastIntervals: RiderPositionInterval[] | undefined;
  let clockBroken = false;
  let running: boolean | undefined;
  let position: RiderPosition | undefined;
  let positionTime: number | undefined;
  let left: PcoReading | undefined;
  let right: PcoReading | undefined;

  return function observe(record: FitRecord, pedalling: boolean): Partial<CyclingDataPoint> {
    const time = developerNames.has("timestamp") ? undefined : nativeTime(record.timestamp);
    if (time === undefined || (lastTime !== undefined && time <= lastTime)) {
      clockBroken = true;
      left = right = undefined;
      position = positionTime = undefined;
      return {};
    }

    const contiguous = !clockBroken && lastTime !== undefined && time - lastTime <= MAX_POSITION_GAP_MS;
    if (!contiguous) {
      left = right = undefined;
      position = positionTime = undefined;
    }
    if (lastTime === undefined) {
      while (index < events.length && events[index].time < time) {
        const timer = events[index++].timer;
        if (timer !== undefined) running = timer === 'unknown' ? undefined : timer === 'start';
      }
    }

    let segmentStart = lastTime ?? time;
    const append = (end: number) => {
      if (end > segmentStart && running !== false) {
        lastIntervals?.push({
          start: segmentStart,
          end,
          position: contiguous && running === true ? position ?? "unknown" : "unqualified",
        });
      }
      segmentStart = end;
    };

    let positionEventAtTime = false;
    while (index < events.length && events[index].time <= time) {
      const eventTime = events[index].time;
      append(eventTime);
      const timers = new Set<TimedEvent['timer']>();
      const positions = new Set<RiderPosition | undefined>();
      while (index < events.length && events[index].time === eventTime) {
        const event = events[index++];
        if (event.timer !== undefined) timers.add(event.timer);
        if (event.positionEvent) positions.add(event.position);
      }
      if (timers.size > 0) {
        const timer = timers.size === 1 ? timers.values().next().value : undefined;
        const next = timer === 'start' ? true : timer === 'stop' ? false : undefined;
        if (next !== running || next !== true) {
          position = positionTime = undefined;
          left = right = undefined;
        }
        running = next;
      }
      if (positions.size > 0 && eventTime === time) positionEventAtTime = true;
      if (positions.size > 0 && running !== false && (contiguous || eventTime === time)) {
        position = positions.size === 1 ? positions.values().next().value : undefined;
        positionTime = position === undefined ? undefined : eventTime;
      }
    }
    append(time);

    const direct = developerNames.has("rider_position") || developerNames.has("position")
      ? undefined : record.rider_position ?? record.position;
    if (direct !== undefined && running !== false) {
      const measured = positionValue(direct);
      position = positionEventAtTime && position !== measured ? undefined : measured;
      positionTime = position === undefined ? undefined : time;
    }
    const riderPositionIntervals: RiderPositionInterval[] = [];
    lastIntervals = riderPositionIntervals;
    lastTime = time;
    clockBroken = false;

    const leftPco = developerNames.has("left_pco") ? undefined : parsePco(record.left_pco);
    const rightPco = developerNames.has("right_pco") ? undefined : parsePco(record.right_pco);
    const canCarry = pedalling && (running === true || (!hasTimerEvents && eventsUsable));
    if (!canCarry) left = right = undefined;
    const leftCarry = record.left_pco === undefined && left && time - left.time <= MAX_PCO_AGE_MS ? left.value : undefined;
    const rightCarry = record.right_pco === undefined && right && time - right.time <= MAX_PCO_AGE_MS ? right.value : undefined;
    if (canCarry) {
      if (record.left_pco !== undefined) left = leftPco === undefined ? undefined : { value: leftPco, time };
      if (record.right_pco !== undefined) right = rightPco === undefined ? undefined : { value: rightPco, time };
    }

    const observedPosition = running !== false ? position : undefined;
    return {
      leftPco: leftPco ?? leftCarry,
      rightPco: rightPco ?? rightCarry,
      leftPcoEvidence: pcoEvidence(leftPco, leftCarry),
      rightPcoEvidence: pcoEvidence(rightPco, rightCarry),
      riderPosition: observedPosition,
      riderPositionEvidence: observedPosition === undefined ? undefined : positionTime === time ? 'measured' : 'carried-forward',
      riderPositionIntervals,
    };
  };
}

function pcoEvidence(measured: number | undefined, carried: number | undefined): DynamicsEvidence | undefined {
  return measured !== undefined ? 'measured' : carried !== undefined ? 'carried-forward' : undefined;
}

export function qualifiedDynamicsPoint(point: CyclingDataPoint): CyclingDataPoint {
  if ((point.leftPco === undefined || point.leftPcoEvidence)
    && (point.rightPco === undefined || point.rightPcoEvidence)
    && (point.riderPosition === undefined || point.riderPositionEvidence)) return point;
  return {
    ...point,
    leftPco: point.leftPcoEvidence ? point.leftPco : undefined,
    rightPco: point.rightPcoEvidence ? point.rightPco : undefined,
    riderPosition: point.riderPositionEvidence ? point.riderPosition : undefined,
  };
}

export function positionCoverage(points: CyclingDataPoint[], end = Infinity, includePower = true, start = -Infinity) {
  const seconds = { seated: 0, standing: 0, transition: 0, unknown: 0, unqualified: 0 };
  const powerTime = { seated: 0, standing: 0 };
  const powerSum = { seated: 0, standing: 0 };
  for (const point of points) {
    for (const interval of point.riderPositionIntervals ?? []) {
      const duration = (Math.min(interval.end, end) - Math.max(interval.start, start)) / 1000;
      if (duration <= 0) continue;
      const position = interval.position;
      seconds[position] += duration;
      if (includePower && (position === 'seated' || position === 'standing') && typeof point.power === 'number'
        && Number.isFinite(point.power) && point.power >= 0) {
        powerTime[position] += duration;
        powerSum[position] += point.power * duration;
      }
    }
  }
  const available = seconds.seated > 0 || seconds.standing > 0 || seconds.transition > 0;
  return {
    seatedSeconds: available ? seconds.seated : undefined,
    standingSeconds: available ? seconds.standing : undefined,
    transitionSeconds: available ? seconds.transition : undefined,
    unknownPositionSeconds: seconds.unknown > 0 ? seconds.unknown : undefined,
    unqualifiedPositionSeconds: seconds.unqualified > 0 ? seconds.unqualified : undefined,
    seatedAvgPower: powerTime.seated > 0 ? Math.round(powerSum.seated / powerTime.seated) : undefined,
    standingAvgPower: powerTime.standing > 0 ? Math.round(powerSum.standing / powerTime.standing) : undefined,
  };
}



export function meanMeasuredPco(points: CyclingDataPoint[], side: 'left' | 'right'): number | undefined {
  let sum = 0;
  let count = 0;
  for (const point of points) {
    const evidence = side === 'left' ? point.leftPcoEvidence : point.rightPcoEvidence;
    const value = side === 'left' ? point.leftPco : point.rightPco;
    if (evidence === 'measured' && typeof value === 'number' && Number.isFinite(value)) {
      sum += value;
      count++;
    }
  }
  return count > 0 ? sum / count : undefined;
}

export function peakDynamicsWindow(points: CyclingDataPoint[], seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const duration = seconds * 1000;
  const times = points.map(p => new Date(p.timestamp).getTime());
  const powers = times.slice(0, -1).map((time, index) => {
    const dt = times[index + 1] - time;
    const point = points[index];
    if (!Number.isFinite(dt) || dt <= 0 || dt > MAX_POSITION_GAP_MS ||
        typeof point.power !== "number" || !Number.isFinite(point.power) || point.power < 0) return undefined;
    if (point.riderPositionIntervals && point.riderPositionIntervals.reduce((total, interval) =>
      total + interval.end - interval.start, 0) !== dt) return undefined;
    return point.power;
  });

  // A maximum for constant readings between records touches a boundary at one of its edges.
  function scan(clock: number[], power: (number | undefined)[]) {
    let peak: { start: number; end: number; avgPower: number } | null = null;
    let end = 0;
    let weightedPower = 0;
    for (let start = 0; start < power.length; start++) {
      if (start >= end) { end = start; weightedPower = 0; }
      const endTime = clock[start] + duration;
      while (end < power.length && clock[end] < endTime) {
        const value = power[end];
        if (value === undefined) break;
        weightedPower += value * (clock[end + 1] - clock[end]);
        end++;
      }
      if (end > start && clock[end] >= endTime) {
        const avgPower = (weightedPower - power[end - 1]! * (clock[end] - endTime)) / duration;
        if (!peak || avgPower > peak.avgPower) peak = { start, end: end - 1, avgPower };
      }
      if (end > start) weightedPower -= power[start]! * (clock[start + 1] - clock[start]);
    }
    return peak;
  }

  const forward = scan(times, powers);
  const backward = scan(times.slice().reverse().map(time => -time), powers.slice().reverse());
  if (backward && (!forward || backward.avgPower > forward.avgPower)) {
    const start = powers.length - 1 - backward.end;
    const end = powers.length - 1 - backward.start;
    const endTime = times[end + 1];
    return { start, end, startTime: endTime - duration, endTime, avgPower: Math.round(backward.avgPower) };
  }
  if (!forward) return null;
  const startTime = times[forward.start];
  return { ...forward, startTime, endTime: startTime + duration, avgPower: Math.round(forward.avgPower) };
}

export function dynamicsTrendBounds(points: CyclingDataPoint[]) {
  const times = points.map(point => new Date(point.timestamp).getTime());
  let first = 0;
  let last = 0;
  const halfWidth = 15_000;
  return times.map(time => {
    while (first < times.length && times[first] < time - halfWidth) first++;
    while (last < times.length && times[last] <= time + halfWidth) last++;
    return { first, last };
  });
}
