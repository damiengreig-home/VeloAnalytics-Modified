import type { ProfileKind, ProfileRecord } from './athleteProfile';
import type { ZoneDefinition } from '../types';

type ZoneRecord = ProfileRecord<'powerZoneDefinitions' | 'hrZoneDefinitions'>;
type ParameterRecord = Exclude<ProfileRecord, ZoneRecord>;
type Labels = Readonly<Partial<Record<ProfileKind, readonly [string, string]>>>;

interface ParameterHistoryRow {
  record: ParameterRecord;
  parameter: string;
  unit: string;
}

interface ZoneHistoryRow {
  record: ZoneRecord;
  type: 'Heart rate (% max HR)' | 'Power (% CP)';
  number: number;
  zone: ZoneDefinition;
}

/** Display-only projection of dated records. Never sort or modify the source
 * collection or create dates for undated compatibility values.
 */
export function configurationHistoryRows(records: readonly ProfileRecord[], labels: Labels) {
  const parameterRows: ParameterHistoryRow[] = [];
  const zoneRows: ZoneHistoryRow[] = [];
  for (const record of records) {
    const label = labels[record.kind];
    if (!label) continue;
    if (record.kind === 'powerZoneDefinitions' || record.kind === 'hrZoneDefinitions') {
      const type = record.kind === 'powerZoneDefinitions' ? 'Power (% CP)' : 'Heart rate (% max HR)';
      record.value.forEach((zone, index) => {
        zoneRows.push({ record, type, number: index + 1, zone });
      });
    } else {
      parameterRows.push({ record, parameter: label[0], unit: label[1] });
    }
  }
  parameterRows.sort((a, b) => a.parameter.localeCompare(b.parameter, 'en') ||
    a.record.from.localeCompare(b.record.from) || a.record.id.localeCompare(b.record.id));
  zoneRows.sort((a, b) => a.type.localeCompare(b.type, 'en') ||
    a.number - b.number || a.record.from.localeCompare(b.record.from) ||
    a.record.id.localeCompare(b.record.id));
  return { parameterRows, zoneRows };
}
