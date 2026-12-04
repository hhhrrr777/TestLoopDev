import type { AlarmLevel, BatchStatus } from '../types';

export interface ProductBase {
  id: string;
  product: string;
  workshopId: string;
  unitId: string;
  unitName: string;
  dailyActual: number;
  dailyPlan: number;
  dailyCapacity: number;
  isFinal: boolean;
}

/** 全厂最终产品（中间产品不重复计入全厂产量）。 */
export const PRODUCTS: ProductBase[] = [
  {
    id: 'gasoline',
    product: '汽油',
    workshopId: 'refining',
    unitId: 'cdp',
    unitName: '常减压装置',
    dailyActual: 5300,
    dailyPlan: 5000,
    dailyCapacity: 5600,
    isFinal: true,
  },
  {
    id: 'diesel',
    product: '柴油',
    workshopId: 'refining',
    unitId: 'fcc',
    unitName: '催化裂化装置',
    dailyActual: 3800,
    dailyPlan: 4000,
    dailyCapacity: 4200,
    isFinal: true,
  },
  {
    id: 'polyethylene',
    product: '聚乙烯',
    workshopId: 'chemical',
    unitId: 'pe',
    unitName: '聚乙烯装置',
    dailyActual: 980,
    dailyPlan: 1100,
    dailyCapacity: 1150,
    isFinal: true,
  },
  {
    id: 'polypropylene',
    product: '聚丙烯',
    workshopId: 'chemical',
    unitId: 'pp',
    unitName: '聚丙烯装置',
    dailyActual: 1100,
    dailyPlan: 1050,
    dailyCapacity: 1180,
    isFinal: true,
  },
  {
    id: 'ethylene',
    product: '乙烯',
    workshopId: 'chemical',
    unitId: 'ethylene',
    unitName: '乙烯装置',
    dailyActual: 2100,
    dailyPlan: 2200,
    dailyCapacity: 2400,
    isFinal: false,
  },
  {
    id: 'steam',
    product: '蒸汽',
    workshopId: 'power',
    unitId: 'power-station',
    unitName: '动力站',
    dailyActual: 3300,
    dailyPlan: 3200,
    dailyCapacity: 3600,
    isFinal: false,
  },
];

export interface UnitBase {
  id: string;
  name: string;
  workshopId: string;
  baseLoad: number;
  designCapacity: number;
  rawInputDaily: number;
  targetOutputDaily: number;
  productName: string;
  dailyPlan: number;
  /** 本统计期运行时长（小时），用于按时长加权平均负荷 */
  runtimeHours: number;
  /** 离线装置不计入平均负荷分子/分母 */
  isOnline: boolean;
}

export const UNITS_BASE: UnitBase[] = [
  {
    id: 'cdp',
    name: '常减压装置',
    workshopId: 'refining',
    baseLoad: 94,
    designCapacity: 15500,
    rawInputDaily: 15000,
    targetOutputDaily: 8500,
    productName: '常减压馏分油',
    dailyPlan: 8200,
    runtimeHours: 24,
    isOnline: true,
  },
  {
    id: 'fcc',
    name: '催化裂化装置',
    workshopId: 'refining',
    baseLoad: 89,
    designCapacity: 7000,
    rawInputDaily: 6800,
    targetOutputDaily: 6200,
    productName: '催化汽油组分',
    dailyPlan: 6100,
    runtimeHours: 23,
    isOnline: true,
  },
  {
    id: 'ethylene',
    name: '乙烯装置',
    workshopId: 'chemical',
    baseLoad: 86,
    designCapacity: 2400,
    rawInputDaily: 4600,
    targetOutputDaily: 2100,
    productName: '乙烯',
    dailyPlan: 2200,
    runtimeHours: 21,
    isOnline: true,
  },
  {
    id: 'pe',
    name: '聚乙烯装置',
    workshopId: 'chemical',
    baseLoad: 91,
    designCapacity: 1150,
    rawInputDaily: 1080,
    targetOutputDaily: 1020,
    productName: '聚乙烯',
    dailyPlan: 1100,
    runtimeHours: 20,
    isOnline: true,
  },
  {
    id: 'pp',
    name: '聚丙烯装置',
    workshopId: 'chemical',
    baseLoad: 82,
    designCapacity: 1180,
    rawInputDaily: 1140,
    targetOutputDaily: 1100,
    productName: '聚丙烯',
    dailyPlan: 1050,
    runtimeHours: 22,
    isOnline: true,
  },
  {
    id: 'power-station',
    name: '动力站',
    workshopId: 'power',
    baseLoad: 73,
    designCapacity: 3600,
    rawInputDaily: 0,
    targetOutputDaily: 3300,
    productName: '蒸汽',
    dailyPlan: 3200,
    runtimeHours: 18,
    isOnline: true,
  },
];

export interface AlarmDef {
  level: AlarmLevel;
  title: string;
  area: string;
  unit: string;
  source: string;
  offsetMinutes: number;
  description: string;
  suggestion: string;
  metric?: { value: number; unit: string; limit?: number };
}

export const ALARM_DEFS: AlarmDef[] = [
  {
    level: 'critical',
    title: '常减压装置塔顶压力高',
    area: '炼油车间 · 常减压装置',
    unit: '常减压装置',
    source: 'DCS',
    offsetMinutes: 8,
    description: '塔顶压力连续 3 分钟高于联锁预警值，需确认回流罐压力与空冷运行状态。',
    suggestion: '降低进料负荷至 90%，检查塔顶空冷器与回流泵运行状态，必要时联系调度。',
    metric: { value: 0.42, unit: 'MPa', limit: 0.35 },
  },
  {
    level: 'critical',
    title: '乙烯裂解炉出口温度高',
    area: '化工车间 · 乙烯装置',
    unit: '乙烯装置',
    source: 'DCS',
    offsetMinutes: 22,
    description: '裂解炉出口温度超过工艺卡片上限，存在结焦加剧风险。',
    suggestion: '核对燃料气流量与炉管温度分布，必要时降负荷并安排烧焦。',
    metric: { value: 846, unit: '°C', limit: 830 },
  },
  {
    level: 'critical',
    title: '罐区可燃气体浓度高',
    area: '罐区 · 甲B罐组',
    unit: '罐区',
    source: 'EHS',
    offsetMinutes: 65,
    description: '甲B罐组可燃气体探测器报警，现场视频未发现明显泄漏点。',
    suggestion: '立即安排人员佩戴防护用品现场确认，禁止动火作业并设置警戒。',
    metric: { value: 28, unit: '%LEL', limit: 25 },
  },
  {
    level: 'major',
    title: '催化裂化再生器温度波动',
    area: '炼油车间 · 催化裂化装置',
    unit: '催化裂化装置',
    source: 'DCS',
    offsetMinutes: 40,
    description: '再生器密相温度 5 分钟内波动超过 12°C，主风流量存在小幅波动。',
    suggestion: '检查主风机运行与再生滑阀开度，稳定主风流量后观察 10 分钟。',
    metric: { value: 712, unit: '°C', limit: 700 },
  },
  {
    level: 'major',
    title: '废水 COD 接近限值',
    area: '环保 · 废水总排口',
    unit: '废水总排口',
    source: 'CEMS',
    offsetMinutes: 92,
    description: '废水总排口 COD 小时均值接近企业限值，生化单元进水负荷偏高。',
    suggestion: '降低生化池进水负荷，检查加药量与曝气量，持续跟踪在线数据。',
    metric: { value: 47.2, unit: 'mg/L', limit: 50 },
  },
  {
    level: 'major',
    title: '聚乙烯挤压机振动偏高',
    area: '化工车间 · 聚乙烯装置',
    unit: '聚乙烯装置',
    source: 'DCS',
    offsetMinutes: 170,
    description: '挤压机减速箱振动值持续高于关注值，暂未触发联锁。',
    suggestion: '安排设备专业点检，确认润滑与联轴器状态，必要时降负荷运行。',
    metric: { value: 6.8, unit: 'mm/s', limit: 6 },
  },
  {
    level: 'major',
    title: '动力站给水泵电流异常',
    area: '动力车间 · 动力站',
    unit: '动力站',
    source: 'DCS',
    offsetMinutes: 300,
    description: '3# 给水泵电流较同期偏高 8%，出口流量基本稳定。',
    suggestion: '检查泵体与电机轴承温度，核实叶轮磨损与管道阻力。',
    metric: { value: 186, unit: 'A', limit: 175 },
  },
  {
    level: 'minor',
    title: '聚丙烯料仓料位高',
    area: '化工车间 · 聚丙烯装置',
    unit: '聚丙烯装置',
    source: 'DCS',
    offsetMinutes: 130,
    description: '成品料仓料位达到 88%，包装线短时停机导致。',
    suggestion: '联系包装线恢复运行，必要时切换至备用料仓。',
    metric: { value: 88, unit: '%', limit: 85 },
  },
  {
    level: 'minor',
    title: '循环水 pH 偏低',
    area: '公用工程 · 循环水站',
    unit: '循环水站',
    source: 'LIMS',
    offsetMinutes: 220,
    description: '循环水 pH 在线值偏低，加酸系统可能存在过量投加。',
    suggestion: '核对加酸泵行程与在线仪表，复测 pH 后调整加药量。',
    metric: { value: 7.1, unit: 'pH', limit: 7.5 },
  },
  {
    level: 'minor',
    title: '空压机出口露点偏高',
    area: '公用工程 · 空压站',
    unit: '空压站',
    source: 'DCS',
    offsetMinutes: 420,
    description: '仪表风露点连续 2 小时高于控制指标，干燥器再生效果下降。',
    suggestion: '检查干燥器再生程序与吸附剂状态，必要时切换备用干燥器。',
    metric: { value: -32, unit: '°C', limit: -40 },
  },
  {
    level: 'minor',
    title: '常减压初馏塔液位波动',
    area: '炼油车间 · 常减压装置',
    unit: '常减压装置',
    source: 'DCS',
    offsetMinutes: 600,
    description: '初馏塔液位在 45%–62% 之间波动，进料性质变化。',
    suggestion: '稳定原油切换比例，调整塔底抽出量，观察液位趋势。',
  },
  {
    level: 'info',
    title: '作业票待审批提醒',
    area: '炼油车间 · 常减压装置',
    unit: '常减压装置',
    source: 'EHS',
    offsetMinutes: 780,
    description: '有 2 张动火作业票等待审批，作业计划开始时间临近。',
    suggestion: '请作业负责人确认风险措施后按流程审批，未审批不得开工。',
  },
  {
    level: 'info',
    title: '重大危险源心跳延迟',
    area: '罐区 · 液化烃罐区',
    unit: '液化烃罐区',
    source: 'EHS',
    offsetMinutes: 900,
    description: '液化烃罐区部分监测点位心跳延迟，已通知仪表专业检查。',
    suggestion: '确认现场网关与仪表供电，恢复前按离线点位处理，不参与实时均值。',
  },
  {
    level: 'info',
    title: '环保仪表校准提醒',
    area: '环保 · 废气排口',
    unit: '废气排口',
    source: 'CEMS',
    offsetMinutes: 1100,
    description: 'SO₂ 分析仪本月校准到期，需在 48 小时内完成校准。',
    suggestion: '联系运维单位安排校准，校准期间按规范标记数据状态。',
  },
];

export interface PermitDef {
  type: string;
  area: string;
  owner: string;
  expiresInMinutes: number;
  status: 'pending' | 'working' | 'acceptance' | 'expired';
}

export const PERMIT_DEFS: PermitDef[] = [
  { type: '动火作业', area: '炼油车间 · 常减压装置', owner: '张工 / 示例承包商 A', expiresInMinutes: 45, status: 'working' },
  { type: '受限空间', area: '化工车间 · 乙烯装置', owner: '李工 / 示例承包商 B', expiresInMinutes: 90, status: 'working' },
  { type: '高处作业', area: '炼油车间 · 催化裂化装置', owner: '王工 / 示例承包商 A', expiresInMinutes: 180, status: 'working' },
  { type: '临时用电', area: '动力车间 · 动力站', owner: '赵工 / 示例承包商 C', expiresInMinutes: 260, status: 'pending' },
  { type: '吊装作业', area: '化工车间 · 聚乙烯装置', owner: '陈工 / 示例承包商 B', expiresInMinutes: -25, status: 'expired' },
  { type: '动土作业', area: '公用工程 · 循环水站', owner: '刘工 / 示例承包商 C', expiresInMinutes: 420, status: 'working' },
  { type: '断路作业', area: '厂区 · 北环路', owner: '周工 / 示例承包商 A', expiresInMinutes: 600, status: 'acceptance' },
  { type: '盲板抽堵', area: '化工车间 · 聚丙烯装置', owner: '吴工 / 示例承包商 B', expiresInMinutes: 150, status: 'working' },
];

export interface MajorHazardDef {
  name: string;
  level: string;
  status: 'online' | 'partial' | 'offline';
  onlinePoints: number;
  totalPoints: number;
  heartbeatOffsetMinutes: number;
}

export const MAJOR_HAZARD_DEFS: MajorHazardDef[] = [
  { name: '原油罐区（甲A/甲B）', level: '一级', status: 'online', onlinePoints: 12, totalPoints: 12, heartbeatOffsetMinutes: 2 },
  { name: '乙烯裂解装置', level: '一级', status: 'partial', onlinePoints: 8, totalPoints: 10, heartbeatOffsetMinutes: 3 },
  { name: '液化烃罐区', level: '二级', status: 'offline', onlinePoints: 0, totalPoints: 8, heartbeatOffsetMinutes: 18 },
  { name: '甲醇罐区', level: '二级', status: 'online', onlinePoints: 6, totalPoints: 6, heartbeatOffsetMinutes: 1 },
  { name: '动力站锅炉系统', level: '三级', status: 'online', onlinePoints: 4, totalPoints: 4, heartbeatOffsetMinutes: 4 },
];

export interface BatchDef {
  suffix: string;
  product: string;
  unitId: string;
  workshopId: string;
  planQty: number;
  startHoursAgo: number;
  etaHoursFromNow: number;
  state: BatchStatus;
}

export const BATCH_DEFS: BatchDef[] = [
  { suffix: '01', product: '汽油', unitId: 'cdp', workshopId: 'refining', planQty: 1200, startHoursAgo: 8, etaHoursFromNow: 2, state: 'delayed' },
  { suffix: '02', product: '聚乙烯', unitId: 'pe', workshopId: 'chemical', planQty: 420, startHoursAgo: 6, etaHoursFromNow: 3, state: 'delayed' },
  { suffix: '03', product: '蒸汽', unitId: 'power-station', workshopId: 'power', planQty: 800, startHoursAgo: 5, etaHoursFromNow: 1, state: 'delayed' },
  { suffix: '04', product: '柴油', unitId: 'fcc', workshopId: 'refining', planQty: 900, startHoursAgo: 4, etaHoursFromNow: 4, state: 'running' },
  { suffix: '05', product: '乙烯', unitId: 'ethylene', workshopId: 'chemical', planQty: 520, startHoursAgo: 3, etaHoursFromNow: 5, state: 'running' },
  { suffix: '06', product: '聚丙烯', unitId: 'pp', workshopId: 'chemical', planQty: 380, startHoursAgo: 2, etaHoursFromNow: 6, state: 'running' },
  { suffix: '07', product: '汽油', unitId: 'cdp', workshopId: 'refining', planQty: 1100, startHoursAgo: 1, etaHoursFromNow: 7, state: 'running' },
  { suffix: '08', product: '聚乙烯', unitId: 'pe', workshopId: 'chemical', planQty: 400, startHoursAgo: 2, etaHoursFromNow: 8, state: 'running' },
  { suffix: '09', product: '柴油', unitId: 'fcc', workshopId: 'refining', planQty: 850, startHoursAgo: 14, etaHoursFromNow: -2, state: 'completed' },
  { suffix: '10', product: '聚丙烯', unitId: 'pp', workshopId: 'chemical', planQty: 360, startHoursAgo: 16, etaHoursFromNow: -4, state: 'completed' },
];

export const ENERGY_DAILY = {
  water: 38000,
  electricity: 620000,
  steam: 12800,
  gas: 210000,
} as const;

export const WORKSHOP_ENERGY_WEIGHTS: Record<string, number> = {
  refining: 0.52,
  chemical: 0.33,
  power: 0.15,
};
