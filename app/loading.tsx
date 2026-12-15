export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl p-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="mb-6 h-8 w-64 animate-pulse rounded bg-line/70" />
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-line/60" />
        ))}
      </div>
    </div>
  );
}
