import type { SignupMode } from '@tacticians-arena/contracts';
import { DEFAULT_RIOT_RATE_LIMITS, type RateLimit, parseRateLimits } from './riot/riot-client';

/** Runtime settings, read once from the environment. */
export interface AppConfig {
  databaseUrl: string;
  /** Browser origins allowed to make state-changing requests. */
  webOrigins: string[];
  /** Base URL used in emailed links. */
  webBaseUrl: string;
  cookieSecure: boolean;
  mail: {
    transport: 'smtp' | 'memory';
    host: string;
    port: number;
    user?: string;
    password?: string;
    from: string;
  };
  throttle: boolean;
  /** Express 'trust proxy' setting. */
  trustProxy: string | boolean;
  /** Riot API key. Without one, Riot features fall back to manual steps. */
  riotApiKey: string | null;
  /** Import lobby placements from Riot match history (needs riotApiKey). */
  riotResultImport: boolean;
  /** How often live lobbies are checked with Riot; 0 turns the automatic check off. */
  resultImportIntervalMs: number;
  /** open: anyone can sign up; invite: sign-up needs an invite code. */
  signupMode: SignupMode;
  /** "Report a problem" link in the site footer; null hides it. */
  feedbackUrl: string | null;
  /** Caps of the Riot app key (the limiter stays a little under them). */
  riotRateLimits: RateLimit[];
  /** Google OAuth client for "Continue with Google"; null hides the option. */
  google: { clientId: string; clientSecret: string } | null;
  /** How often expired sessions and link tokens are deleted; 0 turns it off. */
  cleanupIntervalMs: number;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

const LOCAL_DATABASE_URL =
  'postgresql://tacticians_arena:tacticians_arena@localhost:5432/tacticians_arena';

/** An http(s) or mailto link, or null: anything else must not become a link on the site. */
function webLink(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(text).protocol) ? text : null;
  } catch {
    return null;
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const webBaseUrl = env.WEB_BASE_URL ?? 'http://localhost:3000';
  return {
    databaseUrl: env.DATABASE_URL ?? LOCAL_DATABASE_URL,
    webOrigins: (env.WEB_ORIGINS ?? webBaseUrl).split(',').map((o) => o.trim()),
    webBaseUrl,
    cookieSecure: env.COOKIE_SECURE === 'true',
    mail: {
      transport: env.MAIL_TRANSPORT === 'memory' ? 'memory' : 'smtp',
      host: env.SMTP_HOST ?? 'localhost',
      port: Number(env.SMTP_PORT ?? 1025),
      user: env.SMTP_USER || undefined,
      password: env.SMTP_PASSWORD || undefined,
      from: env.MAIL_FROM ?? 'Tacticians Arena <no-reply@tacticians-arena.local>',
    },
    throttle: env.THROTTLE !== 'off',
    trustProxy: env.TRUST_PROXY ?? 'loopback',
    riotApiKey: env.RIOT_API_KEY || null,
    riotResultImport: env.RIOT_RESULT_IMPORT !== 'off',
    resultImportIntervalMs: Number(env.RESULT_IMPORT_INTERVAL_SECONDS ?? 120) * 1000,
    // Fails closed: anything but "open" (a typo included) keeps sign-up invite-only.
    signupMode: (env.SIGNUP_MODE || 'open').trim().toLowerCase() === 'open' ? 'open' : 'invite',
    feedbackUrl: webLink(env.FEEDBACK_URL),
    riotRateLimits: parseRateLimits(env.RIOT_APP_RATE_LIMITS) ?? DEFAULT_RIOT_RATE_LIMITS,
    google:
      env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()
        ? { clientId: env.GOOGLE_CLIENT_ID.trim(), clientSecret: env.GOOGLE_CLIENT_SECRET.trim() }
        : null,
    cleanupIntervalMs: Number(env.CLEANUP_INTERVAL_HOURS ?? 24) * 3_600_000,
  };
}
