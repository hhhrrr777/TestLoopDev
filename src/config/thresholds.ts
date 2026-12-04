export const THRESHOLD_VERSION = 'v2026.06-示例';

export interface ThresholdBand {
  /** 正常区间下界（含） */
  normal: number;
  /** 预警区间下界（含），低于该值为报警 */
  warning: number;
}

export interface EmissionLimit {
  label: string;
  unit: string;
  limit: number;
  warning: number;
  precision: number;
}

/** 所有阈值集中在此；组件不得硬编码第二套阈值。 */
export const thresholds = {
  unitLoad: { normal: 85, warning: 75 } satisfies ThresholdBand,
  planCompletion: { normal: 100, warning: 90 } satisfies ThresholdBand,
  hazardRectification: { normal: 95, warning: 90 } satisfies ThresholdBand,
  capacityUtilization: { normal: 90, warning: 80 } satisfies ThresholdBand,
  permit: {
    warningMinutes: 120,
    staleHeartbeatMinutes: 5,
  },
  energyIntensity: {
    normal: 1,
    dangerRatio: 1.05,
  },
  yield: {
    target: 65,
    warningOffset: 3,
  },
  alarmCount: {
    warning: 3,
  },
  emissions: {
    COD: { label: 'COD', unit: 'mg/L', limit: 50, warning: 45, precision: 2 } satisfies EmissionLimit,
    ammonia: { label: '氨氮', unit: 'mg/L', limit: 5, warning: 4.5, precision: 2 } satisfies EmissionLimit,
    SO2: { label: 'SO₂', unit: 'mg/m³', limit: 35, warning: 31.5, precision: 2 } satisfies EmissionLimit,
    NOx: { label: 'NOx', unit: 'mg/m³', limit: 50, warning: 45, precision: 2 } satisfies EmissionLimit,
  },
  targetLines: {
    planCompletion: 100,
    unitLoad: 85,
    hazardRectification: 90,
    yield: 65,
  },
} as const;

export type EmissionKey = keyof typeof thresholds.emissions;
