'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import { useState, type FormEvent } from 'react';
import { AuthCard, Button, Field, FormError, Notice, formValues } from '@/components/form';
import { api } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    setPending(true);
    const res = await api('POST', '/auth/forgot-password', values);
    setPending(false);
    if (res.ok) setSent(true);
    else setError(res.error);
  }

  return (
    <AuthCard title="Reset your password">
      {sent ? (
        <Notice>
          If that email has an account, a reset link is on its way. It works for one hour.
        </Notice>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            error={error}
          />
          <FormError error={error} />
          <Button pending={pending}>Send reset link</Button>
        </form>
      )}
      <a href="/login" className="text-sm text-primary">
        Back to sign in
      </a>
    </AuthCard>
  );
}
