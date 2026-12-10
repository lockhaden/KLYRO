import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { errorResponseSchema, meResponseSchema } from '@tacticians-arena/contracts';
import { Client, flush, startApp, tokenFromMail, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');
const PASSWORD = 'correct horse battery';

describe.skipIf(!dbUrl)('accounts (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!);
  });
  afterAll(async () => {
    await h?.close();
  });
  beforeEach(async () => {
    await h.reset();
  });

  const client = () => new Client(h.baseUrl);

  async function register(email = 'ana@example.com', username = 'Ana_TFT', c = client()) {
    const res = await c.call('POST', '/auth/register', {
      email,
      username,
      password: PASSWORD,
      acceptTerms: true,
    });
    await flush();
    return res;
  }

  async function verifyFromMail(email = 'ana@example.com') {
    const token = tokenFromMail(h.mail, email.toLowerCase(), '/verify-email');
    expect((await client().call('POST', '/auth/verify-email', { token })).status).toBe(200);
  }

  /**
   * A signed-in client. With verified = false it stands for a session that
   * started before sign-in required a verified email: unverified accounts
   * can't sign in any more, so the flag is cleared after signing in.
   */
  async function signedIn(email = 'ana@example.com', username = 'Ana_TFT', verified = true) {
    await register(email, username);
    await verifyFromMail(email);
    const c = client();
    const login = await c.call('POST', '/auth/login', { email, password: PASSWORD });
    expect(login.status).toBe(200);
    if (!verified) {
      await h.prisma.user.update({
        where: { email: email.toLowerCase() },
        data: { emailVerifiedAt: null },
      });
    }
    return c;
  }

  describe('sign-up', () => {
    it('creates an unverified player and emails a verification link', async () => {
      const res = await register('  Ana@Example.COM ');
      expect(res.status).toBe(202);
      expect(res.setCookie).toBeNull();
      const user = await h.prisma.user.findUniqueOrThrow({ where: { email: 'ana@example.com' } });
      expect(user.roles).toEqual(['PLAYER']);
      expect(user.emailVerifiedAt).toBeNull();
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(user.termsAcceptedAt).toBeInstanceOf(Date);
      expect(h.mail.outbox).toHaveLength(1);
      expect(h.mail.outbox[0]!.text).toContain('http://localhost:3000/verify-email?token=');
    });

    it('gives the same answer for a registered email and tells the owner by email', async () => {
      await register('ana@example.com', 'Ana_TFT');
      const again = await register('ANA@example.com', 'SomeoneElse');
      expect(again.status).toBe(202);
      expect(await h.prisma.user.count()).toBe(1);
      expect(h.mail.outbox.at(-1)!.subject).toBe('You already have a Tacticians Arena account');
    });

    it('refuses a username that differs only in case', async () => {
      await register('ana@example.com', 'Ana_TFT');
      const res = await register('bob@example.com', 'ana_tft');
      expect(res.status).toBe(409);
      expect(errorResponseSchema.parse(res.body).fieldErrors?.username).toBeDefined();
    });

    it('validates input and requires the terms', async () => {
      const res = await client().call('POST', '/auth/register', {
        email: 'not-an-email',
        username: 'admin',
        password: 'short',
        acceptTerms: false,
      });
      expect(res.status).toBe(400);
      const body = errorResponseSchema.parse(res.body);
      expect(Object.keys(body.fieldErrors ?? {}).sort()).toEqual([
        'acceptTerms',
        'email',
        'password',
        'username',
      ]);
    });
  });

  describe('sessions', () => {
    it('logs in with an httpOnly cookie and shows the profile', async () => {
      await register();
      await verifyFromMail();
      const c = client();
      const login = await c.call('POST', '/auth/login', {
        email: 'ANA@example.com',
        password: PASSWORD,
      });
      expect(login.status).toBe(200);
      expect(login.setCookie).toMatch(/^ta_session=[A-Za-z0-9_-]{43};/);
      expect(login.setCookie).toMatch(/HttpOnly/);
      expect(login.setCookie).toMatch(/SameSite=Lax/);
      const me = await c.call('GET', '/me');
      expect(me.status).toBe(200);
      expect(meResponseSchema.parse(me.body)).toMatchObject({
        email: 'ana@example.com',
        username: 'Ana_TFT',
        emailVerified: true,
        roles: ['PLAYER'],
        riotAccount: null,
        hasPassword: true,
      });
    });

    it('stores only a hash of the session token', async () => {
      await register();
      await verifyFromMail();
      const c = client();
      const login = await c.call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: PASSWORD,
      });
      const token = login.setCookie!.split(';')[0]!.split('=')[1]!;
      const session = await h.prisma.session.findFirstOrThrow();
      expect(session.tokenHash).not.toContain(token);
      expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('gives one error for a wrong password and an unknown email', async () => {
      await register();
      const wrong = await client().call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: 'wrong password!',
      });
      const unknown = await client().call('POST', '/auth/login', {
        email: 'nobody@example.com',
        password: PASSWORD,
      });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body).toEqual(unknown.body);
    });

    it('logs out and the old cookie stops working', async () => {
      const c = await signedIn();
      expect((await c.call('POST', '/auth/logout')).status).toBe(200);
      expect(c.hasSession).toBe(false);
      expect((await c.call('GET', '/me')).status).toBe(401);
      expect(await h.prisma.session.count()).toBe(0);
    });

    it('refuses an expired session and deletes it', async () => {
      const c = await signedIn();
      await h.prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await c.call('GET', '/me')).status).toBe(401);
      expect(await h.prisma.session.count()).toBe(0);
    });

    it('refuses state changes from another origin', async () => {
      const c = await signedIn();
      const evil = await c.call('POST', '/auth/logout', undefined, {
        origin: 'https://evil.example',
      });
      expect(evil.status).toBe(403);
      expect(evil.body.code).toBe('bad_origin');
      expect((await c.call('GET', '/me')).status).toBe(200);
    });
  });

  describe('email verification', () => {
    it('verifies once; the link cannot be reused', async () => {
      await register();
      const token = tokenFromMail(h.mail, 'ana@example.com', '/verify-email');
      expect((await client().call('POST', '/auth/verify-email', { token })).status).toBe(200);
      const user = await h.prisma.user.findFirstOrThrow();
      expect(user.emailVerifiedAt).not.toBeNull();
      const again = await client().call('POST', '/auth/verify-email', { token });
      expect(again.status).toBe(400);
      expect(again.body.code).toBe('invalid_link');
    });

    it('refuses an expired link', async () => {
      await register();
      const token = tokenFromMail(h.mail, 'ana@example.com', '/verify-email');
      await h.prisma.emailVerificationToken.updateMany({
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      expect((await client().call('POST', '/auth/verify-email', { token })).status).toBe(400);
    });

    it('refuses a link sent to an address the account no longer uses', async () => {
      await register();
      const token = tokenFromMail(h.mail, 'ana@example.com', '/verify-email');
      await h.prisma.user.updateMany({ data: { email: 'new@example.com' } });
      expect((await client().call('POST', '/auth/verify-email', { token })).status).toBe(400);
    });

    it('refuses to sign in an unverified account and emails a new link', async () => {
      await register();
      // Pretend the sign-up email went out two minutes ago, so it isn't recent.
      await h.prisma.emailVerificationToken.updateMany({
        data: { createdAt: new Date(Date.now() - 2 * 60_000) },
      });
      const before = h.mail.outbox.length;
      const c = client();
      const login = await c.call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: PASSWORD,
      });
      expect(login.status).toBe(403);
      expect(errorResponseSchema.parse(login.body).code).toBe('email_not_verified');
      expect(login.setCookie).toBeNull();
      expect(c.hasSession).toBe(false);
      expect(await h.prisma.session.count()).toBe(0);
      await flush();
      expect(h.mail.outbox.length).toBe(before + 1);

      await verifyFromMail();
      const again = await c.call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: PASSWORD,
      });
      expect(again.status).toBe(200);
      expect((await c.call('GET', '/me')).body.emailVerified).toBe(true);
    });

    it('sends at most one new link a minute from blocked sign-ins', async () => {
      await register();
      const before = h.mail.outbox.length;
      for (let i = 0; i < 3; i++) {
        const res = await client().call('POST', '/auth/login', {
          email: 'ana@example.com',
          password: PASSWORD,
        });
        expect(res.status).toBe(403);
      }
      await flush();
      // The sign-up email went out moments ago, so no new one yet.
      expect(h.mail.outbox.length).toBe(before);
    });

    it('answers a wrong password on an unverified account like any wrong password', async () => {
      await register();
      const before = h.mail.outbox.length;
      const res = await client().call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: 'wrong password!',
      });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('invalid_credentials');
      await flush();
      expect(h.mail.outbox.length).toBe(before);
    });

    it('resends a link to a signed-in unverified user', async () => {
      const c = await signedIn('ana@example.com', 'Ana_TFT', false);
      const before = h.mail.outbox.length;
      expect((await c.call('POST', '/auth/resend-verification')).status).toBe(200);
      await flush();
      expect(h.mail.outbox.length).toBe(before + 1);
    });
  });

  describe('password reset', () => {
    it('answers the same for unknown emails and sends nothing', async () => {
      const res = await client().call('POST', '/auth/forgot-password', {
        email: 'nobody@example.com',
      });
      await flush();
      expect(res.status).toBe(200);
      expect(h.mail.outbox).toHaveLength(0);
    });

    it('resets the password, signs out everywhere and verifies the email', async () => {
      const c = await signedIn('ana@example.com', 'Ana_TFT', false);
      await client().call('POST', '/auth/forgot-password', { email: 'ana@example.com' });
      await flush();
      const token = tokenFromMail(h.mail, 'ana@example.com', '/reset-password');
      const reset = await client().call('POST', '/auth/reset-password', {
        token,
        password: 'a brand new password',
      });
      expect(reset.status).toBe(200);
      expect((await c.call('GET', '/me')).status).toBe(401);
      const user = await h.prisma.user.findFirstOrThrow();
      expect(user.emailVerifiedAt).not.toBeNull();
      const oldLogin = await client().call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: PASSWORD,
      });
      expect(oldLogin.status).toBe(401);
      const newLogin = await client().call('POST', '/auth/login', {
        email: 'ana@example.com',
        password: 'a brand new password',
      });
      expect(newLogin.status).toBe(200);
      const reuse = await client().call('POST', '/auth/reset-password', {
        token,
        password: 'yet another password',
      });
      expect(reuse.status).toBe(400);
    });

    it('refuses an expired reset link', async () => {
      await register();
      await client().call('POST', '/auth/forgot-password', { email: 'ana@example.com' });
      await flush();
      const token = tokenFromMail(h.mail, 'ana@example.com', '/reset-password');
      await h.prisma.passwordResetToken.updateMany({
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const res = await client().call('POST', '/auth/reset-password', {
        token,
        password: 'a brand new password',
      });
      expect(res.status).toBe(400);
    });

    it('changing the password keeps this session and ends the others', async () => {
      const a = await signedIn();
      const b = client();
      await b.call('POST', '/auth/login', { email: 'ana@example.com', password: PASSWORD });
      const wrong = await a.call('POST', '/auth/change-password', {
        currentPassword: 'nope',
        newPassword: 'a brand new password',
      });
      expect(wrong.status).toBe(400);
      const ok = await a.call('POST', '/auth/change-password', {
        currentPassword: PASSWORD,
        newPassword: 'a brand new password',
      });
      expect(ok.status).toBe(200);
      expect((await a.call('GET', '/me')).status).toBe(200);
      expect((await b.call('GET', '/me')).status).toBe(401);
    });
  });

  describe('profile', () => {
    it('updates username, country and bio', async () => {
      const c = await signedIn();
      const res = await c.call('PATCH', '/me', { username: 'AnaPlays', country: 'bg', bio: 'hi' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ username: 'AnaPlays', country: 'BG', bio: 'hi' });
      const cleared = await c.call('PATCH', '/me', { country: null, bio: '' });
      expect(cleared.body).toMatchObject({ country: null, bio: null });
    });

    it('refuses a username someone else has', async () => {
      await signedIn('bob@example.com', 'Bob');
      const c = await signedIn();
      const res = await c.call('PATCH', '/me', { username: 'BOB' });
      expect(res.status).toBe(409);
    });

    it('needs a verified email to become an organizer', async () => {
      const c = await signedIn('ana@example.com', 'Ana_TFT', false);
      const refused = await c.call('POST', '/me/organizer');
      expect(refused.status).toBe(403);
      expect(refused.body.code).toBe('email_not_verified');
      await c.call('POST', '/auth/resend-verification');
      await flush();
      const token = tokenFromMail(h.mail, 'ana@example.com', '/verify-email');
      await client().call('POST', '/auth/verify-email', { token });
      const ok = await c.call('POST', '/me/organizer');
      expect(ok.status).toBe(200);
      expect(ok.body.roles).toEqual(['PLAYER', 'ORGANIZER']);
      const twice = await c.call('POST', '/me/organizer');
      expect(twice.body.roles).toEqual(['PLAYER', 'ORGANIZER']);
    });

    it('deletes the account after a password check', async () => {
      const c = await signedIn();
      await c.call('PUT', '/me/riot-account', {
        gameName: 'Ana',
        tagLine: 'EUW',
        platform: 'EUW1',
      });
      expect((await c.call('DELETE', '/me', { password: 'wrong' })).status).toBe(400);
      expect((await c.call('DELETE', '/me', { password: PASSWORD })).status).toBe(200);
      expect(await h.prisma.user.count()).toBe(0);
      expect(await h.prisma.riotAccount.count()).toBe(0);
      expect(await h.prisma.session.count()).toBe(0);
    });
  });

  describe('Riot ID', () => {
    it('saves an unverified Riot ID and platform', async () => {
      const c = await signedIn();
      const res = await c.call('PUT', '/me/riot-account', {
        gameName: ' Ana Plays ',
        tagLine: '#EUW',
        platform: 'EUW1',
      });
      expect(res.status).toBe(200);
      expect(res.body.riotAccount).toEqual({
        gameName: 'Ana Plays',
        tagLine: 'EUW',
        platform: 'EUW1',
        verified: false,
        verificationMethod: null,
        pendingCheck: null,
      });
    });

    it('rejects unknown platforms and bad tag lines', async () => {
      const c = await signedIn();
      const res = await c.call('PUT', '/me/riot-account', {
        gameName: 'Ana',
        tagLine: 'E!',
        platform: 'MOON1',
      });
      expect(res.status).toBe(400);
      expect(Object.keys(res.body.fieldErrors).sort()).toEqual(['platform', 'tagLine']);
    });

    it('lets two players claim the same Riot ID while neither is verified', async () => {
      const bob = await signedIn('bob@example.com', 'Bob');
      const ana = await signedIn();
      const body = { gameName: 'Ana', tagLine: 'EUW', platform: 'EUW1' };
      expect((await bob.call('PUT', '/me/riot-account', body)).status).toBe(200);
      expect((await ana.call('PUT', '/me/riot-account', body)).status).toBe(200);
    });

    it('allows only one verified claim per Riot ID', async () => {
      const bob = await signedIn('bob@example.com', 'Bob');
      const ana = await signedIn();
      const body = { gameName: 'Ana', tagLine: 'EUW', platform: 'EUW1' };
      await bob.call('PUT', '/me/riot-account', body);
      await ana.call('PUT', '/me/riot-account', { ...body, gameName: 'ANA' });
      const [first] = await h.prisma.riotAccount.findMany({ orderBy: { createdAt: 'asc' } });
      await h.prisma.riotAccount.update({
        where: { id: first!.id },
        data: { verifiedAt: new Date() },
      });
      await expect(
        h.prisma.riotAccount.updateMany({
          where: { id: { not: first!.id } },
          data: { verifiedAt: new Date() },
        }),
      ).rejects.toThrow();
    });

    it('drops verification when the Riot ID changes, keeps it for a platform change', async () => {
      const c = await signedIn();
      await c.call('PUT', '/me/riot-account', {
        gameName: 'Ana',
        tagLine: 'EUW',
        platform: 'EUW1',
      });
      await h.prisma.riotAccount.updateMany({ data: { verifiedAt: new Date(), puuid: 'p-1' } });
      const platformOnly = await c.call('PUT', '/me/riot-account', {
        gameName: 'ana',
        tagLine: 'euw',
        platform: 'EUN1',
      });
      expect(platformOnly.body.riotAccount.verified).toBe(true);
      const renamed = await c.call('PUT', '/me/riot-account', {
        gameName: 'Ana2',
        tagLine: 'EUW',
        platform: 'EUN1',
      });
      expect(renamed.body.riotAccount.verified).toBe(false);
      const row = await h.prisma.riotAccount.findFirstOrThrow();
      expect(row.puuid).toBeNull();
    });
  });
});

describe.skipIf(!dbUrl)('rate limits (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!, { throttle: true });
    await h.reset();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('limits login attempts per client address', async () => {
    let n = 0;
    const attempt = (ip: string) =>
      new Client(h.baseUrl).call(
        'POST',
        '/auth/login',
        { email: `nobody${n++}@example.com`, password: 'whatever' },
        { 'x-forwarded-for': ip },
      );
    for (let i = 0; i < 10; i++) expect((await attempt('203.0.113.1')).status).toBe(401);
    expect((await attempt('203.0.113.1')).status).toBe(429);
    // A different player behind the same web proxy is not blocked.
    expect((await attempt('203.0.113.2')).status).toBe(401);
  });
});

describe.skipIf(!dbUrl)('per-account rate limit (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!, { throttle: true });
    await h.reset();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('caps password guesses on one account even from many addresses', async () => {
    const attempt = (i: number, email = 'victim@example.com') =>
      new Client(h.baseUrl).call(
        'POST',
        '/auth/login',
        { email, password: `guess ${i}` },
        { 'x-forwarded-for': `198.51.100.${i}` },
      );
    for (let i = 1; i <= 10; i++) expect((await attempt(i)).status).toBe(401);
    expect((await attempt(11)).status).toBe(429);
    expect((await attempt(12, ' VICTIM@example.com')).status).toBe(429);
    expect((await attempt(13, 'someone-else@example.com')).status).toBe(401);
  });
});
