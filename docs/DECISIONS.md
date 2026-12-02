# BlockLab decisions

| Goal | Decision | Why |
| --- | --- | --- |
| 3 | Backfill verified accounts and assign a stable nickname in V7. Preserve the learner session and any existing full name. | Existing learners keep their progress and can set their first password through recovery. |
| 3 | Require at least 10 characters, upper- and lowercase letters, a digit and a symbol. Enforce BCrypt’s 72 UTF-8 byte limit, check the pinned common-password list on the server and reject passwords containing the nickname or email local part. | Learners get actionable feedback and the server rejects guesses tied to the account or found in common lists. The byte limit prevents BCrypt truncation. |
| 3 | Store passwords with BCrypt cost 12. | The password hash is expensive to guess offline. |
| 3 | Accept 3–20 ASCII letters, digits, underscores or hyphens for nicknames. Block reserved words and use a case-insensitive database constraint. | The same nickname identifies one account even when learners submit different capitalization at the same time. |
| 3 | Give well-formed sign-up and recovery requests a generic `202`. Notify existing account holders by email if someone tries to register with their address. | The API response protects account membership and the owner can learn about unexpected attempts. |
| 3 | Use one-time confirmation and reset links with 24-hour and 30-minute lifetimes. Store only token hashes, scrub link fragments from browser history and queue email after the database commits. | Links have limited exposure and the learner only receives links backed by saved credentials. |
| 3 | Use one error for wrong credentials and compare a dummy BCrypt hash for absent accounts. Limit failed attempts to five per email and network address in 15 minutes and return `Retry-After` during the limit. | The response protects account membership and the limit reduces repeated guesses. |
| 3 | Let confirmation start a session and synchronize guest progress. Keep the header, sign-up and recovery forms available in both languages with keyboard support. | Learners resume their work after confirming the account on the current device. |
| 3 | Display the nickname in the top bar and give the account owner their own full name and email. | The account holder can manage their information while the nickname identifies them in the interface. |
| 3 | Invalidate every session after email recovery. Keep only the active session when the signed-in learner changes the password. Invalidate outstanding reset links in both cases. | A credential change ends other access and prevents reuse of earlier recovery links. |
| 3 | Retire the old passwordless sign-in routes and table in V8. Keep earlier Flyway migrations and cascade deletion to account tokens. | The upgrade works on existing and empty databases, and account deletion clears linked credentials. |
| 3 | Use the existing brand mark as the favicon. | Chrome can load the site icon without a missing-resource error. |
| 3 | Verify the account flow with a disposable PostgreSQL and Mailpit stack alongside the shared local app. | The clean install exercises the full migration sequence and keeps the shared learning data available. |

## Open questions for the operator

No open questions for Goal 3.
