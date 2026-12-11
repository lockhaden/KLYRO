'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import { useState, type FormEvent } from 'react';
import { AuthCard, Button, Field, FormError, Notice, formValues } from '@/components/form';
import { GoogleSignInButton } from '@/components/google-sign-in';
import { api } from '@/lib/api';
import { usePublicConfig } from '@/lib/config';
import { useRedirectIfSignedIn } from '@/lib/tournaments';

export default function SignUpPage() {
  useRedirectIfSignedIn();
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const inviteOnly = usePublicConfig()?.signupMode === 'invite';
  const inviteFromLink =
    typeof window === 'undefined'
      ? undefined
      : (new URLSearchParams(window.location.search).get('invite') ?? undefined);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = formValues(form);
    setPending(true);
    const res = await api('POST', '/auth/register', {
      email: values.email,
      username: values.username,
      password: values.password,
      acceptTerms: values.acceptTerms === 'on',
      ...(inviteOnly && { inviteCode: values.inviteCode }),
    });
    setPending(false);
    if (res.ok) setSentTo(values.email ?? '');
    else setError(res.error);
  }

  if (sentTo) {
    return (
      <AuthCard title="Check your email">
        <Notice>
          We sent a link to <strong>{sentTo}</strong>. Open it to confirm your address, then sign
          in. If you already had an account, the email tells you how to get back in.
        </Notice>
        <a href="/login" className="text-primary">
          Go to sign in
        </a>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Create your account">
      <GoogleSignInButton invite={inviteFromLink} />
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {inviteOnly && (
          <Field
            label="Invite code"
            name="inviteCode"
            autoComplete="off"
            required
            defaultValue={inviteFromLink}
            hint="Sign-up is invite-only during the beta."
            error={error}
          />
        )}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={error}
        />
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          required
          hint="3 to 20 letters, numbers or underscores. Shown on brackets and standings."
          error={error}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 10 characters."
          error={error}
        />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acceptTerms" className="mt-1" />
          <span>
            I accept the{' '}
            <a
              className="text-primary"
              href="https://lockhaden.github.io/tacticians-arena-site/terms.html"
            >
              terms
            </a>{' '}
            and have read the{' '}
            <a
              className="text-primary"
              href="https://lockhaden.github.io/tacticians-arena-site/privacy.html"
            >
              privacy policy
            </a>
            .
          </span>
        </label>
        {error?.fieldErrors?.acceptTerms && (
          <span className="text-sm text-warning">{error.fieldErrors.acceptTerms[0]}</span>
        )}
        <FormError error={error} />
        <Button pending={pending}>Sign up</Button>
      </form>
      <p className="text-sm text-muted">
        Already have an account?{' '}
        <a href="/login" className="text-primary">
          Sign in
        </a>
      </p>
    </AuthCard>
  );
}
