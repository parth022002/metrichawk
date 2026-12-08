export function PageHeader({
  title,
  description,
  engineTag,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  engineTag?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-5 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-[26px] font-bold leading-8 tracking-[-0.025em] text-[#061125] sm:text-[28px]">
            {title}
          </h1>
          {engineTag && (
            <span className="inline-flex items-center rounded-md border border-[#BFDBFE] bg-[#EFF8FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0753BE]">
              {engineTag}
            </span>
          )}
        </div>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#475467]">{description}</p>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
