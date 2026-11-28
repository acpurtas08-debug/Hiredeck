import { Button } from "./ui/button.jsx";

// Seitenkopf im Hybrid-Stil: Titel 30px/700, optional Untertitel und Aktionen rechts
export default function PageHeader({ title, subtitle, eyebrow, children }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="label-caps">{eyebrow}</div>}
        <h1 className="mt-1.5 text-[30px] leading-tight font-bold tracking-[-0.02em] text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

/** Leerer Zustand: kurzer Satz plus Button. */
export function EmptyState({ icon: Icon, title, text, action, onAction }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line bg-card px-6 py-14 text-center">
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Icon size={22} />
        </div>
      )}
      <h3 className="font-semibold text-ink">{title}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-muted">{text}</p>}
      {action && (
        <Button className="mt-5" onClick={onAction}>
          {action}
        </Button>
      )}
    </div>
  );
}

export function Placeholder({ text }) {
  return <EmptyState title={text} />;
}
