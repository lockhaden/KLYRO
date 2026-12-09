export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6">
      <p className="text-sm font-medium uppercase tracking-widest text-primary">Tacticians Arena</p>
      <h1 className="text-4xl font-semibold">Compete Beyond Ranked.</h1>
      <p className="text-muted">
        Tournaments, leagues and competitive history for League of Legends and Teamfight Tactics.
        The platform is under construction.
      </p>
      <div className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
        Next up: accounts, profiles and the TFT competition engine.
      </div>
    </main>
  );
}
