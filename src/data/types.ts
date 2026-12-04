import type { EnergyMediumKey } from '../config/energyFactors';
import type { EmissionKey } from '../config/thresholds';
import type { PagePath, RangeKey } from '../config/navigation';

export type { RangeKey };

export type Status = 'normal' | 'warning' | 'danger' | 'offline' | 'unknown' | 'empty';
export type AlarmLevel = 'critical' | 'major' | 'minor' | 'info';
export type Direction = 'up' | 'down' | 'flat' | 'na';
export type ComparisonUnit = '%' | 'pp';

export interface ComparisonValue {
  value: number | null;
  unit: ComparisonUnit;
  direction: Direction;
}

export interface KpiComparison {
  yoy: ComparisonValue;
  mom: ComparisonValue;
}

export interface DrillTarget {
  path: PagePath;
  focus?: string;
}

export interface Kpi {
  id: string;
  label: string;
  value: number | null;
  displayValue?: string;
  unit: string;
  precision: number;
  status: Status;
  higherIsBetter: boolean;
  target?: number | null;
  comparison: KpiComparison;
  drillTo?: DrillTarget;
}

export interface TrendPoint {
  time: string;
  value: number | null;
}

export interface TrendSeries {
  id: string;
  name: string;
  unit: string;
  points: TrendPoint[];
  target?: number | null;
  limit?: number | null;
  level?: AlarmLevel;
  stack?: string;
  groupId?: string;
}

export interface Alarm {
  id: string;
  level: AlarmLevel;
  title: string;
  area: string;
  unit: string;
  source: string;
  occurredAt: string;
  status: 'active' | 'recovered';
  description: string;
  suggestion: string;
  metric?: { value: number; unit: string; limit?: number | null };
}

export interface AlarmDetail extends Alarm {
  durationMinutes?: number;
  handlingSuggestion?: string;
  history?: Array<{ time: string; text: string }>;
}

export interface AlarmCollection {
  items: Alarm[];
  total: number;
  shown: number;
}

export interface DataMeta {
  schemaVersion: '1.0';
  generatedAt: string;
  businessDate: string;
  range: RangeKey;
  cycleId: number;
  sources: Array<'mock' | 'dcs' | 'lims' | 'erp' | 'ehs' | 'energy'>;
  thresholdVersion: string;
  factorVersion: string;
  isMock: boolean;
  empty?: boolean;
}

export interface QueryContext {
  range: RangeKey;
  workshopId?: string;
  unitId?: string;
  cycleId: number;
  signal?: AbortSignal;
}

export interface OverviewPayload {
  meta: DataMeta;
  kpis: Kpi[];
  trends: TrendSeries[];
  alarms: AlarmCollection;
}

export interface ProductionFilters {
  workshops: Array<{ id: string; name: string }>;
  units: Array<{ id: string; name: string; workshopId: string }>;
  applied: { workshopId?: string; unitId?: string };
}

export interface UnitLoad {
  id: string;
  name: string;
  workshop: string;
  workshopName: string;
  productName: string;
  loadPct: number;
  designCapacity: number;
  actualThroughput: number;
  status: Status;
  trend: TrendPoint[];
}

export interface PlanRow {
  id: string;
  product: string;
  workshopId: string;
  unitId: string;
  unit: string;
  planQty: number;
  actualQty: number;
  completionRate: number | null;
  variance: number;
  capacity: number;
  status: Status;
}

export type BatchStatus = 'delayed' | 'running' | 'completed';

export interface Batch {
  id: string;
  product: string;
  unit: string;
  unitId: string;
  workshopId: string;
  planQty: number;
  completedQty: number;
  progress: number;
  startAt: string;
  eta: string;
  status: BatchStatus;
}

export interface ProductionPayload {
  meta: DataMeta;
  kpis: Kpi[];
  units: UnitLoad[];
  plan: PlanRow[];
  yieldTrend: TrendSeries[];
  batches: Batch[];
  filters: ProductionFilters;
}

export interface HazardWorkshopRow {
  workshop: string;
  total: number;
  due: number;
  rectified: number;
  overdue: number;
  rate: number | null;
}

export interface HazardSummary {
  total: number;
  due: number;
  rectified: number;
  rate: number | null;
  overdue: number;
  byWorkshop: HazardWorkshopRow[];
}

export type PermitStatus = 'pending' | 'working' | 'acceptance' | 'expired';

export interface Permit {
  id: string;
  type: string;
  area: string;
  owner: string;
  validFrom: string;
  validTo: string;
  status: PermitStatus;
  expiresInMinutes: number;
}

export interface MajorHazard {
  id: string;
  name: string;
  level: string;
  status: Status;
  onlinePoints: number;
  totalPoints: number;
  lastHeartbeat: string;
}

export interface Emission {
  pollutant: EmissionKey;
  label: string;
  value: number;
  unit: string;
  limit: number;
  warningLimit: number;
  status: Status;
  exceedCount: number;
  trend: TrendPoint[];
}

export interface SafetyExceedSummary {
  wastewater: number;
  wasteGas: number;
  byPollutant: Record<EmissionKey, number>;
}

export interface SafetyPayload {
  meta: DataMeta;
  kpis: Kpi[];
  alarms: AlarmCollection;
  alarmTrend: TrendSeries[];
  hazards: HazardSummary;
  permits: Permit[];
  majorHazards: MajorHazard[];
  emissions: Emission[];
  exceedSummary: SafetyExceedSummary;
}

export interface EnergyMedium {
  medium: EnergyMediumKey;
  label: string;
  consumption: number;
  unit: string;
  unitConsumption: number | null;
  unitConsumptionUnit: string;
  target: number;
  yoy: number | null;
  mom: number | null;
  status: Status;
  factorKgce: number;
  totalKgce: number;
}

export interface EnergyShare {
  medium: EnergyMediumKey;
  label: string;
  valueKgce: number;
  share: number;
}

export interface EnergyWorkshop {
  workshop: string;
  totalKgce: number;
  unitConsumption: number | null;
  status?: Status;
}

export interface EnergyPayload {
  meta: DataMeta;
  kpis: Kpi[];
  media: EnergyMedium[];
  trend: TrendSeries[];
  structure: EnergyShare[];
  workshops: EnergyWorkshop[];
  totalKgce: number;
  intensityTarget: number;
}

export interface AlarmDetailPayload {
  meta: DataMeta;
  alarm: AlarmDetail;
}

export interface DashboardAdapter {
  getOverview(ctx: QueryContext): Promise<OverviewPayload>;
  getProduction(ctx: QueryContext): Promise<ProductionPayload>;
  getSafety(ctx: QueryContext): Promise<SafetyPayload>;
  getEnergy(ctx: QueryContext): Promise<EnergyPayload>;
  getAlarmDetail(id: string, ctx?: { signal?: AbortSignal }): Promise<AlarmDetailPayload>;
}
