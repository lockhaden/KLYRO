import { createHash } from 'node:crypto';

/**
 * Google sign-in with OpenID Connect, authorization code flow with PKCE.
 * https://developers.google.com/identity/openid-connect/openid-connect
 */
export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** What we keep from Google's ID token. */
export interface GoogleProfile {
  /** Google's stable account id. Emails can change; this does not. */
  subject: string;
  email: string;
  emailVerified: boolean;
}

export class GoogleSignInError extends Error {}

export interface GoogleClient {
  /** Trades the code from the redirect for the ID token, which is returned raw. */
  exchangeCode(input: { code: string; codeVerifier: string; redirectUri: string }): Promise<string>;
}

export const GOOGLE_CLIENT = Symbol('GOOGLE_CLIENT');

export class HttpGoogleClient implements GoogleClient {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
  ) {}

  async exchangeCode(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<string> {
    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: input.code,
        code_verifier: input.codeVerifier,
        redirect_uri: input.redirectUri,
        client_id: this.clientId,
        client_secret: this.clientSecret,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new GoogleSignInError(`Google token endpoint answered ${res.status}`);
    const body = (await res.json()) as { id_token?: unknown };
    if (typeof body.id_token !== 'string') throw new GoogleSignInError('No ID token from Google');
    return body.id_token;
  }
}

/** S256 code challenge for a PKCE verifier. */
export function codeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

export function authorizationUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeVerifier: string;
}): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state: input.state,
    nonce: input.nonce,
    code_challenge: codeChallenge(input.codeVerifier),
    code_challenge_method: 'S256',
    // Lets a player with several Google accounts pick the right one.
    prompt: 'select_account',
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

/**
 * Reads and checks an ID token that came straight from Google's token
 * endpoint over TLS. OpenID Connect (Core 3.1.3.7) allows skipping the
 * signature check in that case; the claims are still checked here.
 */
export function readIdToken(
  idToken: string,
  expected: { clientId: string; nonce: string; now?: number },
): GoogleProfile {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new GoogleSignInError('Malformed ID token');
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    throw new GoogleSignInError('Malformed ID token');
  }
  const nowSeconds = Math.floor((expected.now ?? Date.now()) / 1000);
  if (!GOOGLE_ISSUERS.includes(claims.iss as string)) throw new GoogleSignInError('Wrong issuer');
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(expected.clientId)) throw new GoogleSignInError('Wrong audience');
  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds) {
    throw new GoogleSignInError('Expired ID token');
  }
  if (claims.nonce !== expected.nonce) throw new GoogleSignInError('Wrong nonce');
  if (typeof claims.sub !== 'string' || claims.sub === '')
    throw new GoogleSignInError('No subject');
  if (typeof claims.email !== 'string' || claims.email === '') {
    throw new GoogleSignInError('No email');
  }
  return {
    subject: claims.sub,
    email: claims.email.trim().toLowerCase(),
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
  };
}
