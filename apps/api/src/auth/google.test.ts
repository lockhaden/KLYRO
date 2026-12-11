import { describe, expect, it } from 'vitest';
import { authorizationUrl, codeChallenge, readIdToken } from './google';

const NOW = Date.UTC(2026, 11, 11, 9);
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (claims: Record<string, unknown>) => `${b64({ alg: 'RS256' })}.${b64(claims)}.sig`;
const good = {
  iss: 'https://accounts.google.com',
  aud: 'client-1',
  exp: NOW / 1000 + 300,
  nonce: 'n-1',
  sub: '1234',
  email: ' Ana@Gmail.com ',
  email_verified: true,
};
const expected = { clientId: 'client-1', nonce: 'n-1', now: NOW };

describe('readIdToken', () => {
  it('returns the subject, the lowercased email and whether Google verified it', () => {
    expect(readIdToken(token(good), expected)).toEqual({
      subject: '1234',
      email: 'ana@gmail.com',
      emailVerified: true,
    });
    expect(readIdToken(token({ ...good, email_verified: false }), expected).emailVerified).toBe(
      false,
    );
  });

  it.each([
    ['another issuer', { iss: 'https://evil.example' }],
    ['another app', { aud: 'client-2' }],
    ['an expired token', { exp: NOW / 1000 }],
    ['another nonce', { nonce: 'n-2' }],
    ['no subject', { sub: undefined }],
    ['no email', { email: undefined }],
  ])('refuses %s', (_name, change) => {
    expect(() => readIdToken(token({ ...good, ...change }), expected)).toThrow();
  });

  it('refuses something that is not a token', () => {
    expect(() => readIdToken('nope', expected)).toThrow();
    expect(() => readIdToken('a.!!!.c', expected)).toThrow();
  });
});

describe('authorizationUrl', () => {
  it('asks Google for a code with PKCE, state and nonce, and only the openid and email scopes', () => {
    const url = new URL(
      authorizationUrl({
        clientId: 'client-1',
        redirectUri: 'https://tacticiansarena.net/api/v1/auth/google/callback',
        state: 's',
        nonce: 'n',
        codeVerifier: 'v',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'client-1',
      response_type: 'code',
      scope: 'openid email',
      state: 's',
      nonce: 'n',
      code_challenge: codeChallenge('v'),
      code_challenge_method: 'S256',
    });
  });
});
