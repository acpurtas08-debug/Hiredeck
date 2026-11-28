export default function PageHeader({ title, subtitle, children }) {
  return (
    <header className="flex items-end justify-between border-b border-slate-200 bg-white px-8 py-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export function Placeholder({ text }) {
  return (
    <div className="m-8 rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
      {text}
    </div>
  );
}
