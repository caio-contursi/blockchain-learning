// In-page jumps: move focus to the target, scroll it below the sticky header with NAV's 700 ms cancellable scroll,
// and play a short highlight. With reduced motion the jump is instant and there is no highlight (Goal 21, UX-02, UX-05).
import { prefersCalm, scrollToElement } from './navigation.js';

export { prefersCalm };

const HIGHLIGHT_MS = 600;
let installed = false;

export function highlightElement(target) {
  if (!target || prefersCalm()) return;
  target.classList.remove('anchor-highlight');
  void target.offsetWidth;
  target.classList.add('anchor-highlight');
  setTimeout(() => target.classList.remove('anchor-highlight'), HIGHLIGHT_MS);
}

export function jumpToElement(target) {
  if (!target) return Promise.resolve('cancel');
  const done = scrollToElement(target);
  highlightElement(target);
  return done;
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
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const href = link.getAttribute('href');
    const main = document.querySelector('main');
    // Menu/footer link to the page we are already on: no route change happens, so jump to the top of the page content.
    if (link.closest('#navigation, #site-footer') && normalizedHash(href) === normalizedHash(location.hash)) {
      event.preventDefault();
      const panel = main?.querySelector('.painel:not([inert])');
      jumpToElement(panel?.querySelector('h1') ?? main?.firstElementChild ?? main);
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
