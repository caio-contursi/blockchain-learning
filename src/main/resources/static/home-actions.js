// Which progress action Home offers (Goal 18, BIZ-02; Operator decision #1122; Goal 23).
// Everyone is invited to take the profile quiz; a signed-in learner with a completed profile is offered
// "Retake my profile quiz" instead. Goal 23 removed the "Continue where you left off" card: saved progress,
// resume inside activities and the workshop recommendation (diagnostic report and Lab) stay.

const REQUIRED_PROFILE_ANSWERS = ['level', 'goal', 'time'];

/** A profile is complete when the three required quiz answers are saved; the style question can be skipped. */
export function hasCompletedProfile(onboarding) {
  return Boolean(onboarding) && typeof onboarding === 'object'
    && REQUIRED_PROFILE_ANSWERS.every((key) => typeof onboarding[key] === 'string' && onboarding[key] !== '');
}

/**
 * @param {{signedIn: boolean, onboarding: object|null}} state
 * @returns {{retakeProfile: boolean}}
 */
export function homeActions({ signedIn, onboarding }) {
  return { retakeProfile: Boolean(signedIn) && hasCompletedProfile(onboarding) };
}
