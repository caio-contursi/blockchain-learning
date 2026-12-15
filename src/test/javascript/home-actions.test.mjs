import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasCompletedProfile, homeActions } from '../../main/resources/static/home-actions.js';

const profile = { level: 'beginner', goal: 'curious', time: '15', style: 'reading' };
const home = readFileSync(new URL('../../main/resources/static/home.js', import.meta.url), 'utf8');

test('BIZ-02 a guest with a saved profile in the browser is offered Take, not Retake', () => {
  assert.deepEqual(homeActions({ signedIn: false, onboarding: profile }), { retakeProfile: false });
});

test('BIZ-02 a signed-in account with no profile is offered Take', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: null }), { retakeProfile: false });
});

test('BIZ-02 a signed-in account with a completed profile is offered Retake', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: profile }), { retakeProfile: true });
});

test('BIZ-02 signing out or switching to an account without a profile goes back to Take', () => {
  assert.equal(homeActions({ signedIn: true, onboarding: profile }).retakeProfile, true);
  assert.equal(homeActions({ signedIn: false, onboarding: profile }).retakeProfile, false);
  assert.equal(homeActions({ signedIn: true, onboarding: null }).retakeProfile, false);
});

test('BIZ-02 Home has no Continue card for any account state, recommendation-only included', () => {
  const actions = homeActions({ signedIn: true, onboarding: profile, resume: { route: 'aula-1' }, recommendation: { route: 'lab-hash' } });
  assert.deepEqual(Object.keys(actions), ['retakeProfile']);
  assert.doesNotMatch(home, /home-continue|renderContinue|getResume/);
});

test('BIZ-02 a profile counts as complete with level, goal and time, even when style was skipped', () => {
  assert.equal(hasCompletedProfile({ ...profile, style: null }), true);
  assert.equal(hasCompletedProfile({ level: 'beginner', goal: 'curious' }), false);
  assert.equal(hasCompletedProfile({ level: '', goal: 'curious', time: '5' }), false);
  assert.equal(hasCompletedProfile(null), false);
});

test('ACC-01 a guest is still invited to take the profile quiz, even after a previous visit', () => {
  // retakeProfile false means Home shows "Take my profile quiz", which links to the public #comecar quiz.
  assert.equal(homeActions({ signedIn: false, onboarding: profile }).retakeProfile, false);
  assert.equal(homeActions({ signedIn: false, onboarding: null }).retakeProfile, false);
});
