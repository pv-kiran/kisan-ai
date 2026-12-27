const features = [
  {
    name: "AI Assistant",
    description: "Ask about schemes in English, Malayalam or Hindi and see the sources behind each answer.",
  },
  {
    name: "Scheme Explorer",
    description: "Browse Central and Kerala schemes with their source and revision date.",
  },
  {
    name: "Eligibility Checker",
    description: "Check potential eligibility against published rules and see why.",
  },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-20">
      <header className="flex flex-col gap-3">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Kisan AI</h1>
        <p className="max-w-2xl text-lg text-neutral-600 dark:text-neutral-400">
          A multilingual assistant that will help Indian farmers discover, understand and compare
          government agricultural schemes.
        </p>
      </header>

      <section aria-labelledby="features-heading" className="flex flex-col gap-4">
        <h2 id="features-heading" className="text-xl font-semibold">
          Planned features
        </h2>
        <ul className="grid gap-4 sm:grid-cols-3">
          {features.map((feature) => (
            <li
              key={feature.name}
              className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"
            >
              <h3 className="font-semibold">{feature.name}</h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">{feature.description}</p>
              <p className="mt-auto text-sm font-medium text-amber-700 dark:text-amber-400">
                Not available yet
              </p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-neutral-200 pt-6 text-sm text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
        <p>
          Kisan AI is not an official government service. It does not guarantee eligibility, approve
          benefits or submit applications. Always confirm with the official source or the relevant
          government office.
        </p>
      </footer>
    </main>
  );
}
