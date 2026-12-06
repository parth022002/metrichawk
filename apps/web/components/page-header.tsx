export function PageHeader({
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-5 sm:flex-row sm:items-end">
      <div>
        <h1 className="text-[28px] font-bold leading-9 tracking-tight text-[#061125]">{title}</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#475467]">{description}</p>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
