import { motion } from "motion/react";
import { cn } from "@/lib/utils";

// Magic UI "BorderBeam": ein Lichtpunkt läuft am Rand entlang. Sparsam einsetzen (nur primäre Aktion).
export function BorderBeam({ className, size = 40, duration = 6, delay = 0, colorFrom = "#22D3EE", colorTo = "#A5B4FC", borderWidth = 1.5 }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] border-transparent [mask-clip:padding-box,border-box] [mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)]"
      style={{ borderWidth, borderStyle: "solid" }}
    >
      <motion.div
        className={cn("absolute aspect-square bg-gradient-to-l from-[var(--beam-from)] via-[var(--beam-to)] to-transparent", className)}
        style={{ width: size, offsetPath: `rect(0 auto auto 0 round ${size}px)`, "--beam-from": colorFrom, "--beam-to": colorTo }}
        initial={{ offsetDistance: "0%" }}
        animate={{ offsetDistance: ["0%", "100%"] }}
        transition={{ repeat: Infinity, ease: "linear", duration, delay: -delay }}
      />
    </div>
  );
}
