// Gemeinsame UI-Bausteine der Seiten. Gleiche Schnittstelle wie vorher, Optik jetzt über die
// Design-Tokens (Hybrid-Stil) und shadcn/ui-Komponenten.
import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button as UIButton } from "./ui/button.jsx";
import { Card as UICard } from "./ui/card.jsx";

export function Card({ title, action, children, className = "" }) {
  return (
    <UICard className={className}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line-soft px-[22px] py-3.5">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-[22px]">{children}</div>
    </UICard>
  );
}

export function Button({ variant = "primary", loading, icon: Icon, children, className = "", ...props }) {
  // kleine Buttons (bisher über className "text-xs" gesteuert) und reine Icon-Buttons erkennen
  const size = /text-xs|py-1\b|py-0/.test(className) ? "sm" : !children && Icon ? "icon" : "default";
  return (
    <UIButton variant={variant} size={size} className={cn(className)} disabled={loading || props.disabled} {...props}>
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} />}
      {children}
    </UIButton>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label-caps mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-[10px] border border-line bg-white px-3 py-2 text-sm text-ink outline-none transition placeholder:text-[#8A90A2] focus:border-accent focus:ring-2 focus:ring-accent-soft";

export function Input({ className = "", ...props }) {
  return <input className={cn(inputCls, "h-10", className)} {...props} />;
}

export function TextArea({ className = "", ...props }) {
  return <textarea className={cn(inputCls, "resize-y", className)} {...props} />;
}

export function Select({ className = "", children, ...props }) {
  return (
    <select className={cn(inputCls, "h-10", className)} {...props}>
      {children}
    </select>
  );
}

/** Chips mit Eingabe: Enter oder Komma fügt hinzu, x entfernt. */
export function TagInput({ value = [], onChange, placeholder }) {
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim().replace(/,$/, "");
    if (t && !value.includes(t)) onChange([...value, t]);
    setText("");
  };
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-white px-2 py-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft">
      {value.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-hover">
          {v}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="hover:text-ink" aria-label={`${v} entfernen`}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-[#8A90A2]"
        value={text}
        placeholder={value.length ? "" : placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

/** Auswahl-Chips (Mehrfachauswahl aus festen Optionen). */
export function ToggleChips({ options, value = [], onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition",
              on ? "border-accent bg-accent text-white" : "border-line bg-white text-ink-2 hover:border-accent-line"
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** Score als Kachel: grün ≥ 80, Bernstein ≥ 60, rot darunter (wie der Score-Ring im Command Center). */
export function ScoreBadge({ score }) {
  if (score === null || score === undefined)
    return <span className="num inline-flex h-9 w-11 items-center justify-center rounded-lg bg-chip text-xs text-muted">–</span>;
  const cls = score >= 80 ? "bg-ok-bg text-ok-text" : score >= 60 ? "bg-warn-bg text-warn" : "bg-err-bg text-err";
  return <span className={cn("num inline-flex h-9 w-11 items-center justify-center rounded-lg text-sm font-semibold", cls)}>{score}</span>;
}

export function ErrorBox({ children }) {
  if (!children) return null;
  return <div className="rounded-[10px] border border-[#F5C2BE] bg-err-bg px-4 py-3 text-sm text-err">{children}</div>;
}
