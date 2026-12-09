export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6">
      <p className="text-sm font-medium uppercase tracking-widest text-primary">Tacticians Arena</p>
      <h1 className="text-4xl font-semibold">Compete Beyond Ranked.</h1>
      <p className="text-muted">
        Tournaments, leagues and competitive history for League of Legends and Teamfight Tactics.
        The platform is under construction.
      </p>
      <div className="flex gap-3">
        <a href="/signup" className="rounded-md bg-primary px-4 py-2 font-medium text-white">
          Create an account
        </a>
        <a
          href="/login"
          className="rounded-md border border-border bg-surface px-4 py-2 font-medium"
        >
          Sign in
        </a>
      </div>
    </main>
  );
}
