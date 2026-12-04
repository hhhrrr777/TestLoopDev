import { useRef } from 'react';
import { RANGE_OPTIONS, type RangeKey } from '../../config/navigation';
import { useAppContext } from '../../state/appContext';

export function RangeSwitch() {
  const { range, setRange } = useAppContext();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const currentIndex = RANGE_OPTIONS.findIndex((option) => option.key === range);

  const activate = (next: RangeKey) => {
    setRange(next);
    requestAnimationFrame(() => refs.current[next]?.focus());
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % RANGE_OPTIONS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + RANGE_OPTIONS.length) % RANGE_OPTIONS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = RANGE_OPTIONS.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      activate(RANGE_OPTIONS[nextIndex].key);
    }
  };

  return (
    <div className="segmented" role="group" aria-label="时间范围切换">
      {RANGE_OPTIONS.map((option, index) => (
        <button
          key={option.key}
          ref={(element) => {
            refs.current[option.key] = element;
          }}
          type="button"
          className={`segmented__button${option.key === range ? ' is-active' : ''}`}
          aria-pressed={option.key === range}
          tabIndex={index === currentIndex ? 0 : -1}
          onClick={() => setRange(option.key)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
