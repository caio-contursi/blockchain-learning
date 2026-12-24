# Goal 24: Background videos on the Home hero

- **Approved brief:** the Operator's Goal 24 prompt of 2026-12-24, kept below. The Operator approved the prompt as the brief.
- **Covers:** UX-05, UX-06, UX-12, and UX-01 (contrast and layout of the hero).
- **Done when:** on `#inicio` the five videos play in order behind the headline, 1 to 5 and back to 1; they wait on hover and on a focused link or button, pause when nobody can see them, and under reduced motion only the still shows.
- **Branch:** `goal/24-hero-videos`, from `goal/23-blocklab-experience` at `eb1db67` (Goal 23 is not on `main` yet).
- **Risk:** Green. Front end only. No login, JWT, security config, migration or library change.

## Accepted decision it reverses (approved in the prompt)
- Goal 23 D1 (UX-12), six stock photographs in the hero: replaced by five videos. The row becomes `Superseded by 24`, and the Goal 24 row notes that it amends the Goal 22 hero row. Task #178 (the photos) is cancelled.

## Files, in playing order
`src/main/resources/static/videos/home/`: `hero-1-blocks`, `hero-2-mining`, `hero-3-network`, `hero-4-key`, `hero-5-contract`. Each is an `.mp4` (H.264, 1280 x 720, 24 fps, 4 s, no audio, under 1 MB) with a `.webp` still of the same name. The list lives in one constant, `HERO_VIDEOS` in `hero-carousel.js`.

## What to build
1. The videos fill the `.hero-bg` layer behind the headline and buttons, under the `::after` overlay, and play 1 to 5, then 1 again.
2. Two stacked video elements. When one ends, its last frame stays, the next starts and crossfades (`TIMINGS.carouselCrossfadeMs`, 1200 ms). Then the following video loads into the hidden element. Never all five at once.
3. `muted` and `playsInline` are set as properties before `play()`. No controls, sound or picture-in-picture.
4. The still of video 1 shows first and fades to the video once it is really playing. A rejected `play()` keeps the still. A file that fails is skipped. If all fail, the still stays. No console errors.
5. Mouse over the hero, or keyboard focus on a link or button in it: the current video finishes and the next one waits until the mouse or focus leaves. No pause button (Goal 22).
6. Pause at once on a hidden tab, a hero out of view or another page. Resume on return.
7. `prefers-reduced-motion: reduce` or `navigator.connection.saveData`: only the still of video 1, and no video download.
8. Decorative: `aria-hidden="true"` on the layer, `alt=""` on the still, nothing focusable.
9. Cleanup stops the videos and removes their `src`, the listeners and the observer.

**Styles (`home.css`):** `object-fit: cover` and the desktop overlay stay. Below 64rem: `object-position: 78% center` and `linear-gradient(180deg, #17132ccc 0%, #17132cb3 100%)`. White text keeps at least 4.5:1 on every video in both themes.

**Two known traps:** returning to Home focuses the `h1` inside the hero, so only links and buttons may hold. On the Laboratory page the Home panel touches the window's left edge, so visibility is `intersectionRatio > 0` with thresholds `[0, 0.01]`, not `isIntersecting`. (Changed after G4 to `>= 0.01`: a menu slide can stop at a ratio of 0.00003, see the report.)

**Clean up:** the image carousel code, `TIMINGS.carouselIntervalMs` and the six `images/home/*.webp` with their credits rows, if unused. The source of the videos is a question for the Operator; it does not block the rest. `docs/CREDITS.md` and `imageCredits` (en, pt-BR) follow the answer.

## Plan (one writer: the Lead; the tasks share files, so none goes to the Helper)
- **G2 (Reviewer):** check this plan against `AGENTS.md`, the Accepted decisions and the prompt.
- **P1 (UX-05, UX-06, UX-12):** `hero-carousel.js`, `home.js`, `home.css`, `motion.js`, the ten video files, the removed images; `hero-carousel.test.mjs` and `motion.test.mjs`. Check: `node --test`.
- **P2 (UX-01, UX-05, UX-06, UX-12):** `goal21-journeys.cjs`, `goal22-cleanup.cjs` section B, `serve-worktree.cjs` (`.mp4` type), a new `goal24-hero-videos.cjs` with the browser journeys, a measured contrast check and the screenshots. Check: the scripts pass.
- **P3 (UX-05, UX-06, UX-12):** `requirements.md`, `DECISIONS.md`, `CREDITS.md`, i18n credits, all test commands, the `:8080` rebuild with its build time, `goal-24-report.md`.
- **G4 (Reviewer):** verify on `:8080`.

UX-12 was to be Met only once the credits were in. The Operator then said the videos, made with Google Flow, need no credits (#2742).

## Tests
Names start with the requirement ID: order 1 to 5 and back to 1; hold on hover; no hold when the `h1` has focus; pause on the Laboratory page, when scrolled away and on a hidden tab, then resume; reduced motion requests no `.mp4`; a broken file is skipped.

Run `mvn -B -ntp test`, `node --test 'src/test/javascript/*.test.mjs'`, `node scripts/req-coverage.mjs`, and `goal21-journeys.cjs`, `goal22-cleanup.cjs`, `goal22-journeys.cjs`, `goal23-journeys.cjs` and `a11y-smoke.cjs`. Screenshots in `target/e2e/`: each video at 375, 768, 1211 and 1440 px, and the reduced-motion still. Ask the Operator before merging to `main`.
