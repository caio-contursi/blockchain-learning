# Goal 24 report: background videos on the Home hero

- **Branch:** `goal/24-hero-videos` (from `goal/23-blocklab-experience` at `eb1db67`)
- **Brief:** [goal-24-hero-videos.md](goal-24-hero-videos.md), G2 approved by the Reviewer (#2745)
- **G4:** blocked at `36f0f6e` on two UX-05 bugs (#2752); approved at `a1d8a5c` after the fixes (#2757). The changes after it (`857fb8d` and the close-out commit) were checked by the Lead only.
- **Build on :8080:** done without Docker. The Operator turned the Windows hypervisor off on purpose and asked for another method (#2759), so Docker is not used. `857fb8d` was packaged as the jar the Dockerfile also builds (2026-12-24 17:25:15 BRT) and runs on `:8080` against a new, empty PostgreSQL 16.11, where all 21 migrations applied. The container itself was not rebuilt: the image and Compose were not tested, and neither was the data in the old Docker volume.

Status per item: **done** = as the brief says; **changed** = done, with a difference explained; **blocked** = waits for someone.

| Item | Status | What changed |
| --- | --- | --- |
| Setup | done | Branch, brief, the ten files committed, photo task #178 cancelled. The Goal 23 photo row is `Superseded by 24`; the Goal 24 row amends the Goal 22 hero row. |
| 1. Order | done | `HERO_VIDEOS` in `hero-carousel.js`; plays 1 to 5, then 1. |
| 2. Two players | changed | The next video fades in on top of the last frame, which stays fully visible until the fade ends, so the picture never dims halfway. The file after it loads only then. |
| 3. Silent | done | `muted` and `playsInline` are properties set before `play()`; no controls, picture-in-picture or `autoplay` attribute. |
| 4. Still and failures | changed | The still of video 1 stays under the videos instead of being hidden, so any failure shows it. A refused `play()`, a broken file and five broken files are tested. |
| 5. Hold | changed | As asked. A tap on a touch screen does not count as a hover, because no "leave" event follows it. |
| 6. Pause | changed | Hidden tab, scrolled away, Laboratory page. The hero counts as seen from 1% up (`intersectionRatio >= 0.01`) instead of the brief's `> 0`, because a menu slide can stop at a ratio of 0.00003 and the videos kept playing unseen. Nothing new downloads while paused. Both were found by the Reviewer in G4 on `36f0f6e`. No video downloads before the hero is first seen, for example on a direct link to the Laboratory. |
| 7. Reduced motion, data saver | done | Only the still, no video element and no `.mp4` request. |
| 8. Decorative | done | `aria-hidden="true"`, `alt=""`, nothing takes focus. |
| 9. Cleanup | done | Videos stopped, `src` removed, listeners and observer gone. |
| Styles | done | Lighter overlay and `object-position: 78% center` below 64rem. |
| Clean up | done | Removed the image carousel code, `TIMINGS.carouselIntervalMs`, the six `images/home/*.webp` with their credits rows, and the unused Goal 4 carousel styles and strings. Their SVG sources in `docs/assets/home/` and the unused `images/home/hero.svg` stay. |
| Credits | changed | The videos were made with Google Flow and need no credits, says the Operator (#2742). `docs/CREDITS.md` has no row for them, and the outdated `imageCredits` line about the old illustrations is gone from the privacy page and both languages. |
| `:8080` rebuild | changed | A packaged build on PostgreSQL 16 instead of the container. See above. |

**Also changed:** a menu slide away from Home copies the page. A copied video would be blank and download again, so `capturePage` in `motion.js` puts the frame on screen into the copy.

## Contrast of the hero text
Measured on screenshots with the text hidden: the worst pixel behind each line, on every video at four moments, in both themes. The minimum is 4.5:1.

| Width | 320 | 375 | 768 | 1023 | 1211 | 1440 |
| --- | --- | --- | --- | --- | --- | --- |
| Lowest ratio | 7.95 | 8.04 | 7.88 | 8.35 | 8.35 | 8.35 |

8.35 is the purple label on the white quiz button, so the white text is above it at those widths.

## Tests
Run again on 2026-12-24 for the close-out. The browser checks ran on the packaged build with PostgreSQL 16.

| Check | Result |
| --- | --- |
| `mvn -B -ntp test` | 103/103 |
| `node --test 'src/test/javascript/*.test.mjs'` | 96/96 |
| `node scripts/req-coverage.mjs` | passed |
| `goal24-hero-videos.cjs` (new) | 20/20 playback, 6/6 contrast |
| `goal21-journeys.cjs` | 12/12 |
| `goal22-cleanup.cjs` | 21/21 |
| `goal22-journeys.cjs` | 9/9 |
| `goal23-journeys.cjs` | 14/14 |
| `goal23-profile.cjs` | 11/11 |
| `goal23-diagnostic.cjs` | 6/6, with the older 40-question report that used to be skipped |
| `a11y-smoke.cjs` | passed |

The six menu-slide checks fail on the player of `36f0f6e`, and the three that leave during the fade also fail with only the first fix. In one run on a busy computer two of them failed on a fixed 900 ms wait; they now wait for the pause itself, up to 3 s. The pause came within 0.5 s of the click with the browser slowed 12 times.

In the close-out the 1211 px Laboratory check failed once (19/20) on the same kind of fixed 900 ms wait, seconds after the app had started and with two other suites running. The failure did not come back: in 296 more switches under load, or with a slow server, every video had paused. The cause is therefore not proven; a stalled browser is the likely one. That check now waits for the pause itself too, up to 3 s, and passed 20/20 in the same mix.

The hidden tab is simulated in the browser check, and iPhone low-power mode is simulated by refusing `play()`; neither was tried on a real phone. `goal22-journeys.cjs` now ignores the hero background when it looks for page animations.

**Screenshots:** `src/test/e2e/target/e2e/goal24-hero-<video>-<width>.png` at 375, 768, 1211 and 1440 px, and `goal24-hero-reduced-motion-375.png` and `-1440.png`.
