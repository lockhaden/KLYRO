import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('keeps sign-up open by default and invite-only for anything but "open"', () => {
    expect(loadConfig({}).signupMode).toBe('open');
    expect(loadConfig({ SIGNUP_MODE: 'open' }).signupMode).toBe('open');
    expect(loadConfig({ SIGNUP_MODE: 'invite' }).signupMode).toBe('invite');
    expect(loadConfig({ SIGNUP_MODE: 'invtie' }).signupMode).toBe('invite');
  });
});
