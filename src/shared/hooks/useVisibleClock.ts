import { useEffect, useState } from "react";

/** A low-frequency clock that pauses state updates while the page is hidden. */
export const useVisibleClock = (intervalMs = 15_000) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") setNow(Date.now()); };
    const timer = window.setInterval(update, intervalMs);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, [intervalMs]);

  return now;
};
