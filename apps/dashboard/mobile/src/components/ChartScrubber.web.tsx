import { useRef, type PointerEvent } from 'react';
import type { ChartScrubberProps } from './ChartScrubber';
import { chartIndex } from '../features/competition/qualification-scores';

export function ChartScrubber({ children, label, reading, index, count, first, last, select }: ChartScrubberProps) {
  const pointer = useRef<{ id: number; before: number } | undefined>(undefined);
  function choose(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0) select(chartIndex((event.clientX - rect.left) / rect.width, first, last, count));
  }

  return <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={count}
    aria-valuenow={index + 1} aria-valuetext={reading} aria-orientation="horizontal"
    style={{ touchAction: 'pan-y pinch-zoom', userSelect: 'none', cursor: 'crosshair', display: 'flex', flexDirection: 'column' }}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0 || pointer.current) return;
      pointer.current = { id: event.pointerId, before: index };
      event.currentTarget.setPointerCapture(event.pointerId);
      choose(event);
    }}
    onPointerMove={event => { if (event.pointerId === pointer.current?.id) choose(event); }}
    onPointerUp={event => {
      if (event.pointerId !== pointer.current?.id) return;
      choose(event);
      pointer.current = undefined;
    }}
    onPointerCancel={event => {
      if (event.pointerId !== pointer.current?.id) return;
      select(pointer.current.before);
      pointer.current = undefined;
    }}
    onLostPointerCapture={event => { if (event.pointerId === pointer.current?.id) pointer.current = undefined; }}
    onKeyDown={event => {
      const next = ({ ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
        Home: 0, End: count - 1 } as Record<string, number>)[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(Math.max(0, Math.min(count - 1, next)));
    }}>
    <div aria-hidden="true" style={{ pointerEvents: 'none', display: 'flex', flexDirection: 'column' }}>{children}</div>
  </div>;
}
