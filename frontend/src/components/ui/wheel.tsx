import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/cn";

const ITEM = 44;
const PAD = ITEM * 2;
const GLIDE_FRICTION = 0.94;
const SETTLE_MS = 200;
const FADE = [1, 0.5, 0.24, 0.1];

interface Props {
  items: string[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const easeOut = (progress: number) => 1 - Math.pow(1 - progress, 3);

export function Wheel({ items, value, onChange, label, className }: Props) {
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const index = Math.max(0, items.indexOf(value));
  const [live, setLive] = useState<number | null>(null);
  const latest = useRef({ index, items, onChange });
  const reported = useRef<number | null>(null);
  const frame = useRef(0);
  const quiet = useRef(false);
  const settleTimer = useRef(0);
  const skipClick = useRef(false);
  const drag = useRef<{ id: number; y: number; top: number; moved: boolean; samples: { time: number; y: number }[] } | null>(null);

  useEffect(() => {
    latest.current = { index, items, onChange };
  });

  const report = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const { index: current, items: list, onChange: change } = latest.current;
    const next = clamp(Math.round(el.scrollTop / ITEM), 0, list.length - 1);
    if (next !== current) {
      reported.current = next;
      change(list[next]);
    }
  }, []);

  const glideTo = useCallback(
    (to: number, ms: number) => {
      const el = scroller.current;
      if (!el) return;
      cancelAnimationFrame(frame.current);
      const from = el.scrollTop;
      if (Math.abs(to - from) < 1) {
        quiet.current = false;
        el.style.scrollSnapType = "";
        return;
      }
      quiet.current = true;
      el.style.scrollSnapType = "none";
      const begin = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - begin) / ms);
        el.scrollTop = from + (to - from) * easeOut(progress);
        if (progress < 1) {
          frame.current = requestAnimationFrame(step);
          return;
        }
        quiet.current = false;
        el.style.scrollSnapType = "";
        report();
      };
      frame.current = requestAnimationFrame(step);
    },
    [report],
  );

  const first = useRef(index);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = first.current * ITEM;
  }, []);

  useEffect(() => {
    if (reported.current === index) {
      reported.current = null;
      return;
    }
    glideTo(index * ITEM, 320);
  }, [index, glideTo]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(settleTimer.current);
    },
    [],
  );

  function onScroll() {
    const el = scroller.current;
    if (!el || quiet.current) return;
    setLive(clamp(Math.round(el.scrollTop / ITEM), 0, items.length - 1));
    clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => setLive(null), 160);
    report();
  }

  function onKeyDown(event: KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      PageUp: index - 3,
      PageDown: index + 3,
      Home: 0,
      End: items.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    onChange(items[clamp(moves[event.key], 0, items.length - 1)]);
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    const el = scroller.current;
    if (!el || event.pointerType !== "mouse" || event.button !== 0) return;
    cancelAnimationFrame(frame.current);
    quiet.current = false;
    el.style.scrollSnapType = "none";
    drag.current = { id: event.pointerId, y: event.clientY, top: el.scrollTop, moved: false, samples: [] };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = scroller.current;
    const current = drag.current;
    if (!el || !current) return;
    const distance = event.clientY - current.y;
    if (!current.moved && Math.abs(distance) > 3) {
      current.moved = true;
      el.setPointerCapture?.(current.id);
    }
    if (!current.moved) return;
    el.scrollTop = current.top - distance;
    const now = performance.now();
    current.samples = [...current.samples.filter((sample) => now - sample.time < 100), { time: now, y: event.clientY }];
  }

  function pointerUp() {
    const el = scroller.current;
    const current = drag.current;
    drag.current = null;
    if (!el || !current) return;
    if (!current.moved) {
      el.style.scrollSnapType = "";
      return;
    }
    skipClick.current = true;
    setTimeout(() => {
      skipClick.current = false;
    }, 0);
    const { samples } = current;
    const span = samples.length > 1 ? samples[samples.length - 1].time - samples[0].time : 0;
    let speed = span > 0 ? (samples[0].y - samples[samples.length - 1].y) / span : 0;
    let position = el.scrollTop;
    const longest = (items.length - 1) * ITEM;
    let before = performance.now();
    const glide = (now: number) => {
      const elapsed = now - before;
      before = now;
      position = clamp(position + speed * elapsed, 0, longest);
      speed *= Math.pow(GLIDE_FRICTION, elapsed / 16);
      el.scrollTop = position;
      if (Math.abs(speed) > 0.03 && position > 0 && position < longest) {
        frame.current = requestAnimationFrame(glide);
        return;
      }
      glideTo(Math.round(position / ITEM) * ITEM, SETTLE_MS);
    };
    frame.current = requestAnimationFrame(glide);
  }

  const shown = live ?? index;

  return (
    <div className={cn("relative h-[220px]", className)}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[88px] h-11 rounded-lg bg-line" />
      <div
        ref={scroller}
        role="listbox"
        tabIndex={0}
        aria-label={label}
        aria-activedescendant={`${id}-${index}`}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        style={{
          maskImage: "linear-gradient(transparent, #000 30%, #000 70%, transparent)",
          WebkitMaskImage: "linear-gradient(transparent, #000 30%, #000 70%, transparent)",
        }}
        className="relative h-full cursor-grab touch-pan-y select-none snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-lg [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
      >
        <div style={{ height: PAD }} aria-hidden />
        {items.map((item, position) => (
          <div
            key={item}
            id={`${id}-${position}`}
            role="option"
            aria-selected={position === index}
            onClick={() => {
              if (!skipClick.current) onChange(item);
            }}
            style={{ opacity: FADE[Math.min(Math.abs(position - shown), FADE.length - 1)] }}
            className={cn(
              "flex h-11 snap-center items-center justify-center text-[22px] tabular-nums transition-[opacity,transform] duration-150",
              position === shown ? "scale-110 font-bold" : "font-medium",
            )}
          >
            {item}
          </div>
        ))}
        <div style={{ height: PAD }} aria-hidden />
      </div>
    </div>
  );
}
