/** Placeholder while a screen is being built. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <div className="px-5 pt-[calc(1.25rem+var(--safe-top))]">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
    </div>
  );
}
