# Goal 18: Home shows Retake and Continue when the learner has progress

- **Covers:** BIZ-01 (NEW), BIZ-02 (NEW), ACC-01, PLT-05, PLT-06
- **Operator decisions:** draft set approved 2026-12-09 (artifact goals-18-24-drafts.md); #1122 approved the meaning of progress for both Home actions.
- **Risk:** Yellow, because Home combines browser state with the current learner’s saved progress.
- **Reverses an Accepted decision:** Goal 4 offered guests a Continue card from a browser visit. This proposal removes that guest card. Goal 13’s learning-started condition is retained and its profile-quiz wording is refined. Goal 4’s public four-step quiz remains available.
- **Branch:** `goal/18-home-progress-rules`

## What should be true

- BIZ-01: A maintainer can find the project’s business rules in `docs/business-rules.md`. Each rule names its requirement or Accepted decision, who it applies to, and the observable outcome. Known gaps and proposed changes are clearly marked.
- BIZ-02, ACC-01: Guests can take the quiz even after a prior visit. “Refazer meu quiz de perfil” / “Retake my profile quiz” requires sign-in and a saved, completed profile. “Continue where you left off” requires the current learner’s saved learning activity and a valid destination.
- PLT-05, PLT-06: The correct controls appear in both languages and in keyboard and screen-reader navigation.

## Steps

- [ ] Document account and guest access, quiz, progress and merge, Lab and class unlocks, assessments, and data handling. Include a Home visibility table and trace conflicting rules to the decisions awaiting approval. (BIZ-01, BIZ-02)
- [ ] Apply both visibility rules to the current learner, including after sign-in, synchronization, account changes and sign-out. Keep the public quiz invitation available. (BIZ-02, ACC-01, PLT-05)
- [ ] Test guests, empty accounts, profile-only, learning-only and combined states, then sign out and switch accounts. Check keyboard and screen-reader access in both languages. (BIZ-02, ACC-01, PLT-05, PLT-06)

**Helper parallel work.** Step 1 can run in parallel after the visibility rule is approved. The Helper owns only the business-rules document. The Lead owns Home and its tests.

## Out of scope

Changes to account creation, the quiz questions, access gates and progress storage.

## Done when

- BIZ-01: Match the document’s access, progress and assessment rules to the register and decisions, including the known legacy diagnostic-gate gap.
- BIZ-02: A returning guest and an empty account see neither control. An account with just a saved profile sees Retake. An account with just an unfinished lesson sees Continue. An account with both sees both. Signing out or switching to an empty account hides both. A synced guest profile qualifies after sign-in.
- ACC-01: Complete all four profile-quiz steps in a private window and return to Home.
- PLT-05: Repeat the Home visibility cases under pt-BR and English.
- PLT-06: Tab through Home and inspect accessible names. Only actions available to the current learner are announced or focusable.

## Requirement matrix (filled by the Reviewer at gate G4)

| ID | Check | Result | Build time |
| --- | --- | --- | --- |
| BIZ-01 | Manual | Met | 2026-12-09T20:08:42Z |
| BIZ-02 | Test | Met | 2026-12-09T20:08:42Z |
| ACC-01 | Test | Met | 2026-12-09T20:08:42Z |
| PLT-05 | Manual | Met | 2026-12-09T20:08:42Z |
| PLT-06 | Manual | Met | 2026-12-09T20:08:42Z |

G4 (#137) approved at `1ae4c68`: coral://artifacts/bb0b629a32a6a7aa227bff0c507dfd5e293678efc601519bb115621de3b850fa

