// Smooth jumps: scroll to the target, play a short highlight, move focus (instant and no animation if the user prefers reduced motion).
const HIGHLIGHT_MS = 600;
let installed = false;

export function prefersCalm() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function highlightElement(target) {
  if (!target || prefersCalm()) return;
  target.classList.remove('anchor-highlight');
  void target.offsetWidth;
  target.classList.add('anchor-highlight');
  setTimeout(() => target.classList.remove('anchor-highlight'), HIGHLIGHT_MS);
}

export function jumpToElement(target) {
  if (!target) return;
  const calm = prefersCalm();
  target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  highlightElement(target);
}

function normalizedHash(hash) {
  return !hash || hash === '#' ? '#inicio' : hash;
}

export function installAnchorJumps() {
  if (installed) return;
  installed = true;
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    const href = link.getAttribute('href');
    const main = document.querySelector('main');
    // Menu/footer link to the page we are already on: no route change happens, so jump to the top of the page content.
    if (link.closest('#navigation, #site-footer') && normalizedHash(href) === normalizedHash(location.hash)) {
      event.preventDefault();
      jumpToElement(main?.firstElementChild ?? main);
      return;
    }
    const id = decodeURIComponent(href.slice(1));
    const target = id && document.getElementById(id);
    // Hash routes (#laboratorio, #lab-hash …) have no element with that id and keep going to the router.
    if (!target || !target.closest('main, footer')) return;
    event.preventDefault();
    jumpToElement(target);
  });
}
