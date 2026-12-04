export type EnergyMediumKey = 'water' | 'electricity' | 'steam' | 'gas';

export const FACTOR_VERSION = 'factor-v2026.06-示例';

/** 示例折标煤系数，非企业结算依据。 */
export const energyFactors: Record<EnergyMediumKey, number> = {
  water: 0.2571, // kgce/t
  electricity: 0.1229, // kgce/kWh
  steam: 94.3, // kgce/t
  gas: 1.33, // kgce/Nm³
};

export interface MediumMeta {
  key: EnergyMediumKey;
  label: string;
  consumptionUnit: string;
  unitConsumptionUnit: string;
  precision: number;
  unitConsumptionPrecision: number;
  target: number;
  /** 图表系列 id 后缀，与介质的量纲一致 */
  trendName: string;
}

export const mediumMeta: Record<EnergyMediumKey, MediumMeta> = {
  water: {
    key: 'water',
    label: '新鲜水',
    consumptionUnit: 't',
    unitConsumptionUnit: 't/t',
    precision: 1,
    unitConsumptionPrecision: 3,
    target: 3.3,
    trendName: '水单耗',
  },
  electricity: {
    key: 'electricity',
    label: '电',
    consumptionUnit: 'kWh',
    unitConsumptionUnit: 'kWh/t',
    precision: 0,
    unitConsumptionPrecision: 1,
    target: 54,
    trendName: '电单耗',
  },
  steam: {
    key: 'steam',
    label: '蒸汽',
    consumptionUnit: 't',
    unitConsumptionUnit: 't/t',
    precision: 1,
    unitConsumptionPrecision: 3,
    target: 1.1,
    trendName: '汽单耗',
  },
  gas: {
    key: 'gas',
    label: '天然气',
    consumptionUnit: 'Nm³',
    unitConsumptionUnit: 'Nm³/t',
    precision: 0,
    unitConsumptionPrecision: 1,
    target: 18,
    trendName: '气单耗',
  },
};

export const overallEnergyTarget = 135; // kgce/t
export const overallEnergyUnit = 'kgce/t';
