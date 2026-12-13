import { icon } from './icons.js';
import { learningPathId, message } from './onboarding.js';
import { installAnchorJumps } from './anchors.js';
import { CLASS_ROUTES, labClassId } from './lab-class.js';
import { renderFirstDiagnostic } from './first-diagnostic.js';
import { readLastActivity, readProgress } from './progress.js';
import { homeActions } from './home-actions.js';
import { DESTINATIONS } from './navigation.js';
import { HERO_SLIDES, mountHeroCarousel } from './hero-carousel.js';

installAnchorJumps();

export function renderHome(container, labRoutes, firstDiagnostic, finishedClasses = null, diagnosticOptions = {}) {
  renderFooter();
  const progress = readProgress();
  const signedIn = Boolean(diagnosticOptions.signedIn);
  const actions = homeActions({
    signedIn,
    onboarding: progress.onboarding,
    resume: getResume(progress, labRoutes, finishedClasses),
    recommendation: workshopRecommendation(firstDiagnostic?.recommendedConceptId, labRoutes),
  });
  const { resume } = actions;
  let { recommendation } = actions;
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
      <div class="home-hero-gallery" id="home-hero-carousel"></div>
    </section>
    <div class="home-content container">
      <section id="home-diagnostic" class="home-diagnostic" aria-labelledby="home-diagnostic-title">
        <h2 class="home-section-title" id="home-diagnostic-title">${icon('clipboard', 'home-section-icon')} ${message('homePage.diagnostic')}</h2>
        <div id="home-diagnostic-body"></div>
      </section>
      ${section('continue', 'play')}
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
    onState: (state) => {
      onState(state);
      // A learner who finishes the diagnostic on Home gets the recommended workshop right away.
      const finished = homeActions({
        signedIn,
        onboarding: null,
        resume,
        recommendation: workshopRecommendation(state.report?.recommendedConceptId, labRoutes),
      }).recommendation;
      if (finished && !recommendation) {
        recommendation = finished;
        renderContinue(container.querySelector('#home-continue'), resume, recommendation);
      }
    },
  });
  if (resume || recommendation) renderContinue(container.querySelector('#home-continue'), resume, recommendation);
  const stopCarousel = mountHeroCarousel(container.querySelector('#home-hero-carousel'), heroSlides(), heroCarouselLabels());
  return () => {
    stopDiagnostic();
    stopCarousel?.();
  };
}

function workshopRecommendation(conceptId, labRoutes) {
  const route = `lab-${conceptId}`;
  return conceptId && labRoutes.includes(route)
    ? { route, title: message('labNames')[labRoutes.indexOf(route)] }
    : null;
}

function renderFooter() {
  const footer = document.querySelector('#site-footer');
  if (!footer) return;
  footer.innerHTML = `
    <div class="container rodape">
    <section class="footer-group" aria-labelledby="footer-privacy-title">
      <h2 id="footer-privacy-title">${message('footer.privacyTitle')}</h2>
      <a id="privacy-link" href="#privacidade">${message('privacy')}</a>
    </section>
    <nav class="footer-group footer-menu" aria-labelledby="footer-menu-title">
      <h2 id="footer-menu-title">${message('footer.menuTitle')}</h2>
      ${DESTINATIONS.map(({ id, label }) => `<a href="#${id}">${message(label)}</a>`).join('')}
    </nav>
    <nav class="footer-group" aria-labelledby="footer-more-title">
      <h2 id="footer-more-title">${message('footer.moreTitle')}</h2>
      <a href="#configuracoes">${message('settings')}</a>
    </nav>
    </div>
  `;
}

const footerLanguageObserver = new MutationObserver(renderFooter);
footerLanguageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

function section(name, iconName) {
  return `
    <section id="home-${name}" aria-labelledby="home-${name}-title" hidden>
      <h2 class="home-section-title" id="home-${name}-title">
        ${icon(iconName, 'home-section-icon')} ${message('homePage.' + name)}
      </h2>
      <div id="home-${name}-body"></div>
    </section>
  `;
}

function getResume(progress, labRoutes, finishedClasses) {
  const { onboarding, lessons } = progress;
  const activities = ['lesson-1', ...labRoutes];
  const visited = activities.filter(id => lessons[id] === 'started' || lessons[id] === 'complete');
  if (finishedClasses?.length) {
    const latest = CLASS_ROUTES.findIndex(route => labClassId(route) === finishedClasses[0]);
    const ordered = [...CLASS_ROUTES.slice(latest + 1), ...CLASS_ROUTES.slice(0, latest + 1)];
    const route = ordered.find(candidate => !finishedClasses.includes(labClassId(candidate)));
    if (!route) return null;
    const path = learningPathId(onboarding);
    return {
      route,
      activityTitle: route === 'aula-1' ? message('lesson') : message('labNames')[labRoutes.indexOf(route)],
      pathTitle: path ? message('paths.' + path)[0] : message('home'),
      statusKey: 'homePage.nextActivity',
      completed: finishedClasses.length,
      total: CLASS_ROUTES.length,
    };
  }
  if (!visited.length) return null;
  const recent = readLastActivity();
  const hasRecentVisit = visited.includes(recent);
  const activity = hasRecentVisit ? recent : visited.find(id => lessons[id] === 'started') ?? visited[0] ?? 'lesson-1';
  const path = learningPathId(onboarding);
  return {
    route: activity === 'lesson-1' ? 'aula-1' : activity,
    activityTitle: activity === 'lesson-1' ? message('lesson') : message('labNames')[labRoutes.indexOf(activity)],
    pathTitle: path ? message('paths.' + path)[0] : message('home'),
    statusKey: hasRecentVisit ? 'homePage.lastActivity' : 'homePage.nextActivity',
    completed: finishedClasses?.length ?? visited.filter(id => lessons[id] === 'complete').length,
    total: activities.length,
  };
}

function renderContinue(section, resume, recommendation) {
  const sameWorkshop = recommendation && resume?.route === recommendation.route;
  section.querySelector('#home-continue-body').innerHTML = `
    ${resume ? `<div class="home-continue-card">
      <div>
        <h3 id="path-title">${resume.pathTitle}</h3>
        <p class="home-continue-activity">${message(resume.statusKey, { name: resume.activityTitle })}</p>
        ${sameWorkshop ? `<p class="home-continue-activity">${message('firstDiagnostic.report.recommendationBadge')}</p>` : ''}
        <label for="home-learning-progress">${message(resume.progressKey ?? 'homePage.learningProgress', resume)}</label>
        <progress id="home-learning-progress" max="${resume.total}" value="${resume.completed}"></progress>
      </div>
      <a class="button button-primary" href="#${resume.route}">
        ${message(resume.actionKey ?? 'homePage.resume')} ${icon('separator')}
      </a>
    </div>` : ''}
    ${recommendation && !sameWorkshop ? `
      <div class="home-continue-card home-recommended-workshop">
        <div>
          <h3>${recommendation.title}</h3>
          <p class="home-continue-activity">${message('firstDiagnostic.report.recommendationBadge')}</p>
        </div>
        <a class="button button-primary" href="#${recommendation.route}">
          ${message('firstDiagnostic.report.openLab', { lab: recommendation.title })} ${icon('separator')}
        </a>
      </div>` : ''}
  `;
  section.hidden = false;
}

/** The six simulator images, crossfaded in the hero (MOV's carousel), captioned with the lab names. */
function heroSlides() {
  const names = message('labNames');
  return HERO_SLIDES.map((slide, index) => ({ ...slide, caption: names[index] }));
}

function heroCarouselLabels() {
  return {
    region: message('heroCarousel.region'),
    previous: message('heroCarousel.previous'),
    next: message('heroCarousel.next'),
    pause: message('heroCarousel.pause'),
    play: message('heroCarousel.play'),
    caption: (index, total, slide) => message('heroCarousel.caption', { name: slide.caption, n: index + 1, total }),
    goTo: (index, total, slide) => message('heroCarousel.goTo', { name: slide.caption, n: index + 1, total }),
  };
}
