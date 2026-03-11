import { useState, useEffect, useRef } from "react";
import type { TimeLeft } from "./types";

/* ------------------------------------------------------------------ */
/*  Animated Counter Hook (resets properly on target change)           */
/* ------------------------------------------------------------------ */

export function useCountUp(target: number, duration = 1500): number {
  const [val, setVal] = useState(0);
  const prevTarget = useRef(target);

  useEffect(() => {
    if (target <= 0) {
      setVal(0);
      return;
    }
    const from = prevTarget.current !== target ? 0 : 0;
    prevTarget.current = target;
    const start = performance.now();
    let raf: number;
    function tick(now: number) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(from + eased * (target - from)));
      if (progress < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return val;
}

/* ------------------------------------------------------------------ */
/*  Countdown Hook                                                     */
/* ------------------------------------------------------------------ */

export function useCountdown(endDate: string | null): TimeLeft {
  const [timeLeft, setTimeLeft] = useState<TimeLeft>({
    days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0,
  });

  useEffect(() => {
    if (!endDate) return;
    function calc() {
      const diff = Math.max(0, new Date(endDate!).getTime() - Date.now());
      setTimeLeft({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
        totalMs: diff,
      });
    }
    calc();
    const id = setInterval(calc, 1000);
    return () => clearInterval(id);
  }, [endDate]);

  return timeLeft;
}
