'use client';

import type { ErrorResponse } from '@tacticians-arena/contracts';
import { useEffect, useRef, useState } from 'react';
import { AuthCard, FormError, Notice } from '@/components/form';
import { api } from '@/lib/api';

export default function VerifyEmailPage() {
  const [state, setState] = useState<'working' | 'done' | ErrorResponse>('working');
  const started = useRef(false);

  useEffect(() => {
    // Strict mode runs effects twice in development; the link only works once.
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.search).get('token') ?? '';
    void api('POST', '/auth/verify-email', { token }).then((res) =>
      setState(res.ok ? 'done' : res.error),
    );
  }, []);

  return (
    <AuthCard title="Confirm your email">
      {state === 'working' && <p className="text-muted">Checking your link…</p>}
      {state === 'done' && (
        <>
          <Notice>Your email is confirmed. You can sign in now.</Notice>
          <a href="/login" className="text-primary">
            Sign in
          </a>
        </>
      )}
      {typeof state === 'object' && (
        <>
          <FormError
            error={
              state.code === 'validation_failed'
                ? { ...state, code: 'invalid_link', message: 'This link is not valid.' }
                : state
            }
          />
          <p className="text-sm text-muted">
            To get a new link,{' '}
            <a href="/login" className="text-primary">
              sign in
            </a>{' '}
            and we&apos;ll email one.
          </p>
        </>
      )}
    </AuthCard>
  );
}
