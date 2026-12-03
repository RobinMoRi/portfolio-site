import { Plus } from "./Icons";

type RowProps = {
  period: string;
  title: string;
  subtitle?: string;
  summary?: string;
  highlight?: boolean;
  children: React.ReactNode;
};

/**
 * One line in a list that opens to show details. It uses <details>, so it
 * works with the keyboard and screen readers, and without JavaScript.
 */
export default function Row({ period, title, subtitle, summary, highlight, children }: RowProps) {
  return (
    <details className="group border-t border-line last:border-b">
      <summary className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-4 transition-colors sm:grid-cols-[7rem_1fr_auto]">
        <span className="font-mono text-xs leading-6 text-faint">
          {highlight && (
            <span className="mr-1.5 inline-block size-1.5 rounded-full bg-accent align-middle" aria-hidden="true" />
          )}
          {period}
        </span>
        <span className="col-start-1 sm:col-start-2">
          <span className="text-fg transition-colors group-hover:text-accent">{title}</span>
          {subtitle && <span className="text-muted"> · {subtitle}</span>}
          {summary && (
            <span className="mt-1 block text-sm leading-relaxed text-muted group-open:hidden">{summary}</span>
          )}
        </span>
        <span className="row-start-1 self-start pt-1 text-faint transition-transform sm:col-start-3">
          <Plus className="row-marker size-3.5 transition-transform duration-200" />
        </span>
      </summary>
      <div className="pb-6 sm:pl-[calc(7rem+1rem)]">{children}</div>
    </details>
  );
}
