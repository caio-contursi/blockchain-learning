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
| 4 | Give the four-step profile quiz its own `#comecar` route. Completion and cancellation return to Home, and existing profile data stays available. | Visitors can explore the home page and open the quiz when they are ready. |
| 4 | Show a house icon in the menu at every width. Use `Avaliações` in the Portuguese menu and the full `Avaliações adaptativas` title on the page and browser tab. | The menu fits narrow screens, and the destination retains its full name. |
| 4 | Draw the panoramic hero and six workshop illustrations as original SVGs. Use lazy-loaded WebP copies in the carousel and record their credits in the repository and privacy page. | The home page can load the hero promptly while keeping the six workshop images lightweight and editable. |
| 4 | Play the hero drawing once over 4.8 seconds and animate section headings when they enter the viewport. Show their finished states under reduced motion. | Motion illustrates how blocks connect and respects the visitor's motion preference. |
| 4 | Give the carousel keyboard, swipe and direct slide controls. Pause its six-second autoplay on interaction, hover, focus, hidden tabs or reduced motion. | Visitors can inspect the workshop images at their own pace and reach the active slide by keyboard. |
| 4 | Offer a Continue card from the latest known browser visit for the guest or signed-in learner. Use available synchronized progress to suggest a destination on a new device. Clear the browser marker when the learner clears local data or deletes the account. | Returning learners can find their work without sending browsing history to the server. |
| 4 | Give each home destination one link. Let Continue own its selected destination and keep the other section's content available. Run the live SHA-256 example in the browser and advance facts only on request. | Repeated links stay out of the tab order, and visitors can try hashing without transmitting their input. |
| 5 | Put a four-step tutorial beside the seven playground cards on desktop and above them on mobile. Give each card one destination and show mission progress to signed-in learners. | Visitors can learn how the lab works and find a workshop that matches their progress. |
| 5 | Use one bilingual explanation per control for the help button, screen-reader description and guided tour. Keep simulator labels in Portuguese and mark the language of each explanation. | Learners get consistent guidance through mouse, keyboard, touch and assistive technology. |
| 5 | Remember tutorial and tour completion in the browser, offer replay, and clear the markers on local data clearing or account deletion. | Learners can revisit guidance without sending tutorial history to the server. |
| 5 | Let learners create, edit and remove or restore data in each workshop. Preserve a way to undo removal or restore the reference example where applicable. | Learners can observe the effect of a change and return to a known state. |
| 5 | Keep the browser checks in `src/test/e2e/` and write screenshots to the ignored `target/e2e/` directory. | The checks survive a clean build and can be rerun for future lab changes. |

## Open questions for the operator

No open questions for Goals 3, 4 and 5.
