import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { AppContext, type AppContextValue, type LoadPhase } from './appContext';
import {
  NAV_ITEMS,
  UNIT_PARENT,
  isUnitId,
  isWorkshopId,
  parseRange,
  type PagePath,
  type RangeKey,
  VALID_FOCUS,
} from '../config/navigation';
import { createDashboardAdapter, toUserMessage } from '../data';
import type { Alarm, DataMeta, DashboardAdapter, QueryContext } from '../data/types';
import { formatDateTime } from '../metrics/time';

interface LoadedSnapshot {
  key: string;
  baseKey: string;
  data: unknown;
  meta: DataMeta;
}

interface InFlight {
  baseKey: string;
  mode: 'load' | 'refresh';
}

function normalizePath(pathname: string): PagePath {
  if (pathname === '/production' || pathname === '/safety' || pathname === '/energy' || pathname === '/overview') {
    return pathname;
  }
  return '/overview';
}

function pageTitle(page: PagePath): string {
  return NAV_ITEMS.find((item) => item.path === page)?.title ?? '驾驶舱';
}

function fetchPayload(adapter: DashboardAdapter, page: PagePath, ctx: QueryContext) {
  if (page === '/production') return adapter.getProduction(ctx);
  if (page === '/safety') return adapter.getSafety(ctx);
  if (page === '/energy') return adapter.getEnergy(ctx);
  return adapter.getOverview(ctx);
}

type FetchPayload = Awaited<ReturnType<typeof fetchPayload>>;

export function AppProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchKey = searchParams.toString();
  const pagePath = normalizePath(location.pathname);

  const range: RangeKey = parseRange(searchParams.get('range')) ?? 'day';
  const rawWorkshop = pagePath === '/production' ? searchParams.get('workshop') : null;
  const rawUnit = pagePath === '/production' ? searchParams.get('unit') : null;
  const validWorkshop = isWorkshopId(rawWorkshop) ? rawWorkshop : undefined;
  let unitId = isUnitId(rawUnit) ? rawUnit : undefined;
  if (unitId && validWorkshop && UNIT_PARENT[unitId] !== validWorkshop) {
    unitId = undefined;
  }
  const workshopId = validWorkshop ?? (unitId ? UNIT_PARENT[unitId] : undefined);

  const adapterRef = useRef<DashboardAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = createDashboardAdapter();
  }

  const [snapshot, setSnapshot] = useState<LoadedSnapshot | null>(null);
  const snapshotRef = useRef<LoadedSnapshot | null>(snapshot);
  snapshotRef.current = snapshot;
  const [committedCycle, setCommittedCycle] = useState(0);
  const committedCycleRef = useRef(0);
  const [inflight, setInflight] = useState<InFlight | null>(null);
  const inflightRef = useRef<InFlight | null>(inflight);
  inflightRef.current = inflight;
  const [loadError, setLoadError] = useState<{ baseKey: string; message: string } | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [liveMessage, setLiveMessage] = useState('');
  const [selectedAlarm, setSelectedAlarm] = useState<Alarm | null>(null);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  const baseKey = `${pagePath}|${range}|${workshopId ?? ''}|${unitId ?? ''}`;

  const currentSnapshot = snapshot && snapshot.baseKey === baseKey ? snapshot : null;
  const phase: LoadPhase =
    inflight && inflight.baseKey === baseKey
      ? inflight.mode === 'refresh'
        ? 'refreshing'
        : 'loading'
      : currentSnapshot
        ? 'success'
        : loadError && loadError.baseKey === baseKey
          ? 'error'
          : 'loading';
  const meta = currentSnapshot?.meta ?? null;
  const error = phase === 'error' ? (loadError?.message ?? '数据加载失败，请稍后重试') : null;
  const isRefreshing = phase === 'refreshing';
  const isLoading = phase === 'loading';

  // URL 参数归一化：非法 range/workshop/unit/focus 使用 replace 修正，不产生额外历史。
  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    let changed = false;
    const rawRange = params.get('range');
    if (rawRange !== null && parseRange(rawRange) === null) {
      params.set('range', 'day');
      changed = true;
    }
    if (pagePath === '/production') {
      const rawWorkshopValue = params.get('workshop');
      const rawUnitValue = params.get('unit');
      if (rawWorkshopValue && !isWorkshopId(rawWorkshopValue)) {
        params.delete('workshop');
        params.delete('unit');
        changed = true;
      }
      if (rawUnitValue) {
        if (!isUnitId(rawUnitValue)) {
          params.delete('unit');
          changed = true;
        } else {
          const parent = UNIT_PARENT[rawUnitValue];
          const currentWorkshop = params.get('workshop');
          if (!currentWorkshop) {
            params.set('workshop', parent);
            changed = true;
          } else if (currentWorkshop !== parent) {
            params.delete('unit');
            changed = true;
          }
        }
      }
    } else if (params.has('workshop') || params.has('unit')) {
      params.delete('workshop');
      params.delete('unit');
      changed = true;
    }
    const focus = params.get('focus');
    if (focus && !VALID_FOCUS.has(focus)) {
      params.delete('focus');
      changed = true;
    }
    if (changed) {
      setSearchParams(params, { replace: true });
    }
  }, [searchKey, pagePath, setSearchParams]);

  // 页面 / range / 筛选变化时加载；过期请求由 AbortController + 序列号双重丢弃。
  useEffect(() => {
    const key = `${baseKey}|${committedCycle}`;
    if (snapshotRef.current?.key === key) return;
    const seq = ++seqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    busyRef.current = true;
    setInflight({ baseKey, mode: 'load' });
    setLoadError(null);
    setRefreshError(null);
    const adapter = adapterRef.current;
    if (!adapter) return;
    fetchPayload(adapter, pagePath, {
      range,
      workshopId,
      unitId,
      cycleId: committedCycle,
      signal: controller.signal,
    })
      .then((payload: FetchPayload) => {
        if (seq !== seqRef.current) return;
        const next: LoadedSnapshot = { key, baseKey, data: payload, meta: payload.meta };
        snapshotRef.current = next;
        setSnapshot(next);
        setInflight(null);
        busyRef.current = false;
        setLiveMessage(`${pageTitle(pagePath)}数据已加载，更新时间 ${formatDateTime(payload.meta.generatedAt)}`);
      })
      .catch((reason: unknown) => {
        if (seq !== seqRef.current) return;
        const aborted = reason instanceof DOMException && reason.name === 'AbortError';
        if (aborted) return;
        setInflight(null);
        busyRef.current = false;
        setLoadError({ baseKey, message: toUserMessage(reason) });
        setLiveMessage('数据加载失败，请重试');
      });
    return () => {
      controller.abort();
    };
  }, [baseKey, pagePath, range, workshopId, unitId, committedCycle, retryNonce]);

  useEffect(() => {
    setSelectedAlarm(null);
  }, [pagePath]);

  const setRange = useCallback(
    (next: RangeKey) => {
      if (next === range) return;
      const params = new URLSearchParams(searchKey);
      params.set('range', next);
      params.delete('focus');
      setSearchParams(params);
    },
    [range, searchKey, setSearchParams],
  );

  const setProductionFilter = useCallback(
    (next: { workshopId?: string; unitId?: string }) => {
      const params = new URLSearchParams(searchKey);
      params.delete('focus');
      let nextWorkshop = next.workshopId;
      const nextUnit = next.unitId;
      if (nextUnit && isUnitId(nextUnit)) {
        nextWorkshop = UNIT_PARENT[nextUnit];
      }
      if (nextWorkshop && isWorkshopId(nextWorkshop)) {
        params.set('workshop', nextWorkshop);
      } else {
        params.delete('workshop');
      }
      if (nextUnit && isUnitId(nextUnit)) {
        params.set('unit', nextUnit);
      } else {
        params.delete('unit');
      }
      setSearchParams(params);
    },
    [searchKey, setSearchParams],
  );

  const refresh = useCallback(() => {
    if (busyRef.current || inflightRef.current) return;
    const candidate = committedCycleRef.current + 1;
    const seq = ++seqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    busyRef.current = true;
    setInflight({ baseKey, mode: 'refresh' });
    setRefreshError(null);
    const adapter = adapterRef.current;
    if (!adapter) return;
    fetchPayload(adapter, pagePath, {
      range,
      workshopId,
      unitId,
      cycleId: candidate,
      signal: controller.signal,
    })
      .then((payload: FetchPayload) => {
        if (seq !== seqRef.current) return;
        const key = `${baseKey}|${candidate}`;
        const next: LoadedSnapshot = { key, baseKey, data: payload, meta: payload.meta };
        snapshotRef.current = next;
        setSnapshot(next);
        committedCycleRef.current = candidate;
        setCommittedCycle(candidate);
        setInflight(null);
        busyRef.current = false;
        setLiveMessage(`刷新成功，数据更新至 ${formatDateTime(payload.meta.generatedAt)}`);
      })
      .catch((reason: unknown) => {
        if (seq !== seqRef.current) return;
        const aborted = reason instanceof DOMException && reason.name === 'AbortError';
        if (aborted) return;
        setInflight(null);
        busyRef.current = false;
        const oldTime = snapshotRef.current?.meta.generatedAt;
        setRefreshError(oldTime ? `刷新失败，当前为 ${formatDateTime(oldTime)} 的数据` : '刷新失败，请稍后重试');
        setLiveMessage('刷新失败，当前保留上次数据');
      })
      .finally(() => {
        if (seq === seqRef.current) {
          busyRef.current = false;
        }
      });
  }, [baseKey, pagePath, range, workshopId, unitId]);

  const retry = useCallback(() => {
    setRetryNonce((value) => value + 1);
  }, []);

  const openAlarm = useCallback((alarm: Alarm) => setSelectedAlarm(alarm), []);
  const closeAlarm = useCallback(() => setSelectedAlarm(null), []);

  const value: AppContextValue = useMemo(
    () => ({
      range,
      setRange,
      pathname: pagePath,
      workshopId,
      unitId,
      setProductionFilter,
      data: currentSnapshot?.data ?? null,
      meta,
      phase,
      error,
      refreshError,
      isRefreshing,
      isLoading,
      refresh,
      retry,
      selectedAlarm,
      openAlarm,
      closeAlarm,
      liveMessage,
    }),
    [
      range,
      setRange,
      pagePath,
      workshopId,
      unitId,
      setProductionFilter,
      currentSnapshot,
      meta,
      phase,
      error,
      refreshError,
      isRefreshing,
      isLoading,
      refresh,
      retry,
      selectedAlarm,
      openAlarm,
      closeAlarm,
      liveMessage,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
