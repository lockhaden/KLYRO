import { HomeActions, NextEvents } from '@/components/home-actions';

const STEPS = [
  ['01', 'Link your Riot ID', 'Add the account you play on and confirm it from your profile.'],
  ['02', 'Register and check in', 'Sign up for an event, then check in shortly before it starts.'],
  ['03', 'Play your lobbies', 'Lobbies are seeded for you. The lobby leader opens the game.'],
  ['04', 'Climb the standings', 'Results are verified and every change is logged.'],
] as const;

const FEATURES = [
  [
    'Real formats',
    'Top 4 cut brackets and multi-stage points events, run the way TFT players expect.',
  ],
  [
    'Verified results',
    'Placements come from Riot match history or the organizer, with a full audit trail.',
  ],
  [
    'Competition points',
    'Points count for one event only. They are not a skill rating and never replace ranked.',
  ],
] as const;

export default function HomePage() {
  return (
    <main className="flex flex-col">
      <section className="relative overflow-hidden border-b border-border">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 left-1/2 h-[32rem] w-[64rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-[1.15fr_1fr] lg:py-28">
          <div className="flex flex-col gap-7">
            <p className="eyebrow flex items-center gap-3">
              <span className="h-px w-10 bg-secondary" />
              Teamfight Tactics · League of Legends
            </p>
            <h1 className="text-5xl leading-[0.95] font-bold sm:text-6xl lg:text-7xl">
              Compete
              <br />
              <span className="text-gradient">Beyond Ranked.</span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted">
              Tournaments, leagues and competitive history for League of Legends and Teamfight
              Tactics. TFT Solo tournaments are open now; more is on the way.
            </p>
            <HomeActions />
          </div>
          <NextEvents />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-3 text-3xl font-bold uppercase">From sign-up to standings</h2>
        <ol className="mt-10 grid gap-px overflow-hidden border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([n, title, body]) => (
            <li key={n} className="flex flex-col gap-3 bg-surface p-6">
              <span className="font-mono text-sm text-primary">{n}</span>
              <h3 className="text-lg font-semibold uppercase">{title}</h3>
              <p className="text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-4 px-6 pb-8 md:grid-cols-3">
        {FEATURES.map(([title, body]) => (
          <div key={title} className="panel flex flex-col gap-2 p-6">
            <h3 className="font-semibold tracking-wide uppercase">{title}</h3>
            <p className="text-sm leading-relaxed text-muted">{body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
