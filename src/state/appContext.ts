import { createContext, useContext } from 'react';
import type { Alarm, DataMeta, RangeKey } from '../data/types';

export type LoadPhase = 'loading' | 'refreshing' | 'success' | 'error';

export interface AppContextValue {
  range: RangeKey;
  setRange: (range: RangeKey) => void;
  pathname: string;
  workshopId?: string;
  unitId?: string;
  setProductionFilter: (next: { workshopId?: string; unitId?: string }) => void;
  data: unknown;
  meta: DataMeta | null;
  phase: LoadPhase;
  error: string | null;
  refreshError: string | null;
  isRefreshing: boolean;
  isLoading: boolean;
  refresh: () => void;
  retry: () => void;
  selectedAlarm: Alarm | null;
  openAlarm: (alarm: Alarm) => void;
  closeAlarm: () => void;
  liveMessage: string;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error('useAppContext 必须在 AppProvider 内使用');
  }
  return value;
}
