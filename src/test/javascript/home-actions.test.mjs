import test from 'node:test';
import assert from 'node:assert/strict';
import { hasCompletedProfile, homeActions } from '../../main/resources/static/home-actions.js';

const profile = { level: 'beginner', goal: 'curious', time: '15', style: 'reading' };
const resume = { route: 'aula-1', activityTitle: 'Lesson 1', completed: 0, total: 7 };
const recommendation = { route: 'lab-hash', title: 'SHA-256 Hash' };

test('BIZ-02 a guest with a saved profile and lesson progress in the browser sees neither action', () => {
  assert.deepEqual(homeActions({ signedIn: false, onboarding: profile, resume, recommendation }),
    { retakeProfile: false, resume: null, recommendation: null });
});

test('BIZ-02 a signed-in account with no progress sees neither action', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: null, resume: null, recommendation: null }),
    { retakeProfile: false, resume: null, recommendation: null });
});

test('BIZ-02 a signed-in account with only a completed profile sees Retake and no Continue', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: profile, resume: null, recommendation: null }),
    { retakeProfile: true, resume: null, recommendation: null });
});

test('BIZ-02 a signed-in account with only an unfinished lesson sees Continue and no Retake', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: null, resume, recommendation: null }),
    { retakeProfile: false, resume, recommendation: null });
});

test('BIZ-02 a signed-in account with only a diagnostic recommendation sees Continue to that workshop', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: null, resume: null, recommendation }),
    { retakeProfile: false, resume: null, recommendation });
});

test('BIZ-02 a signed-in account with a profile and learning activity sees both actions', () => {
  assert.deepEqual(homeActions({ signedIn: true, onboarding: profile, resume, recommendation }),
    { retakeProfile: true, resume, recommendation });
});

test('BIZ-02 signing out hides both actions for the same saved progress', () => {
  const state = { onboarding: profile, resume, recommendation };
  assert.equal(homeActions({ ...state, signedIn: true }).retakeProfile, true);
  assert.deepEqual(homeActions({ ...state, signedIn: false }),
    { retakeProfile: false, resume: null, recommendation: null });
});

test('BIZ-02 switching to an account without progress hides both actions', () => {
  const first = homeActions({ signedIn: true, onboarding: profile, resume, recommendation });
  const second = homeActions({ signedIn: true, onboarding: null, resume: null, recommendation: null });
  assert.equal(first.retakeProfile, true);
  assert.deepEqual(second, { retakeProfile: false, resume: null, recommendation: null });
});

test('BIZ-02 a profile counts as complete with level, goal and time, even when style was skipped', () => {
  assert.equal(hasCompletedProfile({ ...profile, style: null }), true);
  assert.equal(hasCompletedProfile({ level: 'beginner', goal: 'curious' }), false);
  assert.equal(hasCompletedProfile({ level: '', goal: 'curious', time: '5' }), false);
  assert.equal(hasCompletedProfile(null), false);
});

test('ACC-01 a guest is still invited to take the profile quiz, even after a previous visit', () => {
  // retakeProfile false means Home shows "Take my profile quiz", which links to the public #comecar quiz.
  assert.equal(homeActions({ signedIn: false, onboarding: profile, resume: null, recommendation: null }).retakeProfile, false);
  assert.equal(homeActions({ signedIn: false, onboarding: null, resume: null, recommendation: null }).retakeProfile, false);
});
