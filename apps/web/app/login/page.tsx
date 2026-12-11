'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import { useState, type FormEvent } from 'react';
import { AuthCard, Button, Field, FormError, formValues } from '@/components/form';
import { GoogleSignInButton, googleErrorMessage } from '@/components/google-sign-in';
import { api } from '@/lib/api';
import { useRedirectIfSignedIn } from '@/lib/tournaments';

export default function LoginPage() {
  useRedirectIfSignedIn();
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);
  const googleError = googleErrorMessage(
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('error'),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    setPending(true);
    const res = await api('POST', '/auth/login', values);
    setPending(false);
    if (res.ok) window.location.assign('/profile');
    else setError(res.error);
  }

  return (
    <AuthCard title="Sign in">
      {googleError && !error && (
        <p
          role="alert"
          className="border-l-2 border-warning bg-warning/10 p-3 text-sm text-warning"
        >
          {googleError}
        </p>
      )}
      <GoogleSignInButton />
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={error}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={error}
        />
        <FormError error={error} />
        <Button pending={pending}>Sign in</Button>
      </form>
      {/* Riot Sign-On button goes here once Riot approves a production key. */}
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <a href="/forgot-password" className="text-primary">
          Forgot your password?
        </a>
        <a href="/signup" className="text-primary">
          Create an account
        </a>
      </div>
    </AuthCard>
  );
}
