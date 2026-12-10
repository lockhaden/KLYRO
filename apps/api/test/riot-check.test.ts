import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { meResponseSchema } from '@tacticians-arena/contracts';
import { Client, flush, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');
const PASSWORD = 'correct horse battery';

describe.skipIf(!dbUrl)('Riot ID icon check (database)', () => {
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

  async function player(name: string) {
    const email = `${name.toLowerCase()}@example.com`;
    const c = new Client(h.baseUrl);
    await c.call('POST', '/auth/register', {
      email,
      username: name,
      password: PASSWORD,
      acceptTerms: true,
    });
    await flush();
    // Sign-in needs a verified email; the accounts tests cover the link itself.
    await h.prisma.user.update({ where: { email }, data: { emailVerifiedAt: new Date() } });
    const res = await c.call('POST', '/auth/login', { email, password: PASSWORD });
    expect(res.status).toBe(200);
    return c;
  }

  async function withRiotId(name: string, gameName = 'Ana', tagLine = 'EUW', platform = 'EUW1') {
    const c = await player(name);
    await c.call('PUT', '/me/riot-account', { gameName, tagLine, platform });
    return c;
  }

  it('asks for a starter icon different from the current one, then confirms', async () => {
    // Current icon is 0, which the picker would choose first; it must be skipped.
    h.riot.addPlayer('Ana', 'EUW', 'puuid-ana', 'EUW1', 0);
    const c = await withRiotId('AnaTFT', 'ana', 'euw');
    const start = await c.call('POST', '/me/riot-account/check');
    expect(start.status).toBe(200);
    const me = meResponseSchema.parse(start.body);
    expect(me.riotAccount?.pendingCheck?.iconId).toBe(1);
    // Riot's spelling replaces what the player typed.
    expect(me.riotAccount).toMatchObject({ gameName: 'Ana', tagLine: 'EUW', verified: false });

    const early = await c.call('POST', '/me/riot-account/check/confirm');
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('icon_not_changed');

    h.riot.setIcon('puuid-ana', 'EUW1', 1);
    const done = await c.call('POST', '/me/riot-account/check/confirm');
    expect(done.status).toBe(200);
    expect(done.body.riotAccount).toMatchObject({
      verified: true,
      verificationMethod: 'ICON',
      pendingCheck: null,
    });
    const row = await h.prisma.riotAccount.findFirstOrThrow();
    expect(row.puuid).toBe('puuid-ana');
  });

  it('only picks icons 0 to 28', async () => {
    h.riot.addPlayer('Ana', 'EUW', 'puuid-ana', 'EUW1', 4000);
    const c = await withRiotId('AnaTFT');
    const start = await c.call('POST', '/me/riot-account/check');
    expect(start.body.riotAccount.pendingCheck.iconId).toBe(0);
  });

  it('refuses an unknown Riot ID and an account with no profile on that server', async () => {
    h.riot.addPlayer('Ana', 'EUW', 'puuid-ana', 'EUW1', 5);
    const nobody = await withRiotId('Nobody', 'Nobody', 'XXX');
    const r1 = await nobody.call('POST', '/me/riot-account/check');
    expect(r1.status).toBe(400);
    expect(r1.body.code).toBe('riot_id_not_found');
    const wrongServer = await withRiotId('AnaTFT', 'Ana', 'EUW', 'NA1');
    const r2 = await wrongServer.call('POST', '/me/riot-account/check');
    expect(r2.status).toBe(400);
    expect(r2.body.code).toBe('no_profile_on_server');
  });

  it('refuses a check that ran out of time', async () => {
    h.riot.addPlayer('Ana', 'EUW', 'puuid-ana', 'EUW1', 5);
    const c = await withRiotId('AnaTFT');
    await c.call('POST', '/me/riot-account/check');
    h.riot.setIcon('puuid-ana', 'EUW1', 0);
    await h.prisma.riotAccount.updateMany({ data: { checkExpiresAt: new Date(Date.now() - 1) } });
    const res = await c.call('POST', '/me/riot-account/check/confirm');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('check_expired');
    const me = await c.call('GET', '/me');
    expect(me.body.riotAccount.pendingCheck).toBeNull();
  });

  it('editing the Riot ID cancels a pending check', async () => {
    h.riot.addPlayer('Ana', 'EUW', 'puuid-ana', 'EUW1', 5);
    const c = await withRiotId('AnaTFT');
    await c.call('POST', '/me/riot-account/check');
    await c.call('PUT', '/me/riot-account', { gameName: 'Ana', tagLine: 'EUW', platform: 'EUN1' });
    const res = await c.call('POST', '/me/riot-account/check/confirm');
    expect(res.body.code).toBe('no_check_pending');
  });

  it('the newest proof wins when two players confirm the same account', async () => {
    h.riot.addPlayer('Ana', 'EUW', 'puuid-ana', 'EUW1', 5);
    const first = await withRiotId('OldOwner');
    await first.call('POST', '/me/riot-account/check');
    h.riot.setIcon('puuid-ana', 'EUW1', 0);
    expect((await first.call('POST', '/me/riot-account/check/confirm')).status).toBe(200);

    // The account changes hands; the new owner proves it with a new icon.
    const second = await withRiotId('NewOwner');
    await second.call('POST', '/me/riot-account/check');
    h.riot.setIcon('puuid-ana', 'EUW1', 1);
    expect((await second.call('POST', '/me/riot-account/check/confirm')).status).toBe(200);

    expect((await first.call('GET', '/me')).body.riotAccount.verified).toBe(false);
    expect((await second.call('GET', '/me')).body.riotAccount.verified).toBe(true);
  });

  it('says so when Riot is unavailable', async () => {
    const c = await withRiotId('AnaTFT');
    h.riot.down = true;
    const res = await c.call('POST', '/me/riot-account/check');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('riot_unavailable');
  });

  it('lets an admin confirm a Riot ID by hand, and nobody else', async () => {
    const c = await withRiotId('AnaTFT');
    const me = await c.call('GET', '/me');
    const path = `/admin/users/${me.body.id}/riot-account/verify`;
    expect((await c.call('POST', path)).status).toBe(403);

    const admin = await player('Boss');
    await h.prisma.user.updateMany({
      where: { usernameNormalized: 'boss' },
      data: { roles: ['PLAYER', 'ADMIN'] },
    });
    expect((await admin.call('POST', path)).status).toBe(200);
    expect((await c.call('GET', '/me')).body.riotAccount).toMatchObject({
      verified: true,
      verificationMethod: 'ADMIN',
    });
    expect((await admin.call('POST', '/admin/users/not-a-uuid/riot-account/verify')).status).toBe(
      400,
    );
    const log = await h.prisma.auditLogEntry.findFirstOrThrow({
      where: { action: 'riot_id.confirmed_by_admin' },
      include: { actor: true },
    });
    expect(log.actor?.username).toBe('Boss');
    expect(log.tournamentId).toBeNull();
    expect(log.data).toMatchObject({ userId: me.body.id, username: 'AnaTFT', riotId: 'Ana#EUW' });
  });

  it('lets admins find accounts by part of a username or email', async () => {
    const ana = await withRiotId('AnaTFT');
    await player('Bob_Plays');
    const admin = await player('Boss');
    await h.prisma.user.updateMany({
      where: { usernameNormalized: 'boss' },
      data: { roles: ['PLAYER', 'ADMIN'] },
    });
    const byName = await admin.call('GET', '/admin/users?q=anat');
    expect(byName.status).toBe(200);
    expect(byName.body.users).toEqual([
      {
        id: (await ana.call('GET', '/me')).body.id,
        username: 'AnaTFT',
        email: expect.any(String),
        riotAccount: {
          riotId: 'Ana#EUW',
          platform: 'EUW1',
          verified: false,
          verificationMethod: null,
        },
      },
    ]);
    const byEmail = await admin.call(
      'GET',
      `/admin/users?q=${encodeURIComponent(byName.body.users[0].email)}`,
    );
    expect(byEmail.body.users.map((u: { username: string }) => u.username)).toEqual(['AnaTFT']);
    expect((await admin.call('GET', '/admin/users?q=bob')).body.users[0].riotAccount).toBeNull();
    expect((await admin.call('GET', '/admin/users?q=a')).status).toBe(400);
    expect((await ana.call('GET', '/admin/users?q=anat')).status).toBe(403);
  });
});

describe.skipIf(!dbUrl)('Riot ID icon check without an API key (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    const { DisabledRiotClient } = await import('../src/riot/riot-client');
    h = await startApp(dbUrl!, {}, new DisabledRiotClient());
    await h.reset();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('falls back with a clear message', async () => {
    const c = new Client(h.baseUrl);
    await c.call('POST', '/auth/register', {
      email: 'ana@example.com',
      username: 'AnaTFT',
      password: PASSWORD,
      acceptTerms: true,
    });
    await h.prisma.user.update({
      where: { email: 'ana@example.com' },
      data: { emailVerifiedAt: new Date() },
    });
    const login = await c.call('POST', '/auth/login', {
      email: 'ana@example.com',
      password: PASSWORD,
    });
    expect(login.status).toBe(200);
    await c.call('PUT', '/me/riot-account', { gameName: 'Ana', tagLine: 'EUW', platform: 'EUW1' });
    const res = await c.call('POST', '/me/riot-account/check');
    expect(res.status).toBe(503);
    expect(res.body.message).toContain('an admin can confirm');
  });
});
