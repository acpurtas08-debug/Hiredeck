import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "bg-chip text-ink-2",
      accent: "bg-accent-soft text-accent-hover",
      ok: "bg-ok-bg text-ok-text",
      warn: "bg-warn-bg text-warn",
      err: "bg-err-bg text-err",
      info: "bg-info-bg text-info",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...props }) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
