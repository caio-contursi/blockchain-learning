// Which progress actions Home offers (Goal 18, BIZ-02; Operator decision #1122).
// Only a signed-in learner sees them: "Retake my profile quiz" after a completed profile,
// and "Continue where you left off" after saved lesson, Lab or diagnostic activity.
// Everyone else is invited to take the profile quiz.

const REQUIRED_PROFILE_ANSWERS = ['level', 'goal', 'time'];

/** A profile is complete when the three required quiz answers are saved; the style question can be skipped. */
export function hasCompletedProfile(onboarding) {
  return Boolean(onboarding) && typeof onboarding === 'object'
    && REQUIRED_PROFILE_ANSWERS.every((key) => typeof onboarding[key] === 'string' && onboarding[key] !== '');
}

/**
 * @param {{signedIn: boolean, onboarding: object|null, resume: object|null, recommendation: object|null}} state
 * @returns {{retakeProfile: boolean, resume: object|null, recommendation: object|null}}
 */
export function homeActions({ signedIn, onboarding, resume, recommendation }) {
  if (!signedIn) return { retakeProfile: false, resume: null, recommendation: null };
  return {
    retakeProfile: hasCompletedProfile(onboarding),
    resume: resume ?? null,
    recommendation: recommendation ?? null,
  };
}
