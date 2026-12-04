# Class question bank (Goal 16)

Migration `V16__class_question_bank.sql` adds three columns to `adaptive_questions` and seeds 116 new bilingual questions for the per-class adaptive tests.

| Column | Meaning |
| --- | --- |
| `lab_class` | `lesson1`, `hash`, `block`, `chain`, `distributed`, `tokens` or `coinbase`. `NULL` for the 96 diagnostic items (V10/V11), which stay as they are. |
| `class_step` | Stable step id inside the class that the question exercises (table below). The class UI can use it to link back to that step. |
| `class_test` | `TRUE` for the new items. The first diagnostic and the level-progression assessment skip them (`findByStatusAndClassTestFalse`, `findByClassTestFalseOrderBy…`), so the general bank is unchanged. |

A class test reads its pool with `AdaptiveQuestionRepository.findByLabClassAndClassTestTrueAndStatus(labClass, "ACTIVE")`. `concept_id` is the topic used for ability tracking (for `lesson1` it is `hash`, `block` or `chain`, according to the step).

## Counts

| Class | New items | Levels 1/2/3/4/5 |
| --- | ---: | --- |
| lesson1 | 15 | 3/3/4/3/2 |
| hash | 16 | 3/3/3/4/3 |
| block | 16 | 3/4/4/3/2 |
| chain | 16 | 3/3/4/3/3 |
| distributed | 18 | 3/4/4/4/3 |
| tokens | 17 | 3/3/4/4/3 |
| coinbase | 18 | 3/4/4/4/3 |
| **Total** | **116** | |

Every class has at least 15 new usable items, so no class needs the 20+ diagnostic items of its topic. The pool can optionally add them later by `concept_id`; the first-diagnostic items were not changed or reused.

## Step ids

| Class | Steps |
| --- | --- |
| lesson1 | `intro-hash`, `edit-effect`, `block-fields`, `nonce-role`, `link-check` |
| hash | `empty-input`, `fixed-length`, `avalanche`, `reference-compare`, `determinism` |
| block | `difficulty`, `nonce-search`, `block-fields`, `verify`, `reset` |
| chain | `previous-link`, `tamper`, `cascade-mine`, `add-remove`, `check` |
| distributed | `compare-tips`, `majority`, `fork`, `add-remove-peer`, `sync` |
| tokens | `tx-fields`, `amount-edit`, `participants`, `order`, `add-remove` |
| coinbase | `reward`, `balances`, `solvency`, `edit-reward`, `undo` |

Goal 15 (class steps) should reuse these ids, or add a mapping if its steps are named differently.

## Item parameters

Each item has `guessing_c = 0.25`, `discrimination_a` between 0.9 and 1.4, and `difficulty_b` near −2, −1, 0, 1 or 2 for levels 1 to 5 (±0.15). The nightly recalibration adjusts `a` and `b` from anonymous answers. The correct option is spread evenly over the four positions inside each class (within one or two of the same count), and the correct option is the longest one in about a quarter of the items, in both languages. `difficulty_b` varies by up to ±0.15 inside each level. Every distractor carries an ID from [the misconception catalogue](misconceptions.md). Questions use fictional data and what the learner does in that class's tool, as in the [question guide](question-guide.md).

## Tests

`ClassQuestionBankTest` checks balanced answer positions per class, that the correct option is the longest in only 10–40% of the items (PT and EN), distinct `difficulty_b` values inside each level, four distinct English options, catalogue-only tags, at least 15 usable questions per class and at least 100 in total, all five levels per class, both languages and four distinct options on every row, catalogue tags on every distractor and none on the answer, and that the diagnostic bank is untouched.

## Class test API (Goal 16)

All routes need a signed-in learner (`Authorization: Bearer ...`). `labClass` is one of the seven class ids above.

| Route | What it does |
| --- | --- |
| `GET /api/class-tests` | One row per class: `classFinished`, `status` (`not_started`, `in_progress`, `completed`), `answeredCount`, `scorePercent` of the last completed test. |
| `POST /api/class-tests/{labClass}` | Starts the test, or resumes the one in progress. `403` until the class is finished, `404` for an unknown class. A completed test is returned again (with its report); `?retake=true` starts a new one. |
| `GET /api/class-tests/{labClass}/current` | The pending question (or the finished result). |
| `POST /api/class-tests/{labClass}/answer` | Body `{questionId, selectedOption, responseTimeMs, optionSwitches, confidence?}`. `409` if `questionId` is not the pending question. Returns the next question, or the review and report after the 15th answer. |

- **Live choice.** Each next question comes from the class bank after the previous answer (`ClassItemSelector`): questions are spread over the class steps first, then the most informative item for the learner's ability wins (3PL information), with a 1.35× bonus for items whose wrong options carry a misconception the learner just showed. No item repeats inside a run, and exactly 15 are asked.
- **Starting ability.** Each topic starts from the learner's diagnostic ability (`learner_concept_mastery.theta`, sd 1) instead of 0. Class-test answers are stored as telemetry but do not rewrite the learner's concept mastery.
- **Pause and resume.** The run is saved after every answer (`assessment_runs`, type `CLASS_TEST`, `focus_concept` = class id, migration `V19`). Closing the page pauses the test; `POST` or `GET .../current` returns the same pending question.
- **Unlock.** `ClassProgress.isFinished(userId, labClass)` decides whether the class is finished. Goal 15's server table (#103) must provide a `ClassProgress` bean; with no bean, every class is locked.
- **Result.** `report` holds score, level, per-step `answered/correct/mastered` (a step is mastered with at least 66% correct), `masteredSteps`, `practiceSteps` and the top three misconception tags; `review` explains each answer and names its step.
