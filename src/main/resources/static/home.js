import { icon } from './icons.js';
import { learningPathId, message } from './onboarding.js';
import { readLastActivity, readProgress } from './progress.js';

let activeLab = 0;
let carouselPaused = false;
let factIndex = 0;

export function renderHome(container, labRoutes, firstDiagnostic) {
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
      ${section('labs', 'layers')}
      ${section('teasers', 'bulb')}
      ${section('demo', 'hash')}
    </div>
  `;
  if (resume || recommendation) renderContinue(container.querySelector('#home-continue'), resume, recommendation);
  const continuedRoutes = new Set([resume?.route, recommendation?.route]);
  const stopCarousel = renderLabCarousel(container.querySelector('#home-labs'), labRoutes, continuedRoutes);
  renderTeasers(container.querySelector('#home-teasers'), continuedRoutes);
  renderHashDemo(container.querySelector('#home-demo'));
  const stopIllustrations = observeIllustrations(container);
  return () => {
    stopCarousel();
    stopIllustrations?.();
  };
}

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
        <button class="button button-secondary home-carousel-prev" type="button" aria-label="${label('previous')}">${icon('separator')}</button>
        <button class="button button-secondary home-carousel-next" type="button" aria-label="${label('next')}">${icon('separator')}</button>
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
    toggle.innerHTML = `${icon(carouselPaused ? 'play' : 'pause')} ${label(action)}`;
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

function renderTeasers(section, continuedRoutes) {
  const facts = message('homePage.facts');
  const teasers = [
    ['aula-1', 'book', 'lesson'],
    ['diagnostico-inicial', 'clipboard', 'knowledge'],
    ['diagnostico-adaptativo', 'brain', 'adaptive'],
  ];
  section.querySelector('#home-teasers-body').innerHTML = `
    <div class="home-teaser-grid">
      ${teasers.map(([route, iconName, key]) => {
        const linked = !continuedRoutes.has(route);
        const tag = linked ? 'a' : 'div';
        return `<${tag} class="home-teaser-card"${linked ? ` href="#${route}"` : ''}>
          <div class="home-teaser-icons">
            ${icon(iconName, 'home-teaser-icon')}
            ${linked ? icon('separator') : ''}
          </div>
          <h3>${message('homePage.cards.' + key + '.title')}</h3>
          <p>${message('homePage.cards.' + key + '.description')}</p>
        </${tag}>`;
      }).join('')}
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

function renderHashDemo(section) {
  section.querySelector('#home-demo-body').innerHTML = `
    <div class="home-hash-panel">
      <p id="home-hash-hint">${message('homePage.hash.hint')}</p>
      <div class="home-hash-fields">
        <div>
          <label for="home-hash-text">${message('homePage.hash.input')}</label>
          <input class="lab-field" type="text" id="home-hash-text" value="BlockLab" spellcheck="false"
                 autocomplete="off" aria-describedby="home-hash-hint">
        </div>
        <div>
          <span id="home-hash-label">${message('homePage.hash.output')}</span>
          <output id="home-hash-output" for="home-hash-text" aria-labelledby="home-hash-label"
                  aria-live="off"></output>
        </div>
      </div>
    </div>
  `;
  section.hidden = false;
  const input = section.querySelector('#home-hash-text');
  const output = section.querySelector('#home-hash-output');
  if (!globalThis.crypto?.subtle) {
    input.disabled = true;
    output.textContent = message('homePage.hash.unavailable');
    return;
  }
  const encoder = new TextEncoder();
  let revision = 0;
  async function updateHash() {
    const request = ++revision;
    try {
      const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input.value));
      if (request === revision && output.isConnected) {
        output.textContent = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      }
    } catch {
      if (request === revision && output.isConnected) output.textContent = message('homePage.hash.unavailable');
    }
  }
  input.addEventListener('input', updateHash);
  void updateHash();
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
