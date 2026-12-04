import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useReducedMotion } from './useReducedMotion';

/** 下钻目标区块进入视口并高亮 2 秒；同时把焦点移到面板标题，随后 replace 移除 focus。 */
export function useFocusHighlight(focus: string | null, ready: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);
  const [, setSearchParams] = useSearchParams();
  const reduced = useReducedMotion();
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!focus || !ready) {
      if (!focus) {
        setActive(null);
      }
      return;
    }
    const element = document.getElementById(focus);
    if (!element) return;
    setActive(focus);
    const frame = requestAnimationFrame(() => {
      element.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
      const heading = element.querySelector('h2');
      if (heading instanceof HTMLElement) heading.focus({ preventScroll: true });
    });
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setActive(null);
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (next.get('focus') === focus) next.delete('focus');
          return next;
        },
        { replace: true },
      );
    }, 2000);
    return () => {
      cancelAnimationFrame(frame);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [focus, ready, reduced, setSearchParams]);

  // 组件卸载时清理定时器，避免回调落到其他页面。
  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return active;
}
