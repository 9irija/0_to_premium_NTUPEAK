import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex max-w-md flex-col items-center gap-3 p-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm text-ink-muted">It may have moved, or you may not have access to it.</p>
      <Link className="text-brand-600 underline" href="/">
        Go to your dashboard
      </Link>
    </main>
  );
}
