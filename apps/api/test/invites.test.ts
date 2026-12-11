import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { inviteListResponseSchema, inviteSchema } from '@tacticians-arena/contracts';
import { Client, flush, seedUser, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');
const PASSWORD = 'correct horse battery';

describe.skipIf(!dbUrl)('invite-only sign-up (database)', () => {
  let h: Harness;
  let open: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!, { signupMode: 'invite' });
    open = await startApp(dbUrl!, { signupMode: 'open' });
  });
  afterAll(async () => {
    await h?.close();
    await open?.close();
  });
  let boss: Client | undefined;
  beforeEach(async () => {
    await h.reset();
    boss = undefined;
  });

  let n = 0;
  async function register(inviteCode?: string, app = h, email = `p${n + 1}@example.com`) {
    n += 1;
    const res = await new Client(app.baseUrl).call('POST', '/auth/register', {
      email,
      username: `Player_${n}`,
      password: PASSWORD,
      acceptTerms: true,
      ...(inviteCode !== undefined && { inviteCode }),
    });
    await flush();
    return res;
  }

  async function admin() {
    if (boss) return boss;
    const a = await seedUser(h.prisma, 'Boss', ['PLAYER', 'ADMIN']);
    return (boss = new Client(h.baseUrl).useSession(a.token));
  }

  async function invite(body: Record<string, unknown> = {}) {
    const res = await (await admin()).call('POST', '/admin/invites', body);
    expect(res.status).toBe(201);
    return inviteSchema.parse(res.body);
  }

  const users = () => h.prisma.user.count({ where: { roles: { equals: ['PLAYER'] } } });

  it('tells the web app which sign-up mode is on', async () => {
    expect((await new Client(h.baseUrl).call('GET', '/config')).body).toEqual({
      signupMode: 'invite',
      feedbackUrl: null,
      googleSignIn: false,
    });
    expect((await new Client(open.baseUrl).call('GET', '/config')).body).toEqual({
      signupMode: 'open',
      feedbackUrl: null,
      googleSignIn: false,
    });
  });

  it('signs up with a valid code, in any case, and counts the use', async () => {
    const code = await invite({ code: 'beta-night', maxUses: 2, note: 'Discord' });
    expect(code.code).toBe('BETA-NIGHT');
    expect((await register(' beta-NIGHT ')).status).toBe(202);
    expect(await users()).toBe(1);
    const row = await h.prisma.invite.findUniqueOrThrow({ where: { id: code.id } });
    expect(row.usedCount).toBe(1);
  });

  it('needs a code in invite mode', async () => {
    const res = await register();
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invite_required');
    expect(res.body.fieldErrors.inviteCode).toHaveLength(1);
    expect((await register('NOPE-NOPE')).body.code).toBe('invite_invalid');
    expect(await users()).toBe(0);
  });

  it('refuses a used-up code', async () => {
    const { code } = await invite();
    expect((await register(code)).status).toBe(202);
    const res = await register(code);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invite_used_up');
    expect(await users()).toBe(1);
  });

  it('gives the last use to only one of two racing sign-ups', async () => {
    const { code } = await invite();
    const results = await Promise.all([register(code), register(code)]);
    expect(results.map((r) => r.status).sort()).toEqual([202, 400]);
    expect(await users()).toBe(1);
    expect((await h.prisma.invite.findFirstOrThrow()).usedCount).toBe(1);
  });

  it('refuses an expired code', async () => {
    const { id, code } = await invite({ expiresAt: new Date(Date.now() + 60_000).toISOString() });
    await h.prisma.invite.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1) } });
    const res = await register(code);
    expect(res.body.code).toBe('invite_expired');
    expect(await users()).toBe(0);
  });

  it('answers a client error, not a server error, for ids that are not ids', async () => {
    const a = await admin();
    expect((await a.call('POST', '/admin/invites/not-an-id/revoke')).status).toBeLessThan(500);
    expect(
      (await a.call('POST', '/admin/users/not-an-id/riot-account/verify')).status,
    ).toBeLessThan(500);
  });

  it('refuses a revoked code and logs who revoked it', async () => {
    const a = await admin();
    const created = inviteSchema.parse((await a.call('POST', '/admin/invites', {})).body);
    expect(created.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const revoked = await a.call('POST', `/admin/invites/${created.id}/revoke`);
    expect(revoked.status).toBe(200);
    expect(revoked.body.status).toBe('revoked');
    expect((await register(created.code)).body.code).toBe('invite_invalid');

    const log = await h.prisma.auditLogEntry.findMany({ orderBy: { createdAt: 'asc' } });
    expect(log.map((e) => e.action)).toEqual(['invite.create', 'invite.revoke']);
    const list = inviteListResponseSchema.parse((await a.call('GET', '/admin/invites')).body);
    expect(list.invites.map((i) => [i.code, i.status, i.createdBy])).toEqual([
      [created.code, 'revoked', 'Boss'],
    ]);
  });

  it('does not use up a code or reveal anything when the email has an account', async () => {
    const { id, code } = await invite({ maxUses: 5 });
    expect((await register(code, h, 'taken@example.com')).status).toBe(202);
    expect((await register(code, h, 'TAKEN@example.com')).status).toBe(202);
    expect((await h.prisma.invite.findUniqueOrThrow({ where: { id } })).usedCount).toBe(1);
    // A bad code fails the same way whether or not the email exists.
    expect((await register('NOPE-NOPE', h, 'taken@example.com')).body.code).toBe('invite_invalid');
  });

  it('rejects a duplicate custom code and keeps invites admin-only', async () => {
    await invite({ code: 'SAME' });
    const again = await (await admin()).call('POST', '/admin/invites', { code: 'same' });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('invite_code_taken');
    const p = await seedUser(h.prisma, 'Pleb');
    const c = new Client(h.baseUrl).useSession(p.token);
    expect((await c.call('GET', '/admin/invites')).status).toBe(403);
    expect((await c.call('POST', '/admin/invites', {})).status).toBe(403);
  });

  it('makes a working code from the server command line (arena invite)', async () => {
    // The SQL arena.sh feeds to psql, with psql's variables as query parameters.
    const sql = readFileSync(
      path.resolve(import.meta.dirname, '../../../deploy/sql/create-invite.sql'),
      'utf8',
    )
      .replaceAll(":'max_uses'", '$1')
      .replaceAll(":'note'", '$2');
    const [row] = await h.prisma.$queryRawUnsafe<Array<{ code: string }>>(sql, 2, "Ana's first");
    expect(row!.code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

    const invite = await h.prisma.invite.findUniqueOrThrow({ where: { code: row!.code } });
    expect(invite).toMatchObject({ maxUses: 2, usedCount: 0, note: "Ana's first" });
    expect(invite.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/); // UUIDv7, like every other id
    const log = await h.prisma.auditLogEntry.findFirstOrThrow({
      where: { action: 'invite.create' },
    });
    expect(log.actorId).toBeNull();
    expect(log.data).toMatchObject({ inviteId: invite.id, code: row!.code, via: 'cli' });

    expect((await register(row!.code.toLowerCase())).status).toBe(202);
    const empty = await h.prisma.$queryRawUnsafe<Array<{ code: string }>>(sql, 1, '');
    expect(
      (await h.prisma.invite.findUniqueOrThrow({ where: { code: empty[0]!.code } })).note,
    ).toBeNull();
  });

  it('ignores codes in open mode', async () => {
    expect((await register(undefined, open)).status).toBe(202);
    expect((await register('WHATEVER', open)).status).toBe(202);
    expect(await users()).toBe(2);
  });
});
