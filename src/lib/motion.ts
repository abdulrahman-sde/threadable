import { useEffect, useState } from "react";

export function cssMs(name: string, fallback: number): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

export type Phase = "closed" | "opening" | "open" | "closing";

export function usePresence(open: boolean, closeDurationVar: string, fallbackMs: number): Phase {
  const [phase, setPhase] = useState<Phase>(open ? "open" : "closed");

  useEffect(() => {
    if (open) {
      setPhase("opening");
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setPhase("open"));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    setPhase((current) => (current === "closed" ? current : "closing"));
    const timer = setTimeout(() => setPhase("closed"), cssMs(closeDurationVar, fallbackMs));
    return () => clearTimeout(timer);
  }, [open, closeDurationVar, fallbackMs]);

  return phase;
}
