export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col justify-center gap-6 px-6 py-24">
      <p className="text-sm font-medium uppercase tracking-widest text-primary">Tacticians Arena</p>
      <h1 className="text-4xl font-semibold">Compete Beyond Ranked.</h1>
      <p className="text-muted">
        Tournaments, leagues and competitive history for League of Legends and Teamfight Tactics.
        TFT Solo tournaments are open now; more is on the way.
      </p>
      <div className="flex flex-wrap gap-3">
        <a href="/tournaments" className="rounded-md bg-primary px-4 py-2 font-medium text-white">
          Browse tournaments
        </a>
        <a
          href="/signup"
          className="rounded-md border border-border bg-surface px-4 py-2 font-medium"
        >
          Create an account
        </a>
      </div>
    </main>
  );
}
