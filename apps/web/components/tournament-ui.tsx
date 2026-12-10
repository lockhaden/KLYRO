'use client';

import type { TournamentStatus } from '@tacticians-arena/contracts';
import type { ReactNode } from 'react';
import { STATUS_LABELS, STATUS_STYLES } from '@/lib/tournaments';

export function StatusBadge({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function Panel({
  title,
  actions,
  children,
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md border border-warning/50 bg-warning/10 p-3 text-sm text-warning">
      {children}
    </p>
  );
}

export function Pill({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'success' | 'primary';
}) {
  const styles = {
    muted: 'border-border text-muted',
    success: 'border-success/50 text-success',
    primary: 'border-primary/60 text-primary',
  }[tone];
  return <span className={`rounded-full border px-2 py-0.5 text-xs ${styles}`}>{children}</span>;
}
