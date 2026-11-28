import * as React from "react";
import { cn } from "@/lib/utils";

// shadcn/ui-Card im Hybrid-Stil: weiss, 1px Rand, Radius 16px, sehr leichter Schatten
export function Card({ className, ...props }) {
  return <div className={cn("rounded-[var(--radius-card)] border border-line bg-card shadow-[var(--shadow-card)]", className)} {...props} />;
}

export function CardHeader({ className, ...props }) {
  return <div className={cn("flex items-center justify-between gap-3 px-[22px] pt-5 pb-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }) {
  return <h2 className={cn("text-base font-bold text-ink", className)} {...props} />;
}

export function CardContent({ className, ...props }) {
  return <div className={cn("px-[22px] pb-5", className)} {...props} />;
}
