import { MockDashboardAdapter, type MockFaultMode } from './mock/MockDashboardAdapter';
import type { DashboardAdapter } from './types';

export type * from './types';
export { DataSourceError, isAbortError, toUserMessage } from './errors';

export type { MockFaultMode } from './mock/MockDashboardAdapter';

/** 从 HashRouter 地址（或 search）读取故障注入参数；只允许三个白名单值。 */
export function readMockMode(): MockFaultMode {
  if (typeof window === 'undefined') return 'none';
  const hash = window.location.hash;
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : window.location.search.replace(/^\?/, '');
  const value = new URLSearchParams(query).get('mock');
  return value === 'error' || value === 'empty' || value === 'refresh-error' ? value : 'none';
}

/** 工厂函数：首版返回 Mock 适配器；接入真实系统时仅替换此处实现。 */
export function createDashboardAdapter(fault: MockFaultMode = readMockMode()): DashboardAdapter {
  return new MockDashboardAdapter({ fault });
}
