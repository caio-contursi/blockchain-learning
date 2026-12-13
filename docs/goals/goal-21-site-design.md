# Goal 21: BlockLab adopts SocialTrade's motion, layout, navigation and sign-in patterns

- **Covers:** UX-01 to UX-10 (NEW, one per scenario T01 to T10 of the Operator's prompt), PLT-05, PLT-06, ACC-02, ACC-03, ACC-08
- **Operator request (2026-12-12):** "change the design of the website" using the multi-agent prompt "Multi-agent prompt for frontend implementation". The prompt asks for four agents working in parallel: MOV (motion), LAY (layout), NAV (navigation) and AUTH (sign-in). It is the reference for every rule below. The source patterns come from SocialTrade revision `a59082e` (`frontend/src`).
- **Risk:** Amber.
  - The sign-in flow and the client session change. This is front end only: no change to `SecurityConfig`, JWT, endpoints or migrations.
  - No new library. The front end stays plain JavaScript modules.
- **Reverses an Accepted decision:** found during integration. The 5 s carousel and the removed hero drawing replace parts of three Goal 4 decisions; asked of the Operator in #1307.
  - Hash routes stay and no route is renamed (AGENTS.md).
  - Home and the Laboratory stay public (Decision 19).
  - The pop-up sign-in window is replaced by the `#entrar` page. That is a design change, not a reversed decision.
- **Branch:** `goal/21-site-design`, based on `goal/20-swagger-dev` at `1e47135`.
- **Baseline at `1e47135`:** `mvn -B -ntp test` 93/93, `node --test` 27/27, req-coverage passes, git clean.

## How the prompt maps onto BlockLab

BlockLab is a single page with hash routes (`#inicio`, `#laboratorio`, `#entrar`, …). It has no React, Next.js or path router, so the prompt's paths become hash routes. The Portuguese CSS names from the prompt are kept where they fit BlockLab's mixed naming.

| Prompt | BlockLab |
| --- | --- |
| `/` with stacked sections | `#inicio`: hero with the carousel, then Diagnostic, Continue and "How it works" sections |
| `/#processo` | `#inicio?secao=como-funciona`. The `?` part is already ignored by `resolveRoute`, so no route is renamed. |
| Explore view `/?explorar=itens#itens` | `#laboratorio`: the Lesson 1 and six-simulator catalog becomes the second panel of Home's sliding track. Opening it from Home slides; a direct link opens it straight away. |
| `/entrar` | `#entrar`, a full page with a 40% intro and a 60% form on wide screens. Sign-in, sign-up and "forgot password" move from the pop-up into this page. |
| `/entrar?proximo=%2Fpainel%2Fperfil` | `#entrar?proximo=%23configuracoes`: `proximo` holds an encoded hash route |
| Protected area `/painel/**` | Routes that need a session: `#diagnostico-adaptativo`, `#avaliacoes`, `#configuracoes` and `#painel`. `#painel` is Admin/Dev only, so another user gets "restricted access" (403). Corrected during integration: `#diagnostico` opens the public Home diagnostic section, Goal 14, so it stays public. |
| Default destination after sign-in | Today's rule (`afterLoginHash`): `#primeiro-diagnostico` until the first diagnostic is done, then `#inicio` |
| Allowed `proximo` | The protected routes above, `#aula-1`, every `#lab-*` route, and those routes with `?step=finish` (save a finished class). Anything else falls back to the default. |
| Hero carousel | Crossfade of the six existing simulator images (`images/home/*.webp`), every 5 s, with pause/play, previous and next. It starts paused with reduced motion. It replaces Home's current lab carousel, whose job moves to the catalog panel. |
| Theme switch | The existing light/dark switch gets the 300 ms thumb slide |
| Account types | Not applicable: everyone signs up as a learner, and Admin/Dev is assigned (Goal 20) |
| Branding | BlockLab's existing colours, fonts, logo and both languages. Nothing from SocialTrade's brand, images or text. |

## What should be true

- **UX-01 (T01):**
  - At 320, 375, 768, 1024, 1280 and 1440 px, at 200% zoom, and just below and above each breakpoint, there is no sideways scroll, text stays readable and controls stay reachable.
  - Header, hero, sections and footer share one container: `--largura` 80rem, `--margem` 1.25/2/3rem.
- **UX-02 (T02):**
  - The mobile menu has `aria-expanded` and `aria-controls`. Escape closes it and returns focus to the button.
  - Picking a section puts its heading just below the sticky 72 px header (`--deslocamento-ancora`).
  - Resizing with the menu open unlocks scrolling.
- **UX-03 (T03):**
  - `#laboratorio` opened directly, reloaded, and reached with Back/Forward always shows the right panel, menu item, focus and URL.
  - Only the active panel can be tabbed into (`inert` + `aria-hidden` on the other).
  - Height adjusts both ways, and there is one history entry per choice.
- **UX-04 (T04):**
  - Every navigation gets an id and emits `start`, `complete`, `cancel` or `error`.
  - A late event from an older navigation never hides the newest one's indicator or screen.
  - Failure offers a retry.
- **UX-05 (T05):**
  - Wheel, touch or keys stop a programmatic scroll.
  - With reduced motion, panel and route changes are instant, the loading text stays readable, and the carousel starts paused.
- **UX-06 (T06):**
  - Slow data shows a skeleton that reserves its space and clears `aria-busy` when done; the rest of the page stays usable.
  - Carousel pause, previous and next work from the keyboard.
- **UX-07 (T07):**
  - On a phone, opening `#configuracoes` signed out replaces the entry with `#entrar?proximo=%23configuracoes`. After sign-in the learner lands on `#configuracoes`, and Back skips the sign-in page.
  - An external or looping `proximo` (`//evil.example`, `https:…`, `#entrar…`, backslashes, control characters) falls back to the default.
- **UX-08 (T08):**
  - An empty submit focuses the first invalid field; errors use `aria-describedby` and `aria-invalid`.
  - A double click sends one request.
  - Rejected credentials keep the nickname and re-enable the form.
- **UX-09 (T09):**
  - Restoring a session tells apart three cases:
    - Network failure: a retry is offered, and a successful retry restores access.
    - 403: the session is kept and the page explains the restriction.
    - 401 for the current session: the session is cleared and the learner returns to `#entrar`.
- **UX-10 (T10):**
  - After sign-out, Back shows no private content.
  - A late response (success or 401) from the previous account's session version is ignored: the new user, destination and indicator stay.
- **Kept:**
  - PLT-05: every new string is in `en.json` and `pt-BR.json`.
  - PLT-06: keyboard and screen-reader support.
  - ACC-02 and ACC-03: Home, Lesson 1 and the six simulators stay public.
  - ACC-08: the nickname stays in the header.
  - Anders Brownworth's credit stays on the Lab.

## Shared contracts, version 1

| Producer → consumer | Contract |
| --- | --- |
| LAY → NAV | `:root { --topo: 4.5rem; --deslocamento-ancora: calc(var(--topo) + 1rem); scroll-padding-top: var(--deslocamento-ancora); }`. NAV reads `getComputedStyle(document.documentElement).scrollPaddingTop`; LAY updates `--topo` if the header height changes. |
| NAV → MOV | `window` event `blocklab:navigation`, with `detail = { id, type: 'anchor' \| 'panel' \| 'route', to, phase: 'start' \| 'complete' \| 'cancel' \| 'error' }`. Ids rise by one. NAV owns position and focus; MOV owns what the user sees. |
| NAV → LAY, MOV | Markup: `.janela[data-vista="inicio"\|"explorar"] > .trilho > .painel[data-vista=…]`. The inactive panel has `inert` and `aria-hidden="true"`. NAV sets `data-vista`, URL, focus and aria; LAY sizes the inside; MOV moves the track. |
| AUTH → NAV | `session.js` exports `accessDecision(route)`, which returns `{ action: 'wait' \| 'allow' \| 'redirect' \| 'restricted' \| 'retry', to? }`, plus `safeReturnRoute(raw)` (an allowed `#route`, or `null`) and `sessionVersion()`. NAV replaces history once per redirect. |
| AUTH → MOV, LAY | The form sets `aria-busy="true"` and `data-pending` while sending. The session exposes `state: 'checking' \| 'signed-in' \| 'signed-out' \| 'offline'` through the `blocklab:session` event. MOV gives `showSkeleton(region)` and `hideSkeleton(region)`; LAY gives `.auth-shell`, `.auth-intro` and `.auth-form-area`. |

Contract changes go through the Orchestrator. It records the new version here and tells the consumers.

## Workstreams (all four in parallel, one writer per file)

| ID | Owner | Writes only | Delivers |
| --- | --- | --- | --- |
| MOV | Helper | `motion.js`, `motion.css`, `hero-carousel.js` (new), `src/test/javascript/motion.test.mjs` | Global indicator (overlay, 9 px blur, 52 px spinner, 220/850/340 ms, 10 s safety timeout, minimum time configurable, 0 by default). Skeletons, the track slide (780 ms `cubic-bezier(.22,1,.36,1)`), page fade (180/340 ms, 22 px), the 2 px menu underline (220 ms), and the carousel (5 s, 1200 ms crossfade, pause/next/previous). Reduced motion throughout. Timings live in `TIMINGS` in `motion.js`. |
| LAY | Helper (reassigned from the Planner, which is read-only) | `layout.css` (new), `home.css`, `lab-home.css`, `src/test/e2e/goal21-viewports.cjs` | Container and grid, breakpoints 40/48/64/80rem, sticky 72 px header with `1fr auto 1fr` on wide screens, heading `clamp`s, 64–96 px section spacing, 32/16 px radii, `.auth-shell` 40/60, footer grid, `--deslocamento-ancora`. Screenshots at the six widths. |
| NAV | Orchestrator (a new member could not be launched, so NAV runs alongside integration) | `navigation.js` (new), `anchors.js`, `src/test/javascript/navigation.test.mjs` | One destination list for desktop and mobile menus. Panel switch (focus heading with `preventScroll`, then `inert` on the old panel). The 700 ms cubic scroll, cancelled by wheel, touch or keys. The `blocklab:navigation` events, Back/Forward without new entries, the menu's Escape and focus, and redirect execution. |
| AUTH | Lead Developer | `auth.js`, `auth-ui.js`, `session.js` (new), `validation.js`, `auth.css` (new), `src/test/javascript/session.test.mjs` | The `#entrar` page (sign-in, sign-up, forgot password, GitHub button, show-password control, autocomplete). The session provider with a version number, `accessDecision`, and `safeReturnRoute` validation. 401/403/offline handling, and sign-out that clears private data and replaces the entry with `#entrar`. |
| Integration | Orchestrator | `index.html`, `routes.js`, `app.js`, `home.js`, `styles.css`, `i18n/en.json`, `i18n/pt-BR.json`, `src/test/e2e/goal21-journeys.cjs`, `docs/**` | Mounts each module once, wires AUTH → NAV → MOV, adds i18n keys (agents send their keys as a list), journeys T01 to T10, the rebuild and the report |

- Each agent works in its own git worktree on branch `goal/21-<id>` (`mov`, `lay`, `nav`, `auth`), cut from the brief commit on `goal/21-site-design`.
- Each agent commits only its files and reports the commit, the checks it ran, and any snippets for the shared files. The Orchestrator merges.
- Until a dependency lands, agents test against mocks that follow the contracts.

## Done when

- The six simulator pages, Lesson 1 and the assessments work exactly as before, inside the new layout.
- `mvn -B -ntp test`, `node --test 'src/test/javascript/*.test.mjs'` and `node scripts/req-coverage.mjs` pass.
- `goal21-journeys.cjs` and `goal21-viewports.cjs` pass on the rebuilt `:8080`. The build time is posted.
- The report has one row per T01–T10: status, evidence, what was seen, and what is left and who owns it. It names where timings (`motion.js` `TIMINGS`), breakpoints (`layout.css`), destinations (`navigation.js` and `routes.js`) and session rules (`session.js`) are configured. It goes to the Operator for review together with desktop and phone screenshots in both languages.
- The Reviewer approves at G4.

## Out of scope

- Backend, security config, JWT and migrations.
- New libraries, a framework, or a build step.
- SocialTrade's brand, images or text.
- Account-type selection.
