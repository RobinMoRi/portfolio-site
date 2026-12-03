type SectionProps = {
  id: string;
  title: string;
  children: React.ReactNode;
};

/** A page section with a small mono label as its heading. */
export default function Section({ id, title, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-20 scroll-mt-16">
      <h2
        id={`${id}-title`}
        className="mb-6 font-mono text-xs tracking-[0.16em] text-faint uppercase"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}
