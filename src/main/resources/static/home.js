import { icon } from './icons.js';
import { learningPathId, message } from './onboarding.js';
import { readLastActivity, readProgress } from './progress.js';

let activeLab = 0;
let carouselPaused = false;
let factIndex = 0;

export function renderHome(container, labRoutes, firstDiagnostic) {
  renderFooter();
  const progress = readProgress();
  const diagnosticPending = firstDiagnostic && firstDiagnostic.status !== 'completed';
  const resume = diagnosticPending ? {
    route: 'primeiro-diagnostico',
    pathTitle: message('firstDiagnostic.title'),
    activityTitle: '',
    statusKey: firstDiagnostic.status === 'not_started' ? 'firstDiagnostic.overview' : 'firstDiagnostic.paused',
    progressKey: 'firstDiagnostic.answered',
    actionKey: 'firstDiagnostic.resume',
    completed: firstDiagnostic.answeredCount,
    total: firstDiagnostic.totalQuestions,
  } : getResume(progress, labRoutes);
  const recommendedRoute = `lab-${firstDiagnostic?.recommendedConceptId}`;
  const recommendation = labRoutes.includes(recommendedRoute) ? {
    route: recommendedRoute,
    title: message('labNames')[labRoutes.indexOf(recommendedRoute)],
  } : null;
  container.innerHTML = `
    <section class="home-hero" aria-labelledby="home-title">
      <svg class="home-hero-art" width="1600" height="720" viewBox="0 0 1600 720"
           preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
        <use href="./images/home/hero.svg#hero-background"/>
        <use class="home-chain-line" href="./images/home/hero.svg#hero-link"
             fill="none" stroke="#7ce3d3" stroke-width="3.2" stroke-linecap="round"/>
        <use href="./images/home/hero.svg#hero-blocks"/>
        <g class="home-hero-hash" transform="translate(1044 609)">
          <rect width="204" height="42" rx="10" fill="#1d1739" stroke="#a58be9" stroke-opacity=".64"/>
          <path d="M18 18h13m-13 6h13m-8-10-4 14m12-14-4 14" fill="none" stroke="#92f0df" stroke-width="1.5"/>
          <text x="43" y="27" class="home-hash-frame home-hash-first">8ea1…b42c</text>
          <text x="43" y="27" class="home-hash-frame home-hash-second">09bc…fd35</text>
          <text x="43" y="27" class="home-hash-frame home-hash-final">6c82…91e0</text>
        </g>
      </svg>
      <div class="home-hero-content">
        <p class="home-hero-eyebrow">${message('homePage.eyebrow')}</p>
        <h1 id="home-title">${message('homePage.title')}</h1>
        <p class="home-hero-description">${message('homePage.description')}</p>
        <a class="button home-hero-action" href="#comecar">
          ${message(progress.onboarding ? 'homePage.retakeProfile' : 'startProfileQuiz')} ${icon('separator')}
        </a>
      </div>
    </section>
    <div class="home-content">
      ${section('continue', 'play')}
      ${section('teasers', 'bulb')}
      ${section('labs', 'layers')}
    </div>
  `;
  if (resume || recommendation) renderContinue(container.querySelector('#home-continue'), resume, recommendation);
  const continuedRoutes = new Set([resume?.route, recommendation?.route]);
  const stopCarousel = renderLabCarousel(container.querySelector('#home-labs'), labRoutes, continuedRoutes);
  renderTeasers(container.querySelector('#home-teasers'));
  const stopIllustrations = observeIllustrations(container);
  return () => {
    stopCarousel();
    stopIllustrations?.();
  };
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
      <a href="#diagnostico">${message('menuDiagnostic')}</a>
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

function getResume(progress, labRoutes) {
  const { onboarding, lessons, quizScores, streak } = progress;
  const activities = ['lesson-1', ...labRoutes];
  const visited = activities.filter(id => lessons[id] === 'started' || lessons[id] === 'complete');
  if (!onboarding && !visited.length && !Object.keys(quizScores).length && !streak.lastDate) return null;
  const recent = readLastActivity();
  const hasRecentVisit = visited.includes(recent);
  const activity = hasRecentVisit ? recent : visited.find(id => lessons[id] === 'started') ?? visited[0] ?? 'lesson-1';
  const path = learningPathId(onboarding);
  return {
    route: activity === 'lesson-1' ? 'aula-1' : activity,
    activityTitle: activity === 'lesson-1' ? message('lesson') : message('labNames')[labRoutes.indexOf(activity)],
    pathTitle: path ? message('paths.' + path)[0] : message('home'),
    statusKey: hasRecentVisit ? 'homePage.lastActivity' : 'homePage.nextActivity',
    completed: visited.filter(id => lessons[id] === 'complete').length,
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
      <div class="home-carousel-controls">
        <button class="button button-secondary home-carousel-prev" type="button" aria-label="${label('previous')}">${icon('chevron-left')}</button>
        <button class="button button-secondary home-carousel-next" type="button" aria-label="${label('next')}">${icon('chevron-right')}</button>
        <button class="button button-secondary home-carousel-toggle" type="button"></button>
      </div>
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
  const previous = section.querySelector('.home-carousel-prev');
  const next = section.querySelector('.home-carousel-next');
  const toggle = section.querySelector('.home-carousel-toggle');
  const status = section.querySelector('.home-carousel-status');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  let timer;
  let hovering = false;
  let gesture;
  let swiped = false;

  function schedule() {
    clearTimeout(timer);
    if (events.signal.aborted || carouselPaused || hovering || section.contains(document.activeElement)
      || document.hidden || motion.matches) return;
    timer = setTimeout(() => {
      show(activeLab + 1);
      schedule();
    }, 6000);
  }

  function show(index, announce = false) {
    const focusedSlide = slides[activeLab].contains(document.activeElement);
    const focusedDot = dots.includes(document.activeElement);
    activeLab = (index + count) % count;
    // Reveal the destination before moving keyboard focus out of the old slide.
    slides[activeLab].hidden = false;
    slides[activeLab].inert = false;
    if (focusedSlide) (slides[activeLab].querySelector('a') ?? next).focus();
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
    schedule();
  }

  function updateToggle() {
    toggle.disabled = motion.matches;
    const action = motion.matches ? 'motionOff' : carouselPaused ? 'play' : 'pause';
    toggle.setAttribute('aria-label', label(action));
    toggle.title = label(action);
    toggle.innerHTML = icon(motion.matches || carouselPaused ? 'play' : 'pause');
    schedule();
  }

  previous.addEventListener('click', () => navigate(activeLab - 1));
  next.addEventListener('click', () => navigate(activeLab + 1));
  dots.forEach((dot, index) => dot.addEventListener('click', () => navigate(index)));
  toggle.addEventListener('click', () => {
    carouselPaused = !carouselPaused;
    updateToggle();
  });
  section.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    navigate(activeLab + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  section.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    schedule();
  });
  section.addEventListener('pointerleave', () => {
    hovering = false;
    schedule();
  });
  section.addEventListener('focusin', () => clearTimeout(timer));
  section.addEventListener('focusout', (event) => {
    if (!section.contains(event.relatedTarget)) queueMicrotask(schedule);
  });
  document.addEventListener('visibilitychange', schedule, { signal: events.signal });
  motion.addEventListener('change', updateToggle, { signal: events.signal });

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
  updateToggle();
  return () => {
    events.abort();
    clearTimeout(timer);
  };
}

function renderTeasers(section) {
  const facts = message('homePage.facts');
  section.querySelector('#home-teasers-body').innerHTML = `
    <div class="home-tool-grid" data-home-tools
      data-copy-ready="${message('homePage.tools.hash.ready')}"
      data-copy-count="${message('homePage.tools.hash.changed')}"
      data-copy-searching="${message('homePage.tools.mine.searching')}"
      data-copy-result="${message('homePage.tools.mine.result')}"
      data-copy-mined="${message('homePage.tools.mine.mined')}"
      data-copy-no-result="${message('homePage.tools.mine.noResult')}"
      data-copy-valid="${message('homePage.tools.chain.valid')}"
      data-copy-tampered="${message('homePage.tools.chain.tampered')}"
      data-copy-chain-valid="${message('homePage.tools.chain.allValid')}"
      data-copy-chain-tampered="${message('homePage.tools.chain.someInvalid')}">
      <article class="home-tool-card" aria-labelledby="home-tool-hash-title">
        <div class="home-tool-heading">${icon('hash', 'home-tool-icon')}<div><h3 id="home-tool-hash-title">${message('homePage.tools.hash.title')}</h3><p>${message('homePage.tools.hash.hint')}</p></div></div>
        <label for="home-tool-hash-input">${message('homePage.tools.hash.input')}</label>
        <input class="lab-field" id="home-tool-hash-input" data-tool-hash-input type="text" value="BlockLab" maxlength="256" autocomplete="off" spellcheck="false">
        <code class="home-tool-hash" data-tool-hash-output aria-label="${message('homePage.tools.hash.output')}"></code>
        <p class="home-tool-status" data-tool-hash-status role="status" aria-live="polite"></p>
        <a href="#lab-hash">${message('homePage.tools.openHash')} ${icon('separator')}</a>
      </article>
      <article class="home-tool-card" aria-labelledby="home-tool-mine-title">
        <div class="home-tool-heading">${icon('block', 'home-tool-icon')}<div><h3 id="home-tool-mine-title">${message('homePage.tools.mine.title')}</h3><p>${message('homePage.tools.mine.hint')}</p></div></div>
        <label for="home-tool-mine-data">${message('homePage.tools.mine.input')}</label>
        <input class="lab-field" id="home-tool-mine-data" data-tool-mine-data type="text" value="BlockLab" maxlength="100" autocomplete="off">
        <label for="home-tool-mine-difficulty">${message('homePage.tools.mine.difficulty')}</label>
        <select class="lab-field" id="home-tool-mine-difficulty" data-tool-mine-difficulty>
          ${[1, 2, 3, 4].map((level) => `<option value="${level}">${message('homePage.tools.mine.zeros', { count: level })}</option>`).join('')}
        </select>
        <button class="button button-primary" type="button" data-tool-mine>${message('homePage.tools.mine.action')}</button>
        <p class="home-tool-status" data-tool-mine-status role="status" aria-live="polite">${message('homePage.tools.mine.ready')}</p>
        <code class="home-tool-hash" data-tool-mine-output aria-label="${message('homePage.tools.mine.output')}" aria-live="off"></code>
        <a href="#lab-block">${message('homePage.tools.openMine')} ${icon('separator')}</a>
      </article>
      <article class="home-tool-card" aria-labelledby="home-tool-chain-title">
        <div class="home-tool-heading">${icon('chain', 'home-tool-icon')}<div><h3 id="home-tool-chain-title">${message('homePage.tools.chain.title')}</h3><p>${message('homePage.tools.chain.hint')}</p></div></div>
        ${[0, 1, 2].map((index) => `<div class="home-chain-block" data-tool-chain-item><label class="home-chain-label" for="home-tool-chain-${index}">${message('homePage.tools.chain.block', { number: index + 1 })}</label><input class="lab-field home-chain-input" id="home-tool-chain-${index}" data-tool-chain-input="${index}" type="text" value="${message('homePage.tools.chain.samples')[index]}" maxlength="40" autocomplete="off"><span class="home-chain-valid" data-tool-chain-valid></span></div>`).join('')}
        <p class="home-tool-status" data-tool-chain-status role="status" aria-live="polite"></p>
        <a href="#lab-chain">${message('homePage.tools.openChain')} ${icon('separator')}</a>
      </article>
    </div>
    <div class="home-fact">
      <div>
        <h3>${message('homePage.factTitle')}</h3>
        <p class="home-fact-text" role="status" aria-atomic="true">${facts[factIndex]}</p>
      </div>
      <button class="button button-secondary home-fact-next" type="button">
        ${message('homePage.nextFact')} ${icon('separator')}
      </button>
    </div>
  `;
  section.hidden = false;
  const text = section.querySelector('.home-fact-text');
  section.querySelector('.home-fact-next').addEventListener('click', () => {
    factIndex = (factIndex + 1) % facts.length;
    text.textContent = facts[factIndex];
  });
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
