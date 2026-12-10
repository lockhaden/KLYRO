import type { Metadata } from 'next';
import { LogoMark } from '@/components/brand';
import { Countdown, LocalTime } from './countdown';

export const metadata: Metadata = {
  title: 'Closed beta · Tacticians Arena',
  description: 'Tacticians Arena closed beta: Saturday 16 January 2027, 19:00 Sofia time.',
};

// Edit launch details and links here. A link left as null shows as "coming soon".
// 19:00 in Sofia (EET, UTC+2 in January); shown to each visitor in their own time zone.
const BETA_NIGHT = '2027-01-16T19:00:00+02:00';
const BACKUP_DAY = 'Sunday 17 January';
const SEATS = 32;

const CHANNELS: Array<{
  name: string;
  blurb: string;
  href: string | null;
  icon: keyof typeof ICONS;
}> = [
  { name: 'Discord', blurb: 'Community, invites and event chat', href: null, icon: 'discord' },
  { name: 'X', blurb: 'Announcements and results', href: null, icon: 'x' },
  { name: 'YouTube', blurb: 'VODs, highlights and guides', href: null, icon: 'youtube' },
  { name: 'Twitch', blurb: 'Live streams', href: null, icon: 'twitch' },
  { name: 'Reddit', blurb: 'Community threads from 3 January', href: null, icon: 'reddit' },
  { name: 'Email', blurb: 'Partnerships and press', href: null, icon: 'mail' },
];

const ICONS = {
  discord:
    'M19.3 5.3A17 17 0 0 0 15 4l-.5 1a15.7 15.7 0 0 0-5 0L9 4a17 17 0 0 0-4.3 1.3C2 9.4 1.3 13.4 1.6 17.3A17 17 0 0 0 6.9 20l1.1-1.8c-.6-.2-1.2-.5-1.7-.9l.4-.3a12.2 12.2 0 0 0 10.6 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.8a17 17 0 0 0 5.3-2.7c.4-4.5-.7-8.5-3.1-12ZM8.5 15c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm7 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z',
  x: 'M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z',
  youtube:
    'M22 7.2a2.7 2.7 0 0 0-1.9-1.9C18.4 4.8 12 4.8 12 4.8s-6.4 0-8.1.5A2.7 2.7 0 0 0 2 7.2 28 28 0 0 0 1.6 12a28 28 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 8.1.5 8.1.5s6.4 0 8.1-.5a2.7 2.7 0 0 0 1.9-1.9 28 28 0 0 0 .4-4.8 28 28 0 0 0-.4-4.8ZM9.9 15V9l5.3 3-5.3 3Z',
  twitch:
    'M4.3 2 3 5.4v13.8h4.7V22h2.6l2.7-2.8h3.8l5.2-5.3V2H4.3Zm15.7 11L17 16.1h-4.8L9.6 18.7v-2.6H5.6V3.8H20V13Zm-3-6.4h-1.8v5.3H17V6.6Zm-4.8 0h-1.8v5.3h1.8V6.6Z',
  reddit:
    'M22 12.1a2.2 2.2 0 0 0-3.7-1.6 10.7 10.7 0 0 0-5.8-1.8l1-4.6 3.2.7a1.6 1.6 0 1 0 .2-1l-3.6-.8a.5.5 0 0 0-.6.4l-1.1 5.3a10.8 10.8 0 0 0-5.9 1.8A2.2 2.2 0 1 0 3.3 14a4.3 4.3 0 0 0 0 .7c0 3.6 4.1 6.4 9.2 6.4s9.2-2.9 9.2-6.4a4.3 4.3 0 0 0 0-.7 2.2 2.2 0 0 0 .3-1.9ZM7 13.7a1.6 1.6 0 1 1 1.6 1.6A1.6 1.6 0 0 1 7 13.7Zm9 4.3a5.8 5.8 0 0 1-3.6 1.1 5.8 5.8 0 0 1-3.6-1.1.4.4 0 0 1 .6-.6 5 5 0 0 0 3 .9 5 5 0 0 0 3-.9.4.4 0 1 1 .6.6Zm-.3-2.7a1.6 1.6 0 1 1 1.6-1.6 1.6 1.6 0 0 1-1.6 1.6Z',
  mail: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm9 7.4L4 7.2V17h16V7.2l-8 5.2Zm0-2.3L19.2 7H4.8L12 10.1Z',
};

const FACTS = [
  ['Game', 'Teamfight Tactics'],
  ['Seats', `${SEATS} players`],
  ['Entry', 'Invite only'],
  ['Backup date', BACKUP_DAY],
] as const;

export default function BetaPage() {
  const night = new Date(BETA_NIGHT);
  return (
    <main className="flex flex-col">
      <section className="relative overflow-hidden border-b border-border">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-48 left-1/2 h-[36rem] w-[70rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
        />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-8 px-6 py-20 text-center sm:py-28">
          <LogoMark className="size-16 drop-shadow-[0_0_24px_rgb(139_92_246_/_0.6)]" />
          <p className="eyebrow inline-flex items-center gap-2 border border-secondary/40 bg-secondary/10 px-3 py-1.5">
            <span className="live-dot text-secondary" />
            Closed beta
          </p>
          <h1 className="text-5xl leading-[0.95] font-bold sm:text-7xl">
            The arena
            <br />
            <span className="text-gradient">opens soon.</span>
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-muted">
            Tacticians Arena is a competition platform for Teamfight Tactics and League of Legends.
            Our first beta night is a {SEATS}-player TFT tournament, run end to end on the platform.
          </p>

          <div className="flex flex-col items-center gap-4">
            <p className="font-display text-sm font-semibold tracking-[0.2em] uppercase">
              <LocalTime iso={BETA_NIGHT} fallback="Saturday 16 January 2027, 19:00 Sofia time" />
            </p>
            <Countdown target={night.toISOString()} />
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <a href="#channels" className="btn-primary px-7 py-3.5">
              Get an invite
            </a>
            <a href="/" className="btn-secondary px-7 py-3.5">
              See the platform
            </a>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-16">
        <dl className="grid gap-px overflow-hidden border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1 bg-surface p-5">
              <dt className="label">{label}</dt>
              <dd className="font-display text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="channels" className="mx-auto w-full max-w-6xl scroll-mt-24 px-6 pb-8">
        <p className="eyebrow">Stay in the loop</p>
        <h2 className="mt-3 text-3xl font-bold uppercase">Find us</h2>
        <p className="mt-2 max-w-2xl text-muted">
          Invites and beta news are shared through our channels. Follow along for results and
          highlights.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CHANNELS.map((c) => {
            const body = (
              <>
                <svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-current" aria-hidden>
                  <path d={ICONS[c.icon]} />
                </svg>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-display text-lg font-semibold uppercase">{c.name}</span>
                  <span className="text-sm text-muted">{c.blurb}</span>
                </span>
                <span className="ml-auto font-display text-[11px] font-semibold tracking-widest text-muted uppercase">
                  {c.href ? '→' : 'Soon'}
                </span>
              </>
            );
            return (
              <li key={c.name}>
                {c.href ? (
                  <a
                    href={c.href}
                    target="_blank"
                    rel="noreferrer"
                    className="panel flex items-center gap-4 p-5 text-primary transition hover:border-primary/60 hover:bg-surface-elevated"
                  >
                    {body}
                  </a>
                ) : (
                  <div className="panel flex items-center gap-4 p-5 text-muted opacity-80">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
