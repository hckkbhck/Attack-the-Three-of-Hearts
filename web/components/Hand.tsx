// Adapted from DeskPark apps/web/src/components/Hand.tsx (MIT, solitern).
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cardLabel, type Card } from '../../engine/core/cards';
import { PlayingCard } from './PlayingCard';

interface HandProps {
  cards: Card[];
  selected: Set<number>;
  onChange: (next: Set<number>) => void;
  disabled: boolean;
}

/** 量牌宽及可用空间，窄屏手牌过多时均分两行。 */
export function Hand({ cards, selected, onChange, disabled }: HandProps) {
  const ref = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [{ width, cw }, setSize] = useState({ width: 320, cw: 48 });
  useLayoutEffect(() => {
    const measure = () => setSize({
      width: ref.current!.getBoundingClientRect().width,
      cw: probe.current!.getBoundingClientRect().width,
    });
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current!);
    ro.observe(probe.current!);
    measure();
    return () => ro.disconnect();
  }, []);

  const ch = cw * 1.4;
  const lift = ch * 0.16;
  const rows = width < 540 && cards.length > 10 ? 2 : 1;
  const cols = Math.ceil(cards.length / rows);
  const stride = ch + lift + 3;
  const drag = useRef<{ mode: boolean; seen: Set<number> } | null>(null);
  const select = (ids: Set<number>, mode: boolean) => {
    if (disabled) return;
    const next = new Set(selected);
    for (const id of ids) {
      if (mode) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  };
  const idAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-cid]');
    return el ? Number(el.dataset.cid) : null;
  };
  const endDrag = () => { drag.current = null; };

  return <div ref={ref} className={'hand' + (disabled ? ' is-disabled' : '')}
    style={{ height: rows * stride }}
    onPointerDown={e => {
      if (disabled || !e.isPrimary || e.button !== 0) return;
      const id = idAt(e.clientX, e.clientY);
      if (id === null) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const mode = !selected.has(id);
      drag.current = { mode, seen: new Set([id]) };
      select(drag.current.seen, mode);
    }}
    onPointerMove={e => {
      const d = drag.current;
      if (!d || !e.isPrimary) return;
      const id = idAt(e.clientX, e.clientY);
      if (id === null || d.seen.has(id)) return;
      d.seen.add(id);
      select(d.seen, d.mode);
    }}
    onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
  >
    <span ref={probe} style={{ position: 'absolute', width: 'var(--cw)' }} />
    {cards.map((c, i) => {
      const row = Math.floor(i / cols);
      const n = Math.min(cols, cards.length - row * cols);
      const step = n > 1 ? Math.min(cw * 0.73, (width - cw) / (n - 1)) : 0;
      const x0 = Math.max(0, (width - step * (n - 1) - cw) / 2);
      const sel = selected.has(c.id);
      return <PlayingCard key={c.id} data-cid={c.id} card={c} className="hand__card"
        role="button" tabIndex={disabled ? -1 : 0} aria-label={cardLabel(c)}
        aria-pressed={sel} aria-disabled={disabled} selected={sel}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            select(new Set([c.id]), !sel);
          }
        }}
        style={{
          translate: (x0 + i % cols * step) + 'px ' + (row * stride + (sel ? 0 : lift)) + 'px',
          zIndex: i, animationDelay: i * 15 + 'ms',
        }} />;
    })}
  </div>;
}

export function CardRow({ cards }: { cards: Card[] }) {
  const w = 'var(--cw-sm)';
  return <div className="cardrow" style={{ '--w': w, '--ov': 0.28 } as CSSProperties}>
    {cards.map((c, i) => <PlayingCard key={c.id} card={c} w={w}
      aria-label={cardLabel(c)} style={{ animationDelay: i * 25 + 'ms' }}/>)}
  </div>;
}
