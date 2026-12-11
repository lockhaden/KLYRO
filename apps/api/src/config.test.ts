import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('keeps sign-up open by default and invite-only for anything but "open"', () => {
    expect(loadConfig({}).signupMode).toBe('open');
    expect(loadConfig({ SIGNUP_MODE: 'open' }).signupMode).toBe('open');
    expect(loadConfig({ SIGNUP_MODE: 'invite' }).signupMode).toBe('invite');
    expect(loadConfig({ SIGNUP_MODE: 'invtie' }).signupMode).toBe('invite');
  });

  it('takes only web or mail links as the feedback link', () => {
    expect(loadConfig({}).feedbackUrl).toBeNull();
    expect(loadConfig({ FEEDBACK_URL: ' https://forms.example/beta ' }).feedbackUrl).toBe(
      'https://forms.example/beta',
    );
    expect(loadConfig({ FEEDBACK_URL: 'mailto:beta@example.com' }).feedbackUrl).toBe(
      'mailto:beta@example.com',
    );
    expect(loadConfig({ FEEDBACK_URL: 'javascript:alert(1)' }).feedbackUrl).toBeNull();
    expect(loadConfig({ FEEDBACK_URL: 'not a url' }).feedbackUrl).toBeNull();
  });

  it('turns Google sign-in on only with both the client id and secret', () => {
    expect(loadConfig({}).google).toBeNull();
    expect(loadConfig({ GOOGLE_CLIENT_ID: 'id' }).google).toBeNull();
    expect(
      loadConfig({ GOOGLE_CLIENT_ID: ' id ', GOOGLE_CLIENT_SECRET: ' secret ' }).google,
    ).toEqual({ clientId: 'id', clientSecret: 'secret' });
  });
});
