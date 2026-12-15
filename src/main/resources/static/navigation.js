// NAV (Goal 21): one place for destinations, navigation ids and phases, the Home/Laboratory panel track,
// the 700 ms cancellable scroll, focus after every change and redirect execution.
// Contracts: docs/goals/goal-21-site-design.md, "Shared contracts, version 1".

export const NAVIGATION_EVENT = 'blocklab:navigation';
export const SCROLL_MS = 700;
const FALLBACK_OFFSET = 88; // 72 px header + 16 px clearance, used if LAY's scroll-padding-top is missing.

/** Menu destinations for the header and footer, in order. Labels are i18n keys, ids are hash routes. */
export const DESTINATIONS = [
  { id: 'inicio', label: 'menuHome', icon: 'house' },
  { id: 'laboratorio', label: 'menuLaboratory', icon: 'layers' },
  { id: 'avaliacoes', label: 'menuAssessments', icon: 'brain' },
  { id: 'carreira', label: 'menuCareer', icon: 'target' },
];

/** Routes shown as a panel of Home's sliding track, and the panel they use. */
const PANEL_VIEWS = new Map([['inicio', 'inicio'], ['laboratorio', 'explorar']]);

export function prefersCalm() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** '#inicio?secao=como-funciona' → { route: 'inicio', params: URLSearchParams }. */
export function parseHash(hash) {
  const raw = String(hash ?? '').replace(/^#/, '');
  const at = raw.indexOf('?');
  return {
    route: at === -1 ? raw : raw.slice(0, at),
    params: new URLSearchParams(at === -1 ? '' : raw.slice(at + 1)),
  };
}

/** 'inicio' | 'explorar' for routes that live on the track, else null. */
export function panelViewFor(route) {
  return PANEL_VIEWS.get(route) ?? null;
}

// ---- Navigation ids and phases (NAV → MOV) ----

let lastId = 0;
let open = null; // { id, type, to } of the navigation still running

function emit(id, type, to, phase, extra) {
  globalThis.dispatchEvent?.(new CustomEvent(NAVIGATION_EVENT, { detail: { id, type, to, phase, ...extra } }));
}

/**
 * Starts a navigation and closes the previous one with its own id (cancel).
 * Returns a handle whose complete/cancel/fail emit once; later calls, or calls after a newer start, do nothing.
 */
export function beginNavigation(type, to) {
  if (open) {
    emit(open.id, open.type, open.to, 'cancel');
    open = null;
  }
  const id = ++lastId;
  const entry = { id, type, to };
  open = entry;
  emit(id, type, to, 'start');
  const close = (phase, extra) => {
    if (open !== entry) return false;
    open = null;
    emit(id, type, to, phase, extra);
    return true;
  };
  return {
    id,
    get current() { return open === entry; },
    complete: () => close('complete'),
    cancel: () => close('cancel'),
    fail: (error) => close('error', { error: String(error?.message ?? error ?? '') }),
  };
}

/** For tests. */
export function resetNavigationState() {
  lastId = 0;
  open = null;
  stopScroll();
}

// ---- Scrolling ----

/** Cubic ease-in-out: 4t³ for the first half, 1 − 4(1 − t)³ for the second. */
export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
}

/** Position at `elapsed` ms of a scroll from start to end lasting `duration` ms. */
export function scrollPosition(start, end, elapsed, duration = SCROLL_MS) {
  const t = duration <= 0 ? 1 : Math.min(Math.max(elapsed / duration, 0), 1);
  return start + (end - start) * easeInOutCubic(t);
}

/** LAY's offset: the computed scroll-padding-top (header + clearance). */
export function anchorOffset(doc = globalThis.document) {
  const root = doc?.documentElement;
  const value = root && globalThis.getComputedStyle ? parseFloat(globalThis.getComputedStyle(root).scrollPaddingTop) : NaN;
  return Number.isFinite(value) && value > 0 ? value : FALLBACK_OFFSET;
}

/** Where the page should stop so `target` sits below the header: clamp(top − offset, 0, max). */
export function scrollTargetFor(target, doc = globalThis.document) {
  const scrolling = doc.scrollingElement ?? doc.documentElement;
  const top = target.getBoundingClientRect().top + globalThis.scrollY;
  const max = Math.max(0, scrolling.scrollHeight - globalThis.innerHeight);
  return Math.min(Math.max(top - anchorOffset(doc), 0), max);
}

let scrollRun = null;
const INTERRUPTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'];

function stopScroll(outcome = 'cancel') {
  if (!scrollRun) return;
  const run = scrollRun;
  scrollRun = null;
  globalThis.cancelAnimationFrame?.(run.frame);
  for (const type of INTERRUPTS) globalThis.removeEventListener?.(type, run.interrupt, { capture: true });
  run.resolve(outcome);
}

/**
 * Scrolls the window to `end` once. A newer scroll, or wheel, touch, pointer or key input, cancels it.
 * With reduced motion it jumps. Resolves 'complete' or 'cancel'.
 */
export function smoothScrollTo(end, { duration = SCROLL_MS } = {}) {
  stopScroll();
  const start = globalThis.scrollY ?? 0;
  if (prefersCalm() || duration <= 0 || Math.abs(end - start) < 1 || !globalThis.requestAnimationFrame) {
    globalThis.scrollTo?.({ top: end, left: 0, behavior: 'instant' });
    return Promise.resolve('complete');
  }
  return new Promise((resolve) => {
    const run = { resolve, frame: 0, interrupt: () => stopScroll('cancel') };
    scrollRun = run;
    for (const type of INTERRUPTS) globalThis.addEventListener(type, run.interrupt, { capture: true, passive: true });
    let began;
    const step = (now) => {
      if (scrollRun !== run) return;
      began ??= now;
      const elapsed = now - began;
      globalThis.scrollTo({ top: scrollPosition(start, end, elapsed, duration), left: 0, behavior: 'instant' });
      if (elapsed >= duration) stopScroll('complete');
      else run.frame = globalThis.requestAnimationFrame(step);
    };
    run.frame = globalThis.requestAnimationFrame(step);
  });
}

// ---- Focus ----

/** Focus once without scrolling; headings get tabindex -1 so they can take focus. */
export function focusTarget(target) {
  if (!target) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

/** Scrolls `target` below the header (anchor navigation with id/phases) and focuses it. */
export async function scrollToElement(target, { focus = true } = {}) {
  if (!target) return 'cancel';
  const nav = beginNavigation('anchor', target.id ? '#' + target.id : '');
  if (focus) focusTarget(target);
  const outcome = await smoothScrollTo(scrollTargetFor(target));
  if (outcome === 'complete') nav.complete();
  else nav.cancel();
  return outcome;
}

// ---- Panels (NAV → LAY, MOV) ----

/**
 * Activates `vista` on a `.janela`: data-vista, opens the destination panel, focuses its heading with preventScroll,
 * then makes the previous panel inert and aria-hidden. `slide(janela, vista)` is MOV's animation (a Promise);
 * without it the switch is instant. Emits panel phases with an id.
 */
export async function activatePanel(janela, vista, { slide, focus = true, heading = 'h1, h2' } = {}) {
  const panels = [...janela.querySelectorAll(':scope > .trilho > .painel')];
  const target = panels.find((panel) => panel.dataset.vista === vista);
  if (!target) return 'error';
  if (janela.dataset.vista === vista) {
    for (const panel of panels) setPanelOpen(panel, panel === target);
    return 'complete';
  }
  const nav = beginNavigation('panel', vista);
  const previous = panels.filter((panel) => panel !== target);
  // MOV's slide measures both panels and sets data-vista itself, so it starts before the panels change.
  let sliding = null;
  try {
    if (slide) sliding = slide(janela, vista);
  } catch (error) {
    sliding = Promise.reject(error);
  }
  janela.dataset.vista = vista;
  setPanelOpen(target, true);
  if (focus) focusTarget(target.querySelector(heading) ?? target);
  for (const panel of previous) setPanelOpen(panel, false);
  try {
    await sliding;
  } catch (error) {
    nav.fail(error);
    return 'error';
  }
  if (!nav.current) return 'cancel';
  nav.complete();
  return 'complete';
}

function setPanelOpen(panel, isOpen) {
  panel.inert = !isOpen;
  panel.toggleAttribute('inert', !isOpen);
  if (isOpen) panel.removeAttribute('aria-hidden');
  else panel.setAttribute('aria-hidden', 'true');
}

// ---- Redirects (AUTH → NAV) ----

/**
 * Carries out AUTH's access decision for the current route. A redirect replaces the history entry once.
 * Returns what the router should do next: 'render' the current route, or 'wait' / 'restricted' / 'retry'.
 */
export function applyAccessDecision(decision, { replace = (hash) => globalThis.history.replaceState(null, '', hash) } = {}) {
  const action = decision?.action ?? 'allow';
  if (action === 'redirect' && decision.to) {
    if (globalThis.location?.hash !== decision.to) replace(decision.to);
    return 'render';
  }
  return action === 'allow' ? 'render' : action;
}

// ---- Mobile menu ----

/**
 * Wires the header menu button: aria-expanded/aria-controls, Escape closes and returns focus to the button,
 * picking an item closes it, and widening past the mobile breakpoint closes it and unlocks scrolling.
 */
export function initMenu({ header, toggle, body, mobileQuery = '(width < 768px)' }) {
  toggle.setAttribute('aria-controls', body.id);
  const setOpen = (isOpen) => {
    header.classList.toggle('is-open', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
    globalThis.document.documentElement.classList.toggle('menu-open', isOpen);
  };
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  toggle.addEventListener('click', () => setOpen(!isOpen()));
  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });
  body.addEventListener('click', (event) => {
    if (event.target.closest('a[href]')) setOpen(false);
  });
  const media = globalThis.matchMedia?.(mobileQuery);
  media?.addEventListener?.('change', (event) => {
    if (!event.matches && isOpen()) setOpen(false);
  });
  return { setOpen, isOpen };
}
