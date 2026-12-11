import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { Client, WEB, flush, startApp, type Harness } from './harness';
import type { GoogleClient } from '../src/auth/google';
import { GOOGLE_FLOW_COOKIE, GOOGLE_SIGNUP_COOKIE } from '../src/auth/google-auth.controller';
import { SESSION_COOKIE } from '../src/auth/tokens';

const dbUrl = inject('testDatabaseUrl');
const CLIENT_ID = 'test-client.apps.googleusercontent.com';
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

/** Plays Google's token endpoint: answers with an ID token for whoever is "signed in". */
class FakeGoogle implements GoogleClient {
  account = { sub: 'g-1', email: 'ana@gmail.com', email_verified: true };
  /** The nonce the app sent to Google, read from the browser's flow cookie. */
  nonce = '';
  codes: string[] = [];
  async exchangeCode({ code }: { code: string }): Promise<string> {
    this.codes.push(code);
    if (code === 'bad') throw new Error('invalid_grant');
    const claims = {
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      exp: Math.floor(Date.now() / 1000) + 300,
      nonce: this.nonce,
      ...this.account,
    };
    return `${b64({ alg: 'RS256' })}.${b64(claims)}.sig`;
  }
}

/** A browser that keeps every cookie and does not follow redirects. */
class Browser {
  jar = new Map<string, string>();
  constructor(private readonly baseUrl: string) {}

  async go(method: string, path: string, body?: unknown) {
    const res = await fetch(this.baseUrl + path, {
      method,
      redirect: 'manual',
      headers: {
        origin: WEB,
        ...(body !== undefined && { 'content-type': 'application/json' }),
        cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const i = pair!.indexOf('=');
      const name = pair!.slice(0, i);
      const value = decodeURIComponent(pair!.slice(i + 1));
      if (value && !/Expires=Thu, 01 Jan 1970/.test(line)) this.jar.set(name, value);
      else this.jar.delete(name);
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    return { status: res.status, location: res.headers.get('location'), body: json };
  }

  /** The session as the shared test Client, for calling the rest of the API. */
  client(baseUrl: string): Client {
    return new Client(baseUrl).useSession(this.jar.get(SESSION_COOKIE)!);
  }
}

describe.skipIf(!dbUrl)('Google sign-in (database)', () => {
  let h: Harness;
  let invite: Harness;
  let off: Harness;
  const google = new FakeGoogle();
  const config = { google: { clientId: CLIENT_ID, clientSecret: 'secret' } };

  beforeAll(async () => {
    h = await startApp(dbUrl!, { ...config, signupMode: 'open' }, undefined, undefined, google);
    invite = await startApp(
      dbUrl!,
      { ...config, signupMode: 'invite' },
      undefined,
      undefined,
      google,
    );
    off = await startApp(dbUrl!);
  });
  afterAll(async () => {
    await Promise.all([h?.close(), invite?.close(), off?.close()]);
  });
  beforeEach(async () => {
    await h.reset();
    google.account = { sub: 'g-1', email: 'ana@gmail.com', email_verified: true };
    google.codes = [];
  });

  /** Goes to Google and comes back with a code. Returns where the app sends the browser. */
  async function viaGoogle(b: Browser, startQuery = '', code = 'ok') {
    const start = await b.go('GET', `/auth/google/start${startQuery}`);
    expect(start.status).toBe(302);
    const url = new URL(start.location!);
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(`${WEB}/api/v1/auth/google/callback`);
    google.nonce = JSON.parse(b.jar.get(GOOGLE_FLOW_COOKIE)!).nonce;
    const state = url.searchParams.get('state')!;
    const back = await b.go('GET', `/auth/google/callback?state=${state}&code=${code}`);
    expect(back.status).toBe(302);
    expect(b.jar.has(GOOGLE_FLOW_COOKIE)).toBe(false);
    return back.location!;
  }

  async function signUp(harness = h, extra: Record<string, unknown> = {}) {
    const b = new Browser(harness.baseUrl);
    expect(await viaGoogle(b)).toBe(`${WEB}/signup/google`);
    const done = await b.go('POST', '/auth/google/complete', {
      username: 'Ana_TFT',
      acceptTerms: true,
      ...extra,
    });
    return { b, done };
  }

  it('says in the public config whether Google sign-in is on', async () => {
    expect((await new Client(h.baseUrl).call('GET', '/config')).body.googleSignIn).toBe(true);
    expect((await new Client(off.baseUrl).call('GET', '/config')).body.googleSignIn).toBe(false);
  });

  it('sends the browser back to sign-in when Google sign-in is off', async () => {
    const res = await new Browser(off.baseUrl).go('GET', '/auth/google/start');
    expect(res.location).toBe(`${WEB}/login?error=google_off`);
  });

  it('creates a confirmed account without a password after the player picks a username', async () => {
    const b = new Browser(h.baseUrl);
    await viaGoogle(b);
    expect(b.jar.has(SESSION_COOKIE)).toBe(false);
    expect((await b.go('GET', '/auth/google/pending')).body).toEqual({ email: 'ana@gmail.com' });

    const done = await b.go('POST', '/auth/google/complete', {
      username: 'Ana_TFT',
      acceptTerms: true,
    });
    expect(done.status).toBe(200);
    expect(b.jar.has(GOOGLE_SIGNUP_COOKIE)).toBe(false);
    const me = await b.client(h.baseUrl).call('GET', '/me');
    expect(me.body).toMatchObject({
      email: 'ana@gmail.com',
      username: 'Ana_TFT',
      emailVerified: true,
      hasPassword: false,
    });
    expect(await h.prisma.pendingExternalSignup.count()).toBe(0);
  });

  it('signs a returning Google account straight in, even after its email changed', async () => {
    await signUp();
    google.account = { ...google.account, email: 'new@gmail.com' };
    const b = new Browser(h.baseUrl);
    expect(await viaGoogle(b)).toBe(`${WEB}/profile`);
    const me = await b.client(h.baseUrl).call('GET', '/me');
    expect(me.body.username).toBe('Ana_TFT');
  });

  it('needs the terms and a free username', async () => {
    const { done } = await signUp(h, { acceptTerms: false });
    expect(done.status).toBe(400);
    await signUp();
    google.account = { sub: 'g-2', email: 'bo@gmail.com', email_verified: true };
    const second = await signUp(h, { username: 'ana_tft' });
    expect(second.done.status).toBe(409);
    expect(second.done.body.code).toBe('username_taken');
  });

  it('links Google to an email account with the same verified address and keeps its password', async () => {
    const c = new Client(h.baseUrl);
    await c.call('POST', '/auth/register', {
      email: 'ana@gmail.com',
      username: 'Ana_TFT',
      password: 'correct horse battery',
      acceptTerms: true,
    });
    await h.prisma.user.update({
      where: { email: 'ana@gmail.com' },
      data: { emailVerifiedAt: new Date() },
    });
    h.mail.outbox.length = 0;

    const b = new Browser(h.baseUrl);
    expect(await viaGoogle(b)).toBe(`${WEB}/profile`);
    await flush();
    expect(h.mail.outbox.map((m) => m.subject)).toEqual([
      'Google sign-in added to your Tacticians Arena account',
    ]);
    const login = await new Client(h.baseUrl).call('POST', '/auth/login', {
      email: 'ana@gmail.com',
      password: 'correct horse battery',
    });
    expect(login.status).toBe(200);
  });

  it('takes an unconfirmed account back from whoever opened it with someone else’s address', async () => {
    const squatter = new Client(h.baseUrl);
    await squatter.call('POST', '/auth/register', {
      email: 'ana@gmail.com',
      username: 'Squatter',
      password: 'correct horse battery',
      acceptTerms: true,
    });
    const user = await h.prisma.user.findUniqueOrThrow({ where: { email: 'ana@gmail.com' } });
    await h.prisma.session.create({
      data: { userId: user.id, tokenHash: 'x', expiresAt: new Date(Date.now() + 60_000) },
    });

    expect(await viaGoogle(new Browser(h.baseUrl))).toBe(`${WEB}/profile`);
    const after = await h.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.passwordHash).toBeNull();
    expect(after.emailVerifiedAt).not.toBeNull();
    expect(await h.prisma.session.count({ where: { tokenHash: 'x' } })).toBe(0);
  });

  it('does not link or sign up with an email Google has not verified', async () => {
    google.account = { ...google.account, email_verified: false };
    expect(await viaGoogle(new Browser(h.baseUrl))).toBe(
      `${WEB}/login?error=google_email_unverified`,
    );
  });

  it('refuses a second Google account for an account that has one', async () => {
    await signUp();
    google.account = { sub: 'g-other', email: 'ana@gmail.com', email_verified: true };
    expect(await viaGoogle(new Browser(h.baseUrl))).toBe(
      `${WEB}/login?error=google_account_mismatch`,
    );
  });

  it('refuses a callback whose state does not match this browser', async () => {
    const victim = new Browser(h.baseUrl);
    const start = await victim.go('GET', '/auth/google/start');
    const state = new URL(start.location!).searchParams.get('state');
    const attacker = new Browser(h.baseUrl);
    await attacker.go('GET', '/auth/google/start');
    const res = await attacker.go('GET', `/auth/google/callback?state=${state}&code=ok`);
    expect(res.location).toBe(`${WEB}/login?error=google_failed`);
    expect(google.codes).toEqual([]);
  });

  it('handles a player who cancels at Google, and a failed code exchange', async () => {
    const b = new Browser(h.baseUrl);
    const start = await b.go('GET', '/auth/google/start');
    const state = new URL(start.location!).searchParams.get('state');
    const res = await b.go('GET', `/auth/google/callback?state=${state}&error=access_denied`);
    expect(res.location).toBe(`${WEB}/login?error=google_cancelled`);
    expect(await viaGoogle(new Browser(h.baseUrl), '', 'bad')).toBe(
      `${WEB}/login?error=google_failed`,
    );
  });

  it('refuses to finish without a pending Google sign-up', async () => {
    const res = await new Browser(h.baseUrl).go('POST', '/auth/google/complete', {
      username: 'Ana_TFT',
      acceptTerms: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('google_signup_expired');
  });

  describe('invite-only sign-up', () => {
    async function seedInvite(code: string, maxUses = 1) {
      await invite.prisma.invite.create({ data: { code, maxUses } });
    }

    it('needs a valid invite code and uses it up', async () => {
      await seedInvite('BETA-1');
      const b = new Browser(invite.baseUrl);
      expect(await viaGoogle(b, '?invite=BETA-1')).toBe(`${WEB}/signup/google?invite=BETA-1`);
      const missing = await b.go('POST', '/auth/google/complete', {
        username: 'Ana_TFT',
        acceptTerms: true,
      });
      expect(missing.body.code).toBe('invite_required');
      const ok = await b.go('POST', '/auth/google/complete', {
        username: 'Ana_TFT',
        acceptTerms: true,
        inviteCode: 'beta-1',
      });
      expect(ok.status).toBe(200);
      const row = await invite.prisma.invite.findUniqueOrThrow({ where: { code: 'BETA-1' } });
      expect(row.usedCount).toBe(1);

      google.account = { sub: 'g-2', email: 'bo@gmail.com', email_verified: true };
      const second = await signUp(invite, { username: 'Bo_TFT', inviteCode: 'BETA-1' });
      expect(second.done.body.code).toBe('invite_used_up');
    });

    it('still lets players with an account sign in without a code', async () => {
      await seedInvite('BETA-2');
      await signUp(invite, { inviteCode: 'BETA-2' });
      expect(await viaGoogle(new Browser(invite.baseUrl))).toBe(`${WEB}/profile`);
    });
  });
});
