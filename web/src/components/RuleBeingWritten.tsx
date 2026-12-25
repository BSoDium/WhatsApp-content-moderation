const LINES = [
  { width: '92%', delay: '0s' },
  { width: '64%', delay: '0.35s' },
];

/** Stands where the rule will be while the model writes it. There is no telling how far it is, so nothing here looks like a percentage. */
export function RuleBeingWritten() {
  return (
    <div aria-hidden="true" className="flex h-16 flex-col justify-center gap-2.5 rounded-xl border border-border bg-background px-3">
      {LINES.map(({ width, delay }) => (
        <span key={width} style={{ width, animationDelay: delay }} className="h-2 animate-[write-line_2.6s_cubic-bezier(0.45,0,0.2,1)_infinite_backwards] rounded-full bg-foreground/15" />
      ))}
    </div>
  );
}
