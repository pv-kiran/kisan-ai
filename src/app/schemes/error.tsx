"use client";

// Error boundaries must be Client Components. The error itself is not shown to users.
export default function SchemesError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex max-w-4xl flex-col items-start gap-4 px-4 py-12 sm:px-6 sm:py-20">
      <p role="alert">Something went wrong while showing this page.</p>
      <button type="button" onClick={() => retry()} className="rounded-md border px-4 py-2">
        Try again
      </button>
    </main>
  );
}
