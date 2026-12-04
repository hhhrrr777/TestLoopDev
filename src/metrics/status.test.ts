import { describe, expect, it } from 'vitest';
import {
  evaluateAlarmCount,
  evaluateBand,
  evaluateCapacityUtilization,
  evaluateEmission,
  evaluateEnergy,
  evaluateHazardRate,
  evaluateMajorHazard,
  evaluatePermit,
  evaluatePlanCompletion,
  evaluateUnitLoad,
  evaluateYield,
  kpiStatusLabel,
} from './status';

describe('阈值边界（配置 v2026.06-示例）', () => {
  it('装置负荷：≥85 正常，75–85 预警，<75 报警', () => {
    expect(evaluateUnitLoad(85)).toBe('normal');
    expect(evaluateUnitLoad(84.9)).toBe('warning');
    expect(evaluateUnitLoad(75)).toBe('warning');
    expect(evaluateUnitLoad(74.9)).toBe('danger');
    expect(evaluateUnitLoad(null)).toBe('empty');
  });

  it('计划完成率：≥100 正常，90–100 预警，<90 报警', () => {
    expect(evaluatePlanCompletion(100)).toBe('normal');
    expect(evaluatePlanCompletion(99.9)).toBe('warning');
    expect(evaluatePlanCompletion(90)).toBe('warning');
    expect(evaluatePlanCompletion(89.9)).toBe('danger');
  });

  it('隐患整改率：≥95 正常，90–95 预警，<90 报警', () => {
    expect(evaluateHazardRate(95)).toBe('normal');
    expect(evaluateHazardRate(94.9)).toBe('warning');
    expect(evaluateHazardRate(90)).toBe('warning');
    expect(evaluateHazardRate(89.9)).toBe('danger');
  });

  it('通用阈值函数保持闭开区间不重叠', () => {
    const band = { normal: 10, warning: 5 };
    expect(evaluateBand(10, band)).toBe('normal');
    expect(evaluateBand(9.999, band)).toBe('warning');
    expect(evaluateBand(5, band)).toBe('warning');
    expect(evaluateBand(4.999, band)).toBe('danger');
  });

  it('产能利用率使用 90/80 示例阈值', () => {
    expect(evaluateCapacityUtilization(90)).toBe('normal');
    expect(evaluateCapacityUtilization(80)).toBe('warning');
    expect(evaluateCapacityUtilization(79.9)).toBe('danger');
  });

  it('收率目标 65%，低于目标 3pp 内预警', () => {
    expect(evaluateYield(65)).toBe('normal');
    expect(evaluateYield(62)).toBe('warning');
    expect(evaluateYield(61.9)).toBe('danger');
  });

  it('环保限值：> 限值超标；预警上限为限值本身', () => {
    expect(evaluateEmission(45, 50, 45)).toBe('normal');
    expect(evaluateEmission(45.01, 50, 45)).toBe('warning');
    expect(evaluateEmission(50, 50, 45)).toBe('warning');
    expect(evaluateEmission(50.01, 50, 45)).toBe('danger');
  });

  it('综合能耗：目标内正常，目标至 105% 预警，超过 105% 超标', () => {
    expect(evaluateEnergy(135, 135)).toBe('normal');
    expect(evaluateEnergy(135.1, 135)).toBe('warning');
    expect(evaluateEnergy(141.75, 135)).toBe('warning');
    expect(evaluateEnergy(141.76, 135)).toBe('danger');
    expect(evaluateEnergy(null, 135)).toBe('empty');
  });

  it('作业票剩余时间：>2h 正常，0–2h 预警，过期报警', () => {
    expect(evaluatePermit(121)).toBe('normal');
    expect(evaluatePermit(120)).toBe('warning');
    expect(evaluatePermit(1)).toBe('warning');
    expect(evaluatePermit(0)).toBe('danger');
    expect(evaluatePermit(-30)).toBe('danger');
  });

  it('报警数：0 正常，1–3 关注，>3 报警', () => {
    expect(evaluateAlarmCount(0)).toBe('normal');
    expect(evaluateAlarmCount(3)).toBe('warning');
    expect(evaluateAlarmCount(4)).toBe('danger');
  });
});

describe('重大危险源心跳与可访问状态文案', () => {
  it('心跳 ≤5 分钟且点位齐全为正常，缺点位为部分离线，心跳 >5 分钟为离线', () => {
    expect(evaluateMajorHazard(12, 12, 5)).toBe('normal');
    expect(evaluateMajorHazard(12, 12, 4)).toBe('normal');
    expect(evaluateMajorHazard(8, 10, 3)).toBe('warning');
    expect(evaluateMajorHazard(0, 8, 2)).toBe('offline');
    expect(evaluateMajorHazard(12, 12, 6)).toBe('offline');
    expect(evaluateMajorHazard(12, 12, 18)).toBe('offline');
    expect(evaluateMajorHazard(0, 0, 1)).toBe('empty');
    expect(evaluateMajorHazard(null, 12, 1)).toBe('empty');
  });

  it('KPI 状态文案使用中文，不泄漏内部英文枚举', () => {
    expect(kpiStatusLabel('overview-alarms', 'warning')).toBe('关注');
    expect(kpiStatusLabel('overview-alarms', 'danger')).toBe('报警');
    expect(kpiStatusLabel('overview-alarms', 'normal')).toBe('正常');
    expect(kpiStatusLabel('overview-energy', 'danger')).toBe('超标');
    expect(kpiStatusLabel('production-output', 'warning')).toBe('预警');
    expect(kpiStatusLabel('safety-hazards', 'normal')).toBe('正常');
    for (const status of ['normal', 'warning', 'danger', 'offline', 'unknown', 'empty'] as const) {
      expect(kpiStatusLabel('production-output', status)).not.toMatch(/normal|warning|danger|offline|unknown|empty/);
    }
  });
});
