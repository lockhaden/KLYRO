'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { LogoMark } from './brand';

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="relative mx-auto flex max-w-md flex-col justify-center px-6 py-16 sm:py-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-10 -z-10 mx-auto h-64 max-w-sm rounded-full bg-primary/20 blur-3xl"
      />
      <div className="panel clip-corner flex flex-col gap-6 p-8">
        <div className="flex flex-col gap-3">
          <LogoMark className="size-10" />
          <p className="eyebrow">Tacticians Arena</p>
          <h1 className="text-3xl font-bold">{title}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}

export function Field({
  label,
  name,
  error,
  hint,
  ...input
}: {
  label: string;
  name: string;
  error?: ApiFieldError;
  hint?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  const messages = error?.fieldErrors?.[name];
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-display text-xs font-semibold tracking-widest text-muted uppercase">
        {label}
      </span>
      <input
        name={name}
        className="border border-border bg-background/70 px-3 py-2.5 text-base outline-none placeholder:text-muted/60 focus:border-primary"
        aria-invalid={messages ? true : undefined}
        {...input}
      />
      {hint && !messages && <span className="text-muted">{hint}</span>}
      {messages?.map((m) => (
        <span key={m} className="text-warning">
          {m}
        </span>
      ))}
    </label>
  );
}

type ApiFieldError = Pick<ErrorResponse, 'fieldErrors'> | null;

export function Button({
  children,
  pending,
  variant = 'primary',
  ...rest
}: {
  children: ReactNode;
  pending?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const styles = { primary: 'btn-primary', secondary: 'btn-secondary', danger: 'btn-danger' }[
    variant
  ];
  return (
    <button type="submit" disabled={pending} className={styles} {...rest}>
      {pending ? 'Working…' : children}
    </button>
  );
}

/** Shows the error message, unless it is only field errors already shown next to inputs. */
export function FormError({ error }: { error: ErrorResponse | null }) {
  if (!error || error.code === 'validation_failed') return null;
  return (
    <p role="alert" className="border-l-2 border-warning bg-warning/10 p-3 text-sm text-warning">
      {error.message}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="border-l-2 border-success bg-success/10 p-3 text-sm">
      {children}
    </p>
  );
}

/** Reads a form's fields into a plain object. */
export function formValues(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(form).entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']),
  );
}
