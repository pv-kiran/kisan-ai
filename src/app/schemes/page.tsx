import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import { Disclaimer } from "@/components/disclaimer";
import { listPublishedSchemes, type Scheme } from "@/features/schemes/data/scheme-repository";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Sample schemes | Kisan AI",
};

const jurisdictionLabels: Record<Scheme["jurisdiction"], string> = {
  central: "Central",
  kerala: "Kerala",
};

export default async function SchemesPage() {
  // Render for each request, never at build time, so the list is not cached.
  await connection();
  const result = await listPublishedSchemes(await createClient());

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-20">
      <header className="flex flex-col gap-3">
        <Link href="/" className="w-fit text-sm underline underline-offset-4">
          Back to home
        </Link>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Sample schemes</h1>
        <p className="rounded-lg border border-amber-600 p-4 text-sm font-medium text-amber-800 dark:text-amber-300">
          Synthetic development data. Every record on this page is fictional and describes no real
          government scheme.
        </p>
      </header>

      <SchemeList result={result} />

      <Disclaimer />
    </main>
  );
}

function SchemeList({ result }: { result: Awaited<ReturnType<typeof listPublishedSchemes>> }) {
  if (result.status === "error") {
    return <p role="alert">The schemes could not be loaded. Please try again later.</p>;
  }
  if (result.schemes.length === 0) {
    return <p>No schemes are published yet.</p>;
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {result.schemes.map((scheme) => (
        <li
          key={scheme.id}
          className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"
        >
          <p className="text-xs font-medium tracking-wide text-neutral-500 uppercase">
            {jurisdictionLabels[scheme.jurisdiction]}
          </p>
          <h2 className="font-semibold">{scheme.name}</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{scheme.description}</p>
          <p className="mt-auto text-xs text-neutral-500">{scheme.code}</p>
        </li>
      ))}
    </ul>
  );
}
