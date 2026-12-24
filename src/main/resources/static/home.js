import { icon } from './icons.js';
import { message } from './onboarding.js';
import { installAnchorJumps } from './anchors.js';
import { renderFirstDiagnostic } from './first-diagnostic.js';
import { readProgress } from './progress.js';
import { homeActions } from './home-actions.js';
import { DESTINATIONS } from './navigation.js';
import { HERO_VIDEOS, mountHeroBackground } from './hero-carousel.js';

installAnchorJumps();

export function renderHome(container, labRoutes, firstDiagnostic, finishedClasses = null, diagnosticOptions = {}) {
  renderFooter();
  const progress = readProgress();
  const signedIn = Boolean(diagnosticOptions.signedIn);
  // Goal 23 (BIZ-02): no Continue card; Home offers only Take or Retake the profile quiz.
  const actions = homeActions({ signedIn, onboarding: progress.onboarding });
  container.innerHTML = `
    <section class="home-hero apresentacao container" aria-labelledby="home-title">
      <div class="home-hero-content">
        <h1 id="home-title">${message('homePage.title')}</h1>
        <p class="home-hero-lead">${message('homePage.lead')}</p>
        <div class="home-hero-actions">
          <a class="button button-primary home-hero-action" href="#laboratorio">
            ${message('homePage.exploreLab')} ${icon('separator')}
          </a>
          <a class="button button-secondary home-hero-quiz" href="#comecar">
            ${message(actions.retakeProfile ? 'homePage.retakeProfile' : 'homePage.takeProfile')}
          </a>
        </div>
      </div>
    </section>
    <div class="home-content container">
      <section id="home-diagnostic" class="home-diagnostic" aria-labelledby="home-diagnostic-title">
        <h2 class="home-section-title" id="home-diagnostic-title">${icon('clipboard', 'home-section-icon')} ${message('homePage.diagnostic')}</h2>
        <div id="home-diagnostic-body"></div>
      </section>
      <section id="como-funciona" class="home-steps" aria-labelledby="como-funciona-title">
        <h2 class="home-section-title" id="como-funciona-title">${icon('layers', 'home-section-icon')} ${message('homePage.howItWorks')}</h2>
        <ol class="etapas">
          ${message('homePage.steps').map((step, index) => `
            <li class="home-step">
              <span class="home-step-number" aria-hidden="true">${index + 1}</span>
              <h3>${step.title}</h3>
              <p>${step.body}</p>
            </li>`).join('')}
        </ol>
      </section>
    </div>
  `;
  const onState = diagnosticOptions.onState ?? (() => {});
  const stopDiagnostic = renderFirstDiagnostic(container.querySelector('#home-diagnostic-body'), {
    signedIn,
    onState,
  });
  const stopHeroVideos = mountHeroBackground(container.querySelector('.home-hero'), HERO_VIDEOS);
  return () => {
    stopDiagnostic();
    stopHeroVideos();
  };
}

/** Goal 23 (UX-14): logo and three single-column link lists on the page grid, then a divider row with the copyright and the Lab credit. */
export function footerMarkup() {
  const list = (links) => `<ul class="footer-links" role="list">${links.map(([href, text, id]) =>
    `<li><a${id ? ` id="${id}"` : ''} href="${href}">${text}</a></li>`).join('')}</ul>`;
  return `
    <div class="container rodape">
      <div class="footer-about">
        <p class="footer-logo"><span class="brand-mark" aria-hidden="true">${icon('layers')}</span><span>Block<span class="brand-lab">Lab</span></span></p>
      </div>
      <nav class="footer-group" aria-labelledby="footer-menu-title">
        <h2 id="footer-menu-title">${message('footer.menuTitle')}</h2>
        ${list(DESTINATIONS.map(({ id, label }) => [`#${id}`, message(label)]))}
      </nav>
      <nav class="footer-group" aria-labelledby="footer-more-title">
        <h2 id="footer-more-title">${message('footer.moreTitle')}</h2>
        ${list([['#configuracoes', message('settings')]])}
      </nav>
      <section class="footer-group" aria-labelledby="footer-privacy-title">
        <h2 id="footer-privacy-title">${message('footer.privacyTitle')}</h2>
        ${list([['#privacidade', message('privacy'), 'privacy-link']])}
      </section>
    </div>
    <div class="container footer-bottom">
      <p>${message('footer.copyright', { year: new Date().getFullYear() })}</p>
      <p>${message('footer.labCredit')}</p>
    </div>
  `;
}

export function renderFooter() {
  const footer = document.querySelector('#site-footer');
  if (!footer) return;
  footer.innerHTML = footerMarkup();
}

const footerLanguageObserver = new MutationObserver(renderFooter);
footerLanguageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
