export type PagePath = '/overview' | '/production' | '/safety' | '/energy';
export type RangeKey = 'shift' | 'day' | 'month';

export interface NavItem {
  path: PagePath;
  label: string;
  title: string;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/overview', label: '总览', title: '生产运营总览' },
  { path: '/production', label: '生产运行', title: '生产运行' },
  { path: '/safety', label: '安全环保', title: '安全环保' },
  { path: '/energy', label: '能源管理', title: '能源管理' },
];

export interface WorkshopOption {
  id: string;
  name: string;
}

export interface UnitOption {
  id: string;
  name: string;
  workshopId: string;
}

export const WORKSHOPS: WorkshopOption[] = [
  { id: 'refining', name: '炼油车间' },
  { id: 'chemical', name: '化工车间' },
  { id: 'power', name: '动力车间' },
];

export const UNITS: UnitOption[] = [
  { id: 'cdp', name: '常减压装置', workshopId: 'refining' },
  { id: 'fcc', name: '催化裂化装置', workshopId: 'refining' },
  { id: 'ethylene', name: '乙烯装置', workshopId: 'chemical' },
  { id: 'pe', name: '聚乙烯装置', workshopId: 'chemical' },
  { id: 'pp', name: '聚丙烯装置', workshopId: 'chemical' },
  { id: 'power-station', name: '动力站', workshopId: 'power' },
];

export const WORKSHOP_BY_ID: Record<string, WorkshopOption> = Object.fromEntries(
  WORKSHOPS.map((item) => [item.id, item]),
);

export const UNIT_BY_ID: Record<string, UnitOption> = Object.fromEntries(UNITS.map((item) => [item.id, item]));

export const UNIT_PARENT: Record<string, string> = Object.fromEntries(
  UNITS.map((item) => [item.id, item.workshopId]),
);

export const FOCUS_IDS = [
  'production-plan',
  'production-unit-load',
  'production-yield',
  'safety-alarms',
  'safety-hazards',
  'energy-intensity',
] as const;

export type FocusId = (typeof FOCUS_IDS)[number];

export const VALID_FOCUS = new Set<string>(FOCUS_IDS);

export function isWorkshopId(value: string | null): value is string {
  return value !== null && value in WORKSHOP_BY_ID;
}

export function isUnitId(value: string | null): value is string {
  return value !== null && value in UNIT_BY_ID;
}

export function unitName(unitId: string): string {
  return UNIT_BY_ID[unitId]?.name ?? unitId;
}

export const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: 'shift', label: '班' },
  { key: 'day', label: '日' },
  { key: 'month', label: '月' },
];

export function parseRange(value: string | null): RangeKey | null {
  return value === 'shift' || value === 'day' || value === 'month' ? value : null;
}
