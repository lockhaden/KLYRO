'use client';

import type { ErrorResponse, Invite, InviteListResponse } from '@tacticians-arena/contracts';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Button, Field, FormError, formValues } from '@/components/form';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/tournaments';

const STATUS_TEXT: Record<Invite['status'], string> = {
  active: 'Active',
  used_up: 'Used up',
  expired: 'Expired',
  revoked: 'Revoked',
};

/** Admin section on /organize: invite codes for the closed beta. */
export function AdminInvites() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(() => {
    void api<InviteListResponse>('GET', '/admin/invites').then((res) => {
      if (res.ok) setInvites(res.data.invites);
    });
  }, []);
  useEffect(load, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const v = formValues(form);
    setPending(true);
    const res = await api('POST', '/admin/invites', {
      ...(v.code && { code: v.code }),
      ...(v.note && { note: v.note }),
      maxUses: Number(v.maxUses || 1),
      ...(v.expiresAt && { expiresAt: new Date(v.expiresAt).toISOString() }),
    });
    setPending(false);
    setError(res.ok ? null : res.error);
    if (res.ok) {
      form.reset();
      load();
    }
  }

  async function revoke(invite: Invite) {
    if (!confirm(`Revoke ${invite.code}? Nobody can sign up with it after this.`)) return;
    const res = await api('POST', `/admin/invites/${invite.id}/revoke`);
    if (!res.ok) setError(res.error);
    load();
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Invite codes</h2>
      <form
        onSubmit={create}
        className="grid gap-3 rounded-lg border border-border bg-surface p-5 sm:grid-cols-5 sm:items-end"
        noValidate
      >
        <Field label="Code" name="code" placeholder="Random" error={error} />
        <Field label="Note" name="note" placeholder="Who it is for" error={error} />
        <Field label="Uses" name="maxUses" type="number" min={1} defaultValue={1} error={error} />
        <Field label="Expires" name="expiresAt" type="datetime-local" error={error} />
        <Button pending={pending}>Create code</Button>
        <div className="sm:col-span-5">
          <FormError error={error} />
        </div>
      </form>
      {invites && invites.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {invites.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <span className="flex flex-col">
                <code className="font-medium">{i.code}</code>
                <span className="text-sm text-muted">
                  {i.note ? `${i.note} · ` : ''}
                  {i.usedCount} of {i.maxUses} used
                  {i.expiresAt ? ` · expires ${formatDateTime(i.expiresAt)}` : ''}
                </span>
              </span>
              <span className="flex items-center gap-3 text-sm text-muted">
                {STATUS_TEXT[i.status]}
                {i.status === 'active' && (
                  <button onClick={() => revoke(i)} className="text-warning hover:underline">
                    Revoke
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
