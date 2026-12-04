import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppContext } from './appContext';
import type { PagePath } from '../config/navigation';

/** 下钻时保留当前 range 与 mock 参数，并写入 focus 供目标区块高亮。 */
export function useDrillNavigation() {
  const navigate = useNavigate();
  const { range } = useAppContext();
  const [searchParams] = useSearchParams();
  const mock = searchParams.get('mock');
  return useCallback(
    (path: PagePath, focus?: string) => {
      const params = new URLSearchParams();
      params.set('range', range);
      if (focus) params.set('focus', focus);
      if (mock) params.set('mock', mock);
      navigate({ pathname: path, search: `?${params.toString()}` });
    },
    [mock, navigate, range],
  );
}
