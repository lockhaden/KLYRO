'use client';

import type { AdminUser, AdminUserListResponse, ErrorResponse } from '@tacticians-arena/contracts';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Button, Field, FormError } from '@/components/form';
import { Pill } from '@/components/tournament-ui';
import { api } from '@/lib/api';

/**
 * Admin section on /organize: find a player by username or email and confirm
 * their Riot ID by hand, for when the icon check can't work for them.
 * /organize?player=<name> (linked from a tournament's player list) searches at once.
 */
export function AdminPlayers() {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);

  const search = useCallback(async (q: string) => {
    setPending(true);
    const res = await api<AdminUserListResponse>(
      'GET',
      `/admin/users?q=${encodeURIComponent(q.trim())}`,
    );
    setPending(false);
    setError(res.ok ? null : res.error);
    setUsers(res.ok ? res.data.users : null);
  }, []);

  useEffect(() => {
    const player = new URLSearchParams(window.location.search).get('player');
    if (player) {
      setQuery(player);
      void search(player);
    }
  }, [search]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(query);
  }

  async function confirmRiotId(u: AdminUser) {
    if (!u.riotAccount) return;
    const question = `Confirm that ${u.riotAccount.riotId} (${u.riotAccount.platform}) belongs to ${u.username}? Only do this once you have checked it yourself.`;
    if (!confirm(question)) return;
    const res = await api('POST', `/admin/users/${u.id}/riot-account/verify`);
    if (!res.ok) setError(res.error);
    await search(query);
  }

  return (
    <section id="players" className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Players</h2>
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 sm:flex-row sm:items-end"
        noValidate
      >
        <div className="flex-1">
          <Field
            label="Find a player"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Part of a username or email"
            error={error}
          />
        </div>
        <Button pending={pending}>Search</Button>
      </form>
      <FormError error={error} />
      {users && users.length === 0 && <p className="text-sm text-muted">Nobody matches.</p>}
      {users && users.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <span className="flex flex-col">
                <span className="font-medium">{u.username}</span>
                <span className="text-sm text-muted">{u.email}</span>
              </span>
              <span className="flex items-center gap-3 text-sm">
                {u.riotAccount ? (
                  <>
                    {u.riotAccount.riotId} · {u.riotAccount.platform}
                    {u.riotAccount.verified ? (
                      <Pill tone="success">confirmed</Pill>
                    ) : (
                      <button onClick={() => confirmRiotId(u)} className="text-primary">
                        Confirm Riot ID
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-muted">No Riot ID</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
