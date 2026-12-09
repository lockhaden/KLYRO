'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import type { InputHTMLAttributes, ReactNode } from 'react';

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <a href="/" className="text-sm font-medium uppercase tracking-widest text-primary">
        Tacticians Arena
      </a>
      <h1 className="text-3xl font-semibold">{title}</h1>
      {children}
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
      <span className="font-medium">{label}</span>
      <input
        name={name}
        className="rounded-md border border-border bg-surface px-3 py-2 text-base outline-none focus:border-primary"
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
  const styles = {
    primary: 'bg-primary text-white hover:opacity-90',
    secondary: 'border border-border bg-surface hover:border-primary',
    danger: 'border border-warning text-warning hover:bg-warning/10',
  }[variant];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-md px-4 py-2 font-medium disabled:opacity-60 ${styles}`}
      {...rest}
    >
      {pending ? 'Working…' : children}
    </button>
  );
}

/** Shows the error message, unless it is only field errors already shown next to inputs. */
export function FormError({ error }: { error: ErrorResponse | null }) {
  if (!error || error.code === 'validation_failed') return null;
  return (
    <p
      role="alert"
      className="rounded-md border border-warning/50 bg-warning/10 p-3 text-sm text-warning"
    >
      {error.message}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-md border border-success/50 bg-success/10 p-3 text-sm">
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
