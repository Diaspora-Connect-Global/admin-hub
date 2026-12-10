import { useCallback, useEffect, useRef, useState } from "react";

/** Counts whole seconds down to 0. `start(n)` restarts it; it never goes below 0 and stops its timer. */
export function useCountdown(initialSeconds = 0): [number, (seconds: number) => void] {
  const [seconds, setSeconds] = useState(Math.max(0, Math.floor(initialSeconds)));
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const run = useCallback((from: number) => {
    stop();
    const start = Math.max(0, Math.floor(from));
    setSeconds(start);
    if (start === 0) return;
    timer.current = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          stop();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => {
    if (initialSeconds > 0) run(initialSeconds);
    return stop;
    // Only the first value starts the timer; later restarts go through the returned function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return [seconds, run];
}
