'use client';

import { RIOT_PLATFORMS, profileIconUrl } from '@tacticians-arena/contracts/constants';
import { type ErrorResponse, type MeResponse } from '@tacticians-arena/contracts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Field, FormError, Notice, formValues } from '@/components/form';
import { api } from '@/lib/api';

type Status = { error: ErrorResponse | null; notice: string | null; pending: boolean };
const idle: Status = { error: null, notice: null, pending: false };

/** One form section with its own pending, error and success state. */
function useAction() {
  const [status, setStatus] = useState<Status>(idle);
  async function run<T>(call: () => ReturnType<typeof api<T>>, notice: string): Promise<T | null> {
    setStatus({ ...idle, pending: true });
    const res = await call();
    if (res.ok) {
      setStatus({ ...idle, notice });
      return res.data;
    }
    if (res.error.statusCode === 401) window.location.assign('/login');
    setStatus({ ...idle, error: res.error });
    return null;
  }
  return { status, run };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 panel p-5">
      <h2 className="text-base font-bold tracking-wider uppercase">{title}</h2>
      {children}
    </section>
  );
}

function StatusLine({ status }: { status: Status }) {
  return (
    <>
      <FormError error={status.error} />
      {status.notice && <Notice>{status.notice}</Notice>}
    </>
  );
}

export default function ProfilePage() {
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    void api<MeResponse>('GET', '/me').then((res) => {
      if (res.ok) setMe(res.data);
      else window.location.assign('/login');
    });
  }, []);

  if (!me) {
    return <main className="mx-auto max-w-2xl px-6 py-12 text-muted">Loading…</main>;
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
      <header className="flex items-center justify-between">
        <div>
          <p className="eyebrow">Player profile</p>
          <h1 className="text-4xl font-bold">{me.username}</h1>
          <p className="text-sm text-muted">
            {me.roles.map((r) => r.charAt(0) + r.slice(1).toLowerCase()).join(' · ')}
          </p>
        </div>
        <SignOut />
      </header>
      {!me.emailVerified && <VerifyBanner email={me.email} />}
      <ProfileForm me={me} onSaved={setMe} />
      <RiotAccountForm me={me} onSaved={setMe} />
      <Organizer me={me} />
      {me.hasPassword && <ChangePassword />}
      <DeleteAccount hasPassword={me.hasPassword} />
    </main>
  );
}

function SignOut() {
  const { status, run } = useAction();
  return (
    <Button
      type="button"
      variant="secondary"
      pending={status.pending}
      onClick={async () => {
        if ((await run(() => api('POST', '/auth/logout'), '')) !== null)
          window.location.assign('/login');
      }}
    >
      Sign out
    </Button>
  );
}

function VerifyBanner({ email }: { email: string }) {
  const { status, run } = useAction();
  return (
    <div className="flex flex-col gap-3 border border-warning/50 bg-warning/10 p-4 text-sm">
      <p>
        Confirm <strong>{email}</strong> to register for tournaments. Check your inbox for the link.
      </p>
      <div>
        <Button
          type="button"
          variant="secondary"
          pending={status.pending}
          onClick={() =>
            run(() => api('POST', '/auth/resend-verification'), 'A new link is on its way.')
          }
        >
          Send a new link
        </Button>
      </div>
      <StatusLine status={status} />
    </div>
  );
}

function ProfileForm({ me, onSaved }: { me: MeResponse; onSaved: (me: MeResponse) => void }) {
  const { status, run } = useAction();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = formValues(event.currentTarget);
    const saved = await run(
      () =>
        api<MeResponse>('PATCH', '/me', {
          username: v.username,
          country: v.country ? v.country : null,
          bio: v.bio ? v.bio : null,
        }),
      'Profile saved.',
    );
    if (saved) onSaved(saved);
  }
  return (
    <Section title="Profile">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="Username" name="username" defaultValue={me.username} error={status.error} />
        <Field
          label="Country"
          name="country"
          defaultValue={me.country ?? ''}
          maxLength={2}
          hint="Two-letter code, for example BG."
          error={status.error}
        />
        <Field
          label="Bio"
          name="bio"
          defaultValue={me.bio ?? ''}
          maxLength={280}
          error={status.error}
        />
        <StatusLine status={status} />
        <div>
          <Button pending={status.pending}>Save profile</Button>
        </div>
      </form>
    </Section>
  );
}

function RiotAccountForm({ me, onSaved }: { me: MeResponse; onSaved: (me: MeResponse) => void }) {
  const { status, run } = useAction();
  const riot = me.riotAccount;
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await run(
      () => api<MeResponse>('PUT', '/me/riot-account', formValues(event.currentTarget)),
      'Riot ID saved.',
    );
    if (saved) onSaved(saved);
  }
  return (
    <Section title="Riot ID">
      <p className="text-sm text-muted">
        The account you play tournament games on. Organizers use it to find you in lobbies and match
        results.{' '}
        {riot?.verified && (
          <span className="text-success">
            Confirmed{riot.verificationMethod === 'ADMIN' ? ' by an admin' : ''}.
          </span>
        )}
      </p>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Field
            label="Game name"
            name="gameName"
            defaultValue={riot?.gameName ?? ''}
            error={status.error}
          />
          <Field
            label="Tag"
            name="tagLine"
            defaultValue={riot?.tagLine ?? ''}
            placeholder="EUW"
            size={6}
            error={status.error}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="label">Server</span>
          <select
            name="platform"
            defaultValue={riot?.platform ?? ''}
            className="border border-border bg-background/70 px-3 py-2.5 text-base outline-none focus:border-primary"
          >
            <option value="" disabled>
              Pick a server
            </option>
            {RIOT_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          {status.error?.fieldErrors?.platform && (
            <span className="text-warning">Pick a server.</span>
          )}
        </label>
        <StatusLine status={status} />
        <div className="flex gap-3">
          <Button pending={status.pending}>Save Riot ID</Button>
          {riot && (
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                const saved = await run(
                  () => api<MeResponse>('DELETE', '/me/riot-account'),
                  'Riot ID removed.',
                );
                if (saved) onSaved(saved);
              }}
            >
              Remove
            </Button>
          )}
        </div>
      </form>
      {riot && !riot.verified && <RiotIconCheck me={me} onSaved={onSaved} />}
    </Section>
  );
}

/** Latest Data Dragon version, for icon images. Falls back to a known one. */
function useDdragonVersion(): string {
  const [version, setVersion] = useState('15.24.1');
  useEffect(() => {
    fetch('https://ddragon.leagueoflegends.com/api/versions.json')
      .then((r) => r.json() as Promise<string[]>)
      .then((versions) => versions[0] && setVersion(versions[0]))
      .catch(() => undefined);
  }, []);
  return version;
}

function useSecondsLeft(until: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000)) : 0;
}

function RiotIconCheck({ me, onSaved }: { me: MeResponse; onSaved: (me: MeResponse) => void }) {
  const { status, run } = useAction();
  const version = useDdragonVersion();
  const check = me.riotAccount?.pendingCheck ?? null;
  const secondsLeft = useSecondsLeft(check?.expiresAt);
  const active = check !== null && secondsLeft > 0;

  async function start() {
    const saved = await run(() => api<MeResponse>('POST', '/me/riot-account/check'), '');
    if (saved) onSaved(saved);
  }
  async function confirm() {
    const saved = await run(
      () => api<MeResponse>('POST', '/me/riot-account/check/confirm'),
      'Riot ID confirmed. You can switch back to your usual icon.',
    );
    if (saved) onSaved(saved);
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="font-semibold">Confirm it is yours</h3>
      {active ? (
        <>
          <div className="flex items-center gap-4">
            <img
              src={profileIconUrl(check.iconId, version)}
              alt={`Profile icon ${check.iconId}`}
              width={72}
              height={72}
              className="border border-border"
            />
            <ol className="list-decimal pl-5 text-sm text-muted">
              <li>Open the League of Legends or TFT client.</li>
              <li>Set your profile icon to this one (icon {check.iconId}).</li>
              <li>Come back and press the button below.</li>
            </ol>
          </div>
          <p className="text-sm text-muted">
            Time left: {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}.
            Riot can take a minute to show the change.
          </p>
          <StatusLine status={status} />
          <div className="flex gap-3">
            <Button type="button" pending={status.pending} onClick={confirm}>
              I changed my icon
            </Button>
            <Button type="button" variant="secondary" onClick={start}>
              Pick another icon
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            We pick a starter icon that every account has. You set it as your profile icon in the
            game client for a moment, and we check it with Riot. You can switch back afterwards.
          </p>
          <StatusLine status={status} />
          <div>
            <Button type="button" pending={status.pending} onClick={start}>
              {check ? 'Start a new check' : 'Start the check'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Self-serve organizer sign-up is paused: only admins run tournaments for now. */
function Organizer({ me }: { me: MeResponse }) {
  return (
    <Section title="Host tournaments">
      {me.roles.includes('ADMIN') ? (
        <p className="text-sm text-muted">
          As an admin you can create and run tournaments from the{' '}
          <a href="/tournaments" className="text-primary">
            Tournaments
          </a>{' '}
          page.
        </p>
      ) : (
        <p className="text-sm text-muted">
          Hosting is limited to the Tacticians Arena team for now. Organizer accounts open later.
        </p>
      )}
    </Section>
  );
}

function ChangePassword() {
  const { status, run } = useAction();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const ok = await run(
      () => api('POST', '/auth/change-password', formValues(form)),
      'Password changed. Other devices are signed out.',
    );
    if (ok) form.reset();
  }
  return (
    <Section title="Password">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          error={status.error}
        />
        <Field
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          error={status.error}
        />
        <StatusLine status={status} />
        <div>
          <Button pending={status.pending}>Change password</Button>
        </div>
      </form>
    </Section>
  );
}

function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const { status, run } = useAction();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await run(() => api('DELETE', '/me', formValues(event.currentTarget)), '');
    if (ok) window.location.assign('/');
  }
  return (
    <Section title="Delete account">
      <p className="text-sm text-muted">Deletes your account, Riot ID and sessions for good.</p>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {hasPassword && (
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            error={status.error}
          />
        )}
        <FormError error={status.error} />
        <div>
          <Button variant="danger" pending={status.pending}>
            Delete my account
          </Button>
        </div>
      </form>
    </Section>
  );
}
