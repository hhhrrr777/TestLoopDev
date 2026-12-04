import { useAppContext } from './appContext';
import type { DataMeta } from '../data/types';

export interface PageQueryResult<T> {
  data: T | null;
  meta: DataMeta | null;
  phase: 'loading' | 'refreshing' | 'success' | 'error';
  error: string | null;
  refreshError: string | null;
  isRefreshing: boolean;
  isLoading: boolean;
  refresh: () => void;
  retry: () => void;
}

/** 页面只通过这个 Hook 消费适配层数据，不直接接触 mock 实现。 */
export function usePageQuery<T>(): PageQueryResult<T> {
  const context = useAppContext();
  return {
    data: context.data as T | null,
    meta: context.meta,
    phase: context.phase,
    error: context.error,
    refreshError: context.refreshError,
    isRefreshing: context.isRefreshing,
    isLoading: context.isLoading,
    refresh: context.refresh,
    retry: context.retry,
  };
}
