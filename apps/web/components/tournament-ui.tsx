'use client';

import type { TournamentStatus } from '@tacticians-arena/contracts';
import type { ReactNode } from 'react';
import { STATUS_LABELS, STATUS_STYLES } from '@/lib/tournaments';

export function StatusBadge({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 border px-2.5 py-0.5 text-xs font-semibold clip-corner-sm ${STATUS_STYLES[status]}`}
    >
      {status === 'LIVE' ? (
        <span className="live-dot" />
      ) : (
        <span className="size-1.5 rounded-full bg-current opacity-80" />
      )}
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
    <section className="panel flex flex-col gap-4 p-5">
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="border-l-2 border-warning bg-warning/10 p-3 text-sm text-warning">{children}</p>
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
    success: 'border-success/40 bg-success/10 text-success',
    primary: 'border-primary/50 bg-primary/10 text-primary',
  }[tone];
  return (
    <span
      className={`inline-block border px-2 py-0.5 text-xs font-medium first-letter:uppercase ${styles}`}
    >
      {children}
    </span>
  );
}

/** One labelled number or fact, for hero rows on event pages. */
export function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-l border-border pl-4">
      <span className="text-sm text-muted">{label}</span>
      <span className="font-display text-lg font-semibold">{children}</span>
    </div>
  );
}

/** Filled share of seats taken. */
export function SeatBar({ taken, max }: { taken: number; max: number }) {
  const pct = Math.min(100, Math.round((taken / Math.max(1, max)) * 100));
  return (
    <div className="h-1 w-full bg-border" aria-hidden>
      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Placement chip: solid gold for 1st, outlined gold for the rest of the top 4. */
export function PlaceChip({ place, children }: { place: number; children: ReactNode }) {
  const style =
    place === 1
      ? 'bg-primary text-on-primary border-primary'
      : place <= 4
        ? 'bg-transparent text-primary border-primary/50'
        : 'bg-transparent text-muted border-border';
  return (
    <span
      className={`inline-flex min-w-10 justify-center border px-2 py-0.5 font-mono text-xs font-semibold ${style}`}
    >
      {children}
    </span>
  );
}

/** Placeholder block shown while data loads. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse bg-surface-elevated ${className}`} />;
}
