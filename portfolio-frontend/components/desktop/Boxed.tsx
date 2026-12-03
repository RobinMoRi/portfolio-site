// libadwaita's "boxed list": a rounded card of rows, used across the apps.

export function BoxedList({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div>
      {label && <h3 className="mb-2 px-1 text-[13px] font-bold text-fg">{label}</h3>}
      <ul className="divide-y divide-line overflow-hidden rounded-xl bg-card">{children}</ul>
    </div>
  );
}

type RowProps = {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Shown at the start of the row, such as a symbolic icon. */
  prefix?: React.ReactNode;
  /** Shown at the end of the row, such as an arrow or a button. */
  suffix?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
};

export function BoxedRow({ title, subtitle, prefix, suffix, href, onClick, selected }: RowProps) {
  const body = (
    <>
      {prefix && <span className="flex shrink-0 text-fg/80">{prefix}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm break-words">{title}</span>
        {subtitle && <span className="line-clamp-2 text-xs break-words text-muted">{subtitle}</span>}
      </span>
      {suffix && <span className="shrink-0 text-muted">{suffix}</span>}
    </>
  );
  const className = `flex min-h-[50px] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors ${
    selected ? "bg-white/10" : ""
  } ${href || onClick ? "hover:bg-white/5 active:bg-white/10" : ""}`;

  return (
    <li>
      {href ? (
        <a href={href} target={href.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer" className={className}>
          {body}
        </a>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={className} aria-current={selected || undefined}>
          {body}
        </button>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}

export function Chevron() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
      <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ExternalArrow() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
      <path d="M5 11 11 5M6 5h5v5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
