export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white drop-shadow-sm sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-white/85">{description}</p>}
      </div>
      {actions && <div className="atmo-actions">{actions}</div>}
    </div>
  );
}
