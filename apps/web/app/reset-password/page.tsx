'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import { useState, type FormEvent } from 'react';
import { AuthCard, Button, Field, FormError, Notice, formValues } from '@/components/form';
import { api } from '@/lib/api';

export default function ResetPasswordPage() {
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    if (values.password !== values.confirm) {
      setError({
        statusCode: 400,
        code: 'validation_failed',
        message: '',
        fieldErrors: { confirm: ['The passwords do not match.'] },
      });
      return;
    }
    const token = new URLSearchParams(window.location.search).get('token') ?? '';
    setPending(true);
    const res = await api('POST', '/auth/reset-password', { token, password: values.password });
    setPending(false);
    if (res.ok) setDone(true);
    else
      setError(
        res.error?.fieldErrors?.token
          ? { ...res.error, code: 'invalid_link', message: 'This link is not valid.' }
          : res.error,
      );
  }

  return (
    <AuthCard title="Choose a new password">
      {done ? (
        <>
          <Notice>Your password is changed and you are signed out everywhere.</Notice>
          <a href="/login" className="text-primary">
            Sign in
          </a>
        </>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters."
            error={error}
          />
          <Field
            label="Repeat it"
            name="confirm"
            type="password"
            autoComplete="new-password"
            error={error}
          />
          <FormError error={error} />
          <Button pending={pending}>Save password</Button>
        </form>
      )}
    </AuthCard>
  );
}
