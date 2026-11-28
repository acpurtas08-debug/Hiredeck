import { useState } from "react";
import { Loader2, X } from "lucide-react";

export function Card({ title, action, children, className = "" }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const VARIANTS = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-500 disabled:bg-indigo-300",
  secondary: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:text-slate-400",
  ghost: "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
  danger: "text-rose-600 hover:bg-rose-50",
};

export function Button({ variant = "primary", loading, icon: Icon, children, className = "", ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function Input({ className = "", ...props }) {
  return <input className={`${inputCls} ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }) {
  return <textarea className={`${inputCls} resize-y ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }) {
  // eigene Breite (w-44 etc.) ersetzt das Standard-w-full
  const base = /\bw-/.test(className) ? inputCls.replace("w-full ", "") : inputCls;
  return (
    <select className={`${base} ${className}`} {...props}>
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
    <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
      {value.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
          {v}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="hover:text-indigo-900">
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm outline-none"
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
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"
            }`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function ScoreBadge({ score }) {
  if (score === null || score === undefined)
    return <span className="inline-flex h-9 w-11 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">–</span>;
  const cls =
    score >= 85
      ? "bg-emerald-100 text-emerald-700"
      : score >= 65
        ? "bg-lime-100 text-lime-700"
        : score >= 40
          ? "bg-amber-100 text-amber-700"
          : "bg-slate-100 text-slate-500";
  return <span className={`inline-flex h-9 w-11 items-center justify-center rounded-lg text-sm font-semibold ${cls}`}>{score}</span>;
}

export function ErrorBox({ children }) {
  if (!children) return null;
  return <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{children}</div>;
}
