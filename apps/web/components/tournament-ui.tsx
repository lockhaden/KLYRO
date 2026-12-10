'use client';

import type { TournamentStatus } from '@tacticians-arena/contracts';
import type { ReactNode } from 'react';
import { STATUS_LABELS, STATUS_STYLES } from '@/lib/tournaments';

export function StatusBadge({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 border px-2.5 py-1 font-display text-[11px] font-semibold tracking-widest uppercase clip-corner-sm ${STATUS_STYLES[status]}`}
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
          {title && <h2 className="text-base font-bold tracking-wider uppercase">{title}</h2>}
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
      className={`inline-block border px-2 py-0.5 font-display text-[10px] font-semibold tracking-widest uppercase ${styles}`}
    >
      {children}
    </span>
  );
}

/** One labelled number or fact, for hero rows on event pages. */
export function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-l border-border pl-4">
      <span className="font-display text-[11px] font-semibold tracking-[0.2em] text-muted uppercase">
        {label}
      </span>
      <span className="font-display text-lg font-semibold">{children}</span>
    </div>
  );
}

/** Filled share of seats taken. */
export function SeatBar({ taken, max }: { taken: number; max: number }) {
  const pct = Math.min(100, Math.round((taken / Math.max(1, max)) * 100));
  return (
    <div className="h-1 w-full bg-border" aria-hidden>
      <div
        className="h-full bg-gradient-to-r from-primary to-secondary shadow-[0_0_10px_rgb(139_92_246_/_0.7)]"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Coloured placement chip: gold for 1st, violet for the rest of the top 4. */
export function PlaceChip({ place, children }: { place: number; children: ReactNode }) {
  const style =
    place === 1
      ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
      : place <= 4
        ? 'bg-primary/15 text-violet-200 border-primary/40'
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
