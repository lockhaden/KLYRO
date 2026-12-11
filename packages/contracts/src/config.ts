import { z } from 'zod';

/** open: anyone can sign up. invite: sign-up needs an invite code (closed beta). */
export const SIGNUP_MODES = ['open', 'invite'] as const;
export type SignupMode = (typeof SIGNUP_MODES)[number];

/** Response of GET /v1/config: public settings the web app needs. */
export const publicConfigSchema = z.object({
  signupMode: z.enum(SIGNUP_MODES),
  /** Where players report problems (FEEDBACK_URL); null hides the footer link. */
  feedbackUrl: z.string().nullable(),
  /** "Continue with Google" is shown only when the server has Google OAuth set up. */
  googleSignIn: z.boolean(),
});
export type PublicConfig = z.infer<typeof publicConfigSchema>;
