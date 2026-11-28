import { useEffect, useRef } from "react";
import { useMotionValue, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

// Magic UI "NumberTicker": zählt nach dem Laden von 0 auf den Zielwert hoch
export function NumberTicker({ value, delay = 0, decimalPlaces = 0, className }) {
  const ref = useRef(null);
  const motionValue = useMotionValue(0);
  const springValue = useSpring(motionValue, { damping: 60, stiffness: 100 });
  // Abweichung vom Original: immer nach dem Laden starten (sonst bleibt bei nicht erkannter
  // Sichtbarkeit eine 0 stehen – im Demo-Video wäre das ein falscher Wert)
  const isInView = true;
  const fmt = (n) =>
    Intl.NumberFormat("de-CH", { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }).format(
      Number(n.toFixed(decimalPlaces))
    );

  useEffect(() => {
    if (!isInView) return;
    const t = setTimeout(() => motionValue.set(value), delay * 1000);
    return () => clearTimeout(t);
  }, [motionValue, isInView, delay, value]);

  useEffect(
    () =>
      springValue.on("change", (latest) => {
        if (ref.current) ref.current.textContent = fmt(latest);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [springValue, decimalPlaces]
  );

  return (
    <span ref={ref} className={cn("num inline-block", className)}>
      {fmt(0)}
    </span>
  );
}
