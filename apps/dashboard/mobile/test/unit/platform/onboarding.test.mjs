import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registrationPhase } from '../../../src/features/onboarding/onboarding-state.ts';

test('registered accounts skip data setup when returning to Dashboard', () => {
  assert.equal(registrationPhase('REGISTERED_ON_TEAM', false), 'ready');
  assert.equal(registrationPhase('REGISTERED_ON_TEAM', true), 'data');
});

test('registration resumes at the applicable verification or join step', () => {
  const phases = {
    NOT_STARTED: 'register',
    PENDING: 'pending',
    PENDING_EMAIL_VERIFICATION: 'verify-email',
    PENDING_WEBSITE: 'website',
    PENDING_TEAM_VERIFICATION: 'verify-team',
    REGISTERED_OFF_TEAM: 'team-code',
  };
  for (const [status, phase] of Object.entries(phases)) assert.equal(registrationPhase(status, false), phase);
  assert.throws(() => registrationPhase('other', false), /unavailable/);
});
