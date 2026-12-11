export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6">
      <p className="text-sm uppercase tracking-wide text-slate-400">Multi-tenant QA</p>
      <h1 className="mt-3 text-4xl font-semibold">QA Platform</h1>
      <p className="mt-4 text-lg text-slate-300">
        Test repository, runs, and evidence for every tenant, isolated at the database.
      </p>
    </main>
  );
}
