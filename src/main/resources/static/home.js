import { icon } from './icons.js';
import { learningPathId, message } from './onboarding.js';
import { installAnchorJumps } from './anchors.js';
import { CLASS_ROUTES, labClassId } from './lab-class.js';
import { renderFirstDiagnostic } from './first-diagnostic.js';
import { readLastActivity, readProgress } from './progress.js';
import { homeActions } from './home-actions.js';

installAnchorJumps();

let activeLab = 0;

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
    <section class="home-hero" aria-labelledby="home-title">
      <svg class="home-hero-art" width="1600" height="720" viewBox="0 0 1600 720"
           preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
        <use href="./images/home/hero.svg#hero-background"/>
        <use class="home-chain-line" href="./images/home/hero.svg#hero-link"
             fill="none" stroke="#7ce3d3" stroke-width="3.2" stroke-linecap="round"/>
        <use href="./images/home/hero.svg#hero-blocks"/>
      </svg>
      <div class="home-hero-content">
        <h1 id="home-title">${message('homePage.title')}</h1>
        <a class="button home-hero-action" href="#comecar">
          ${message(actions.retakeProfile ? 'homePage.retakeProfile' : 'homePage.takeProfile')} ${icon('separator')}
        </a>
      </div>
    </section>
    <div class="home-content">
      <section id="home-diagnostic" class="home-diagnostic" aria-labelledby="home-diagnostic-title">
        <h2 class="home-section-title" id="home-diagnostic-title">${icon('clipboard', 'home-section-icon')} ${message('homePage.diagnostic')}</h2>
        <div id="home-diagnostic-body"></div>
      </section>
      ${section('continue', 'play')}
      ${section('labs', 'layers')}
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
  const continuedRoutes = new Set([resume?.route, recommendation?.route]);
  const stopCarousel = renderLabCarousel(container.querySelector('#home-labs'), labRoutes, continuedRoutes);
  const stopIllustrations = observeIllustrations(container);
  return () => {
    stopDiagnostic();
    stopCarousel();
    stopIllustrations?.();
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
    <section class="footer-group" aria-labelledby="footer-privacy-title">
      <h2 id="footer-privacy-title">${message('footer.privacyTitle')}</h2>
      <a id="privacy-link" href="#privacidade">${message('privacy')}</a>
    </section>
    <nav class="footer-group footer-menu" aria-labelledby="footer-menu-title">
      <h2 id="footer-menu-title">${message('footer.menuTitle')}</h2>
      <a href="#inicio">${message('menuHome')}</a>
      <a href="#laboratorio">${message('menuLaboratory')}</a>
      <a href="#avaliacoes">${message('menuAssessments')}</a>
    </nav>
    <nav class="footer-group" aria-labelledby="footer-more-title">
      <h2 id="footer-more-title">${message('footer.moreTitle')}</h2>
      <a href="#configuracoes">${message('settings')}</a>
    </nav>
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

function renderLabCarousel(section, routes, continuedRoutes) {
  const names = message('labNames');
  const descriptions = message('labDescriptions');
  const label = (key, options) => message('homePage.carousel.' + key, options);
  const count = routes.length;
  const position = (index) => label('position', { current: index + 1, total: count });
  section.hidden = false;
  section.setAttribute('role', 'region');
  section.setAttribute('aria-roledescription', label('description'));
  section.querySelector('#home-labs-body').innerHTML = `
    <div class="home-carousel-window">
      ${routes.map((route, index) => `
        <div class="home-lab-slide" role="group" aria-roledescription="${label('slide')}" aria-label="${position(index)}" hidden inert>
          <img src="./images/home/${route.slice(4)}.webp" alt="" width="800" height="500" loading="lazy" decoding="async">
          <div class="home-lab-copy">
            <p class="home-lab-position" aria-hidden="true">${position(index)}</p>
            <h3>${names[index]}</h3>
            <p>${descriptions[index]}</p>
            ${continuedRoutes.has(route) ? '' : `<a class="button button-primary" href="#${route}">
              ${label('open', { name: names[index] })} ${icon('separator')}
            </a>`}
          </div>
        </div>`).join('')}
    </div>
    <div class="home-carousel-toolbar" role="group" aria-label="${label('controls')}">
      <div class="home-carousel-dots">
        ${routes.map((_, index) => `
          <button class="home-carousel-dot" type="button" aria-label="${label('show', { name: names[index] })}"></button>
        `).join('')}
      </div>
    </div>
    <p class="sr-only home-carousel-status" role="status" aria-atomic="true"></p>
  `;

  const track = section.querySelector('.home-carousel-window');
  const slides = [...section.querySelectorAll('.home-lab-slide')];
  const dots = [...section.querySelectorAll('.home-carousel-dot')];
  const status = section.querySelector('.home-carousel-status');
  let gesture;
  let swiped = false;

  function show(index, announce = false) {
    const focusedSlide = slides[activeLab].contains(document.activeElement);
    const focusedDot = dots.includes(document.activeElement);
    activeLab = (index + count) % count;
    // Reveal the destination before moving keyboard focus out of the old slide.
    slides[activeLab].hidden = false;
    slides[activeLab].inert = false;
    if (focusedSlide) (slides[activeLab].querySelector('a') ?? dots[activeLab]).focus();
    if (focusedDot) dots[activeLab].focus();
    for (let i = 0; i < count; i++) {
      const active = i === activeLab;
      slides[i].hidden = !active;
      slides[i].inert = !active;
      if (active) dots[i].setAttribute('aria-current', 'true');
      else dots[i].removeAttribute('aria-current');
    }
    if (announce) status.textContent = label('status', { name: names[activeLab], position: position(activeLab) });
  }

  function navigate(index) {
    show(index, true);
  }

  dots.forEach((dot, index) => dot.addEventListener('click', () => navigate(index)));
  section.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    navigate(activeLab + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  track.addEventListener('pointerdown', (event) => {
    swiped = false;
    if (event.pointerType === 'touch' && event.isPrimary) {
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  track.addEventListener('pointercancel', () => { gesture = undefined; });
  track.addEventListener('pointerup', (event) => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    gesture = undefined;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped = true;
    navigate(activeLab + (dx < 0 ? 1 : -1));
  });
  track.addEventListener('click', (event) => {
    if (swiped && event.detail) event.preventDefault();
  }, { capture: true });

  show(activeLab);
  return () => {};
}

function observeIllustrations(container) {
  const hero = container.querySelector('.home-hero');
  const headings = [...container.querySelectorAll('.home-section-title')];
  if (!('IntersectionObserver' in window)) return;
  const visible = new Set();
  let animatedHeading;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.intersectionRatio >= .6) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    const showHeroMotion = visible.has(hero);
    const nextHeading = showHeroMotion ? null : headings.find(heading => visible.has(heading));
    if (animatedHeading !== nextHeading) {
      animatedHeading?.classList.remove('is-drawing');
      nextHeading?.classList.add('is-drawing');
      animatedHeading = nextHeading;
    }
    hero.classList.toggle('is-drawing', showHeroMotion);
  }, { threshold: .6 });
  observer.observe(hero);
  headings.forEach(heading => observer.observe(heading));
  return () => observer.disconnect();
}
