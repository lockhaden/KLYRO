'use client';

import type { ErrorResponse, PendingGoogleSignup } from '@tacticians-arena/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthCard, Button, Field, FormError, formValues } from '@/components/form';
import { api } from '@/lib/api';
import { usePublicConfig } from '@/lib/config';

/** After "Continue with Google" for a new player: pick a username, accept the terms. */
export default function GoogleSignUpPage() {
  const [pending, setPending] = useState<PendingGoogleSignup | null | undefined>(undefined);
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const inviteOnly = usePublicConfig()?.signupMode === 'invite';

  useEffect(() => {
    void api<PendingGoogleSignup>('GET', '/auth/google/pending').then((res) =>
      setPending(res.ok ? res.data : null),
    );
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    setSaving(true);
    const res = await api('POST', '/auth/google/complete', {
      username: values.username,
      acceptTerms: values.acceptTerms === 'on',
      ...(inviteOnly && { inviteCode: values.inviteCode }),
    });
    setSaving(false);
    if (res.ok) window.location.assign('/profile');
    else setError(res.error);
  }

  if (pending === undefined) return <AuthCard title="Finish signing up">{null}</AuthCard>;

  if (pending === null) {
    return (
      <AuthCard title="Sign-up timed out">
        <p className="text-sm text-muted">
          Your Google sign-up is no longer open. Start again from the sign-up page.
        </p>
        <a href="/signup" className="text-primary">
          Go to sign up
        </a>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Finish signing up">
      <p className="text-sm text-muted">
        Signing up with Google as <strong className="text-foreground">{pending.email}</strong>.
      </p>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {inviteOnly && (
          <Field
            label="Invite code"
            name="inviteCode"
            autoComplete="off"
            required
            defaultValue={new URLSearchParams(window.location.search).get('invite') ?? undefined}
            hint="Sign-up is invite-only during the beta."
            error={error}
          />
        )}
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          required
          hint="3 to 20 letters, numbers or underscores. Shown on brackets and standings."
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
        <Button pending={saving}>Create account</Button>
      </form>
    </AuthCard>
  );
}
