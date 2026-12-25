import React from "react";
import { cn } from "@/lib/utils";

export const motionAllowed = () =>
  typeof window !== "undefined"
  && document.documentElement.dataset.motion !== "off"
  && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Returns "up" or "down" for a short moment after `value` changes (never on first
 * render), so a row or tile can light up when live data moves.
 */
export const useChangeFlash = (value: unknown, durationMs = 1400) => {
  const previous = React.useRef(value);
  const [flash, setFlash] = React.useState<"up" | "down" | undefined>();
  React.useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (Object.is(before, value)) return;
    const direction = typeof before === "number" && typeof value === "number" && value < before ? "down" : "up";
    setFlash(direction);
    const timer = window.setTimeout(() => setFlash(undefined), durationMs);
    return () => window.clearTimeout(timer);
  }, [value, durationMs]);
  return flash;
};

/**
 * A number that counts to its new value when it changes, and lights up briefly.
 * The first value renders as is (no count-up on page load); with Motion off it
 * simply shows the new value. Screen readers always get the final value.
 */
export const AnimatedNumber = ({ value, className, format = (n: number) => String(n) }: { value: number; className?: string; format?: (n: number) => string }) => {
  const [shown, setShown] = React.useState(value);
  const shownRef = React.useRef(value);
  const flash = useChangeFlash(value);

  React.useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    if (!motionAllowed()) { shownRef.current = value; setShown(value); return; }
    const start = performance.now();
    const duration = Math.min(700, 250 + Math.abs(value - from) * 40);
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); shownRef.current = value; };
  }, [value]);

  return (
    <span className={cn("pb-num", className)} data-flash={flash}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
};
