import { icon } from './icons.js';
import { initExplanations } from './explain.js';
import { afterLoginHash, classCompletionGate, REVIEW_ROUTE, requiresFirstDiagnostic, resolveRoute, resolveSection } from './routes.js';
import { renderFirstDiagnosticReview } from './first-diagnostic-review.js';
import { accessDecision, safeReturnRoute, sessionVersion, signInHash } from './session.js';
import {
  apiFetch,
  clearAuthSession,
  getAuthToken,
  getCurrentUser,
  isAuthenticated,
  logoutSession,
  onUnauthorized,
  setAuthSession,
  updateSessionUser,
  verifyStoredSession,
} from './auth.js';
import {
  clearSavePromptDismissal,
  onSignIn,
  openSignIn,
  redeemGitHubSession,
  renderPasswordReset,
  renderSessionGate,
  renderSignInPage,
  signInPageOptions,
  takeGitHubReturnRoute,
} from './auth-ui.js';
import {
  clearDeviceProgress,
  initializeAccountProgress,
  readProgress,
  recordLabActivity,
  recordLessonActivity,
  retryAccountProgress,
  stopAccountProgress,
} from './progress.js';
import { countLearningEvent } from './analytics.js';
import { renderKnowledgeDiagnostic, resetDiagnosticAttempt } from './diagnostic.js';
import { loadFirstDiagnostic } from './first-diagnostic.js';
import { renderFooter, renderHome } from './home.js';
import { CLASS_ROUTES, labClassId, loadFinishedClasses, renderLabClass } from './lab-class.js';
import { renderLessonWorkshop } from './lab-lesson.js';
import { jumpToElement } from './anchors.js';
import { DESTINATIONS, activatePanel, applyAccessDecision, beginNavigation, initMenu, panelViewFor, parseHash, scrollToElement } from './navigation.js';
import {
  MENU_ORDER, animateTrack, capturePage, finishPageSlide, finishTrackSlide, hideSkeleton, initMotion, menuSlideDirection,
  playPageSlide, prefersReducedMotion, showSkeleton, slideTrack,
} from './motion.js';
import { renderAdminProgress } from './admin-progress.js';
import { renderPrivacy, renderSettings } from './privacy.js';
import {
  changeLanguage,
  clearLearningPreferences,
  initOnboarding,
  message,
  renderOnboardingQuiz,
  renderPreferences,
  resetOnboardingDraft,
  setLanguageButton,
  steadyLabel,
  toggleTheme,
} from './onboarding.js';
import { renderHashReaLab } from './lab-hash.js';
import { bindLabTutorial, clearLabTutorial, renderLabTutorial } from './lab-tutorial.js';
import { bindLabTour, clearLabTours, renderLabTour } from './lab-tour.js';
import { renderBlockReaLab, renderChainReaLab } from './lab-block-chain.js';
import {
  renderCoinbaseReaLab,
  renderDistributedReaLab,
  renderTokensReaLab,
} from './lab-network-ledger.js';
import {
  renderAdaptiveAssessmentView,
  renderDiagnosticView,
} from './assessments-ai.js';

const main = document.querySelector('#main');
const navigation = document.querySelector('#navigation');
const siteHeader = document.querySelector('#site-header');
const menuToggle = document.querySelector('#menu-toggle');
const accountProgress = document.querySelector('#account-progress');
const topbarAuth = document.querySelector('#topbar-auth');
const preferences = document.querySelector('#preferences');

initExplanations(main);

const LAB_MENUS = [
  {
    id: 'lab-hash',
    conceptId: 'hash',
    title: 'Hash SHA-256',
    icon: 'hash',
    eyebrow: 'Laboratório REA · Módulo 1 de 6',
    description: 'Calcule digests SHA-256 em tempo real, inspecione o hash vazio e meça o efeito avalanche em bits e hexadecimais.',
    difficulty: 'beginner',
    renderFn: renderHashReaLab,
  },
  {
    id: 'lab-block',
    conceptId: 'block',
    title: 'Bloco & Mineração',
    icon: 'block',
    eyebrow: 'Laboratório REA · Módulo 2 de 6',
    description: 'Edite número do bloco, nonce e dados, ajuste a dificuldade e execute Prova de Trabalho (0000) no backend Java.',
    difficulty: 'intermediate',
    renderFn: renderBlockReaLab,
  },
  {
    id: 'lab-chain',
    conceptId: 'chain',
    title: 'Blockchain (Cadeia)',
    icon: 'chain',
    eyebrow: 'Laboratório REA · Módulo 3 de 6',
    description: 'Explore 5 blocos encadeados pelo hash Prévio, provoque quebras em cascata e re-minere elos individualmente ou em série.',
    difficulty: 'intermediate',
    renderFn: renderChainReaLab,
  },
  {
    id: 'lab-distributed',
    conceptId: 'distributed',
    title: 'Rede Distribuída',
    icon: 'distributed',
    eyebrow: 'Laboratório REA · Módulo 4 de 6',
    description: 'Compare réplicas da blockchain entre Peer A, Peer B e Peer C e veja como o consenso majoritário barra nós adulterados.',
    difficulty: 'advanced',
    renderFn: renderDistributedReaLab,
  },
  {
    id: 'lab-tokens',
    conceptId: 'tokens',
    title: 'Tokens',
    icon: 'tokens',
    eyebrow: 'Laboratório REA · Módulo 5 de 6',
    description: 'Substitua textos livres por registros estruturados de transferências financeiras (Valor R$, De → Para) entre múltiplos nós.',
    difficulty: 'advanced',
    renderFn: renderTokensReaLab,
  },
  {
    id: 'lab-coinbase',
    conceptId: 'coinbase',
    title: 'Coinbase & Saldos',
    icon: 'coinbase',
    eyebrow: 'Laboratório REA · Módulo 6 de 6',
    description: 'Rastreie a criação de novas moedas via transação Coinbase e audite saldos acumulados contra tentativas de gasto sem fundo.',
    difficulty: 'advanced',
    renderFn: renderCoinbaseReaLab,
  },
];

const SECTION_MENUS = DESTINATIONS;

const LAB_ROUTES = LAB_MENUS.map((lab) => lab.id);

let dashboard = null;
let ready = false;
let syncStatus = 'pending';
let pendingAccountLink = null;
let previousRoute = null;
let cleanupHome;
let cleanupClass;
let finishedClasses = [];
let renderVersion = 0;
let cleanupFirstDiagnostic;
let firstDiagnostic = null;
let accountDeleted = false;

function captureAccountLink() {
  const match = /^#(redefinir-senha)=(.*)$/.exec(location.hash);
  if (!match) {
    if (location.hash !== '#' + pendingAccountLink?.route) pendingAccountLink = null;
    return;
  }
  document.querySelector('dialog.auth-modal[open]')?.close();
  const [, route, rawToken] = match;
  pendingAccountLink = { route, token: /^[a-f0-9]{64}$/.test(rawToken) ? rawToken : null };
  history.replaceState(null, '', '#' + route);
}

/**
 * After sign-in (Goal 21, UX-07): the session is already set by the #entrar page (or installed here for GitHub).
 * Open the validated return route, or the usual landing page, replacing the sign-in entry once.
 */
async function onVerified({ token, user }, target = null) {
  if (getAuthToken() !== token || getCurrentUser() !== user) setAuthSession(token, user);
  const active = sessionVersion();
  pendingAccountLink = null;
  dashboard = null;
  firstDiagnostic = null;
  syncStatus = 'pending';
  accountDeleted = false;
  clearSavePromptDismissal();
  resetOnboardingDraft();
  resetDiagnosticAttempt();
  await Promise.all([initializeAccountProgress(user.id), refreshFirstDiagnostic()]);
  if (active !== sessionVersion() || !isAuthenticated()) return;
  setMenu(false);
  void refreshDashboard();
  const to = safeReturnRoute(target) ?? afterLoginHash(null, firstDiagnostic?.status);
  applyAccessDecision({ action: 'redirect', to });
  await render(true);
}

onSignIn(onVerified);

async function onPasswordReset(completed) {
  if (currentRouteId() === 'redefinir-senha') {
    pendingAccountLink = { route: 'redefinir-senha', token: null, completed };
  }
  if (completed && isAuthenticated() && !await verifyStoredSession()) {
    stopAccountProgress();
    dashboard = null;
    firstDiagnostic = null;
    updateChrome();
  }
}

function finishAccountDeletion() {
  clearDeviceProgress();
  clearAuthSession();
  clearLearningPreferences();
  clearLabTutorial();
  clearLabTours();
  clearSavePromptDismissal();
  resetOnboardingDraft();
  resetDiagnosticAttempt();
  dashboard = null;
  firstDiagnostic = null;
  accountDeleted = true;
  history.replaceState(null, '', '#inicio');
  void render(true);
}

const PRIVATE_ROUTES = ['diagnostico-adaptativo', 'avaliacoes', 'configuracoes', 'painel', REVIEW_ROUTE];

/** Drops everything private the moment the session changes or is being checked again (UX-10). */
function clearPrivateView() {
  ++renderVersion;
  cleanupHome?.();
  cleanupHome = undefined;
  cleanupClass?.();
  cleanupClass = undefined;
  cleanupFirstDiagnostic?.();
  cleanupFirstDiagnostic = undefined;
  trackKey = null;
  dashboard = null;
  firstDiagnostic = null;
  finishedClasses = [];
  stopAccountProgress();
  resetOnboardingDraft();
  resetDiagnosticAttempt();
  // Protected pages, and Home/Laboratory (Continue card, mission tallies), may show the previous account's data.
  const route = currentRouteId();
  if (PRIVATE_ROUTES.includes(route) || trackViewFor(route)) main.replaceChildren();
  accountProgress.replaceChildren();
}

let displayedVersion = sessionVersion();
window.addEventListener('blocklab:session', ({ detail: { state, version } }) => {
  if (version !== displayedVersion || state === 'checking') {
    displayedVersion = version;
    clearPrivateView();
  }
  if (ready && state === 'checking' && accessDecision(currentRouteId()).action === 'wait') void render();
});

/** A 401 for the current session: back to sign-in, keeping this page as the return route when it is allowed (UX-09). */
onUnauthorized(() => {
  const to = accessDecision(currentRouteId()).to ?? signInHash('#' + currentRouteId());
  applyAccessDecision({ action: 'redirect', to });
  if (ready) void render(true);
});

async function restoreAccount(focusMain = true) {
  const active = sessionVersion();
  const user = await verifyStoredSession();
  if (active !== sessionVersion() && !user) return; // onUnauthorized owns the 401 redirect
  if (user) {
    const restored = sessionVersion();
    await Promise.all([initializeAccountProgress(user.id), refreshFirstDiagnostic()]);
    if (restored !== sessionVersion()) return;
    void refreshDashboard();
  }
  await render(focusMain);
}

function currentRouteId() {
  return resolveRoute(location.hash, LAB_ROUTES);
}

// ---- Goal 22 G2: menu clicks (header, drawer, footer Main menu) and Back/Forward between menu pages slide ----

/** Menu section of a hash; sign-in on its way to a menu page (`#entrar?proximo=%23avaliacoes`) counts as that page. */
function menuSection(hash) {
  let route = resolveRoute(hash, LAB_ROUTES);
  if (route === 'entrar') {
    const next = parseHash(hash).params.get('proximo');
    if (next) route = resolveRoute(next, LAB_ROUTES);
  }
  return resolveSection(route, LAB_ROUTES);
}

const SLIDE_WINDOW_MS = 1500;
let pendingSlide = null; // { route, direction, at }

function queueMenuSlide(fromHash, toHash) {
  const direction = menuSlideDirection(menuSection(fromHash), menuSection(toHash), { reducedMotion: prefersReducedMotion() });
  pendingSlide = direction ? { route: resolveRoute(toHash, LAB_ROUTES), direction, at: Date.now() } : null;
}

/** The slide queued for this route, once; anything else (other links, the logo, a late or stale entry) is instant. */
function takeMenuSlide(route) {
  const slide = pendingSlide;
  pendingSlide = null;
  return slide && slide.route === route && Date.now() - slide.at < SLIDE_WINDOW_MS ? slide.direction : null;
}

// Capture phase, so it runs before anchors.js (which keeps a click on the current page's item from doing anything).
document.addEventListener('click', (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.('a[href^="#"]');
  if (!link?.closest('#navigation, #site-footer')) return;
  const href = link.getAttribute('href');
  if (!MENU_ORDER.includes(resolveRoute(href, LAB_ROUTES))) return;
  queueMenuSlide(location.hash, href);
}, true);

// Back and Forward between menu pages use the same rule (Navigation API; where it is missing they stay instant).
window.navigation?.addEventListener('navigate', (event) => {
  if (event.navigationType !== 'traverse' || !event.hashChange) return;
  queueMenuSlide(location.hash, new URL(event.destination.url).hash);
});

/** A `#<class>?step=finish` link lands on the class page's Finish bar (Goal 22, C3). */
function landsOnFinish() {
  return parseHash(location.hash).params.get('step') === 'finish';
}

const menu = initMenu({ header: siteHeader, toggle: menuToggle, body: document.querySelector('#header-body') });

function setMenu(open) {
  menu.setOpen(open);
}

function rememberFirstDiagnostic(state) {
  const { status, answeredCount, totalQuestions } = state;
  firstDiagnostic = { status, answeredCount, totalQuestions, recommendedConceptId: state.report?.recommendedConceptId };
}

async function refreshFirstDiagnostic() {
  const token = getAuthToken();
  try {
    const state = await loadFirstDiagnostic();
    if (token === getAuthToken()) rememberFirstDiagnostic(state);
  } catch {
    // The diagnostic route can retry when the learner opens it.
  }
}

async function refreshDashboard() {
  const user = getCurrentUser();
  if (!isAuthenticated() || !user?.learnerSessionId) {
    dashboard = null;
    updateChrome();
    return null;
  }
  const started = sessionVersion();
  try {
    const res = await apiFetch(`/api/assessments/sessions/${user.learnerSessionId}/dashboard`);
    if (res.ok) {
      const updated = await res.json();
      if (getCurrentUser()?.id !== user.id || started !== sessionVersion()) return null;
      dashboard = updated;
      updateChrome();
      return dashboard;
    }
  } catch {
    // The progress tracker can still operate without the assessment dashboard.
  }
  return dashboard;
}

async function completeMissionCallback(missionId) {
  const user = getCurrentUser();
  // Guests and learners before the first diagnostic use the Lab, but mission credit waits for both (Goal 19).
  if (!isAuthenticated() || !user?.learnerSessionId || firstDiagnostic?.status !== 'completed') return null;
  try {
    const res = await apiFetch(`/api/assessments/sessions/${user.learnerSessionId}/lab-missions/${missionId}`, {
      method: 'POST',
    });
    if (res.ok) {
      dashboard = await res.json();
      updateChrome();
      return dashboard;
    }
  } catch {
    // Silencia falha transitória
  }
  return dashboard;
}

function renderTopbarAuth() {
  const user = isAuthenticated() ? getCurrentUser() : null;
  // Goal 23: rebuild only when the account, nickname or language changes, so a focused header button keeps focus.
  const key = `${user?.id ?? 'guest'}:${user?.nickname ?? ''}:${document.documentElement.lang}`;
  if (topbarAuth.dataset.key === key && topbarAuth.firstElementChild) {
    const link = topbarAuth.querySelector('#account-name');
    if (link && currentRouteId() === 'configuracoes') link.setAttribute('aria-current', 'page');
    else link?.removeAttribute('aria-current');
    return;
  }
  topbarAuth.dataset.key = key;
  if (!isAuthenticated()) {
    topbarAuth.innerHTML = `<button class="lab-button" type="button" id="topbar-login-btn">${steadyLabel('signIn')}</button>`;
    topbarAuth.querySelector('#topbar-login-btn').addEventListener('click', () => openSignIn());
    return;
  }

  topbarAuth.innerHTML = `
    <a class="user-chip" id="account-name" href="#configuracoes"></a>
    <button class="lab-button lab-button-quiet" type="button" id="topbar-logout-btn">${icon('logout')} ${steadyLabel('logout')}</button>
  `;
  // Goal 23 (ACC-14): one nickname button opens the profile; its name starts with the nickname shown (WCAG 2.5.3).
  const profileLink = topbarAuth.querySelector('#account-name');
  profileLink.textContent = user.nickname;
  profileLink.setAttribute('aria-label', `${user.nickname}: ${message('accountSettings.pageTitle')}`);
  profileLink.title = message('accountSettings.openProfile', { nickname: user.nickname });
  if (currentRouteId() === 'configuracoes') profileLink.setAttribute('aria-current', 'page');

  topbarAuth.querySelector('#topbar-logout-btn').addEventListener('click', async () => {
    const to = await logoutSession(); // clears the local session before the request (UX-10)
    clearSavePromptDismissal();
    if (!to) return; // a newer sign-in owns the page
    applyAccessDecision({ action: 'redirect', to });
    await render(true);
  });
}

function updateChrome() {
  const loggedIn = isAuthenticated();
  const active = currentRouteId();
  const activeSection = resolveSection(active, LAB_ROUTES);
  const doneMissions = dashboard?.completedMissionsCount ?? 0;
  const totalMissions = dashboard?.totalMissionsCount ?? 18;

  renderTopbarAuth();
  document.querySelector('.skip-link').textContent = message('skip');
  // A3: the logo is always a named link to Home (a click on Home reloads, see the listener below).
  document.querySelector('.brand').setAttribute('aria-label', message('brand'));
  document.querySelector('#privacy-link').textContent = message('privacy');
  menuToggle.setAttribute('aria-label', message('menu'));
  navigation.setAttribute('aria-label', message('navigation'));

  const labNames = message('labNames');
  const evalNames = message('evalNames');

  navigation.innerHTML = SECTION_MENUS.map(({ id, label, icon: glyph }) => {
    const selected = activeSection === id;
    const current = selected ? `aria-current="${active === id ? 'page' : 'location'}"` : '';
    return `
      <a class="nav-item${selected ? ' active' : ''}" href="#${id}" ${current}>
        ${icon(glyph)}${steadyLabel(label)}
      </a>
    `;
  }).join('');

  if (!loggedIn) {
    accountProgress.replaceChildren();
  } else {
    const masteryPct = dashboard?.overallMasteryPercent ?? 25;
    const level = dashboard?.globalLevel ?? 1;
    const levelName = message(`adaptiveUI.levelNames.${level}`)?.[0] ?? message('levelBeginner');
    accountProgress.innerHTML = `
      <div class="account-progress-inner">
        <span class="progress-title">${icon('brain')} ${message('adaptiveUI.level', { level })} · ${levelName}</span>
        <progress max="100" value="${masteryPct}" aria-label="${message('globalMastery')}"></progress>
        <span class="progress-count">${message('mastery')} <strong>${masteryPct}%</strong> · ${message('missions')} <strong>${doneMissions}/${totalMissions}</strong></span>
        ${firstDiagnostic && firstDiagnostic.status !== 'completed' && active !== 'primeiro-diagnostico'
          ? `<a class="button button-secondary topbar-diagnostic" href="#primeiro-diagnostico">${message('firstDiagnostic.resume')}</a>` : ''}
        <button class="reset-button" id="reset-progress" type="button">${icon('reset')} ${message('resetProgress')}</button>
      </div>
    `;
  }

  const routeTitles = {
    'aula-1': 'lesson',
    'diagnostico-inicial': 'knowledgeDiagnostic',
    'primeiro-diagnostico': 'firstDiagnostic.title',
    [REVIEW_ROUTE]: 'firstDiagnostic.reviewScreen.title',
    avaliacoes: 'assessments',
    entrar: 'signIn',
    'redefinir-senha': 'auth.resetTitle',
    privacidade: 'privacy',
    configuracoes: 'accountSettings.pageTitle',
    painel: 'adminProgress.title',
  };
  const section = SECTION_MENUS.find((menu) => menu.id === activeSection);
  const currentTitle = labNames[LAB_MENUS.findIndex((x) => x.id === active)]
    ?? (active === 'diagnostico-adaptativo' ? evalNames[0] : undefined)
    ?? message(routeTitles[active] ?? section.label);

  document.title = `${currentTitle} · BlockLab`;
  updateLaboratoryProgress();
}

function pageHeader(eyebrow, title, description, glyph) {
  return `
    <div class="page-intro">
      <span class="page-emblem">${icon(glyph)}</span>
      <div>
        ${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}
        <h1>${title}</h1>
        <p class="page-description">${description}</p>
      </div>
    </div>
  `;
}

function laboratoryActivityStatus(id, concept, lessons) {
  const missions = dashboard?.labMissionsByConcept?.[concept] ?? [];
  const classId = id === 'lesson-1' ? 'lesson1' : labClassId(id);
  if (finishedClasses.includes(classId)) return 'complete';
  return lessons[id] || missions.some((mission) => mission.completed) ? 'started' : 'notStarted';
}

function updateLaboratoryProgress() {
  const { lessons } = readProgress();
  for (const badge of main.querySelectorAll('[data-lab-progress]')) {
    const { labProgress: id, concept } = badge.dataset;
    const status = laboratoryActivityStatus(id, concept, lessons);
    badge.dataset.status = status;
    badge.textContent = message(`activityStatus.${status}`);
  }
  for (const tally of main.querySelectorAll('[data-lab-missions]')) {
    const missions = dashboard?.labMissionsByConcept?.[tally.dataset.labMissions] ?? [];
    tally.hidden = !isAuthenticated() || missions.length === 0;
    if (!tally.hidden) {
      tally.textContent = message('labHome.missionTally', {
        done: missions.filter((mission) => mission.completed).length,
        total: missions.length,
      });
    }
  }
}

function laboratoryCard({ route, id = route, label, glyph, concept = '', difficulty }) {
  return `
    <li>
      <a class="lab-home-card" href="#${route}">
        <span class="lab-home-card-icon">${icon(glyph)}</span>
        <h3>${label}</h3>
        <p>${message(`labHome.purposes.${id}`)}</p>
        <span class="lab-home-card-badges">
          ${concept && firstDiagnostic?.recommendedConceptId === concept
            ? `<span class="lab-home-diagnostic-recommendation">${message('firstDiagnostic.report.recommendationBadge')}</span>` : ''}
          <span class="lab-home-difficulty" data-difficulty="${difficulty}">${message(`labHome.difficulty.${difficulty}`)}</span>
          <span class="section-progress" data-lab-progress="${id}" data-concept="${concept}"></span>
          ${concept ? `<span class="lab-home-missions" data-lab-missions="${concept}" hidden></span>` : ''}
        </span>
      </a>
    </li>`;
}

function renderLaboratoryLanding(container = main) {
  const labNames = message('labNames');
  const lesson = laboratoryCard({
    route: 'aula-1', id: 'lesson-1', label: message('lesson'), glyph: 'play', difficulty: 'beginner',
  });
  const labs = LAB_MENUS.map(({ id, icon: glyph, conceptId, difficulty }, index) =>
    laboratoryCard({ route: id, label: labNames[index], glyph, concept: conceptId, difficulty })).join('');
  container.innerHTML = `
    <section class="lab-home container" aria-labelledby="section-title">
      <header class="lab-home-header">
        <span class="page-emblem">${icon('layers')}</span>
        <div>
          <h1 id="section-title">${message('menuLaboratory')}</h1>
          <p>${message('laboratoryIntro')}</p>
        </div>
      </header>
      <div class="lab-home-layout">
        ${renderLabTutorial()}
        <section class="lab-home-panel lab-home-playground" aria-labelledby="lab-playground-title">
          <h2 id="lab-playground-title">${message('labHome.playgroundTitle')}</h2>
          <div id="lab-playground-content">
            <ul class="lab-home-grid">${lesson}${labs}</ul>
          </div>
        </section>
      </div>
    </section>
  `;
  bindLabTutorial(container);
  updateLaboratoryProgress();
}

function renderDiagnosticLock() {
  main.innerHTML = `
    <dialog class="diagnostic-lock-dialog" role="alertdialog" aria-modal="true"
            aria-labelledby="diagnostic-lock-title" aria-describedby="diagnostic-lock-body">
      <h1 id="diagnostic-lock-title">${message('diagnosticGate.title')}</h1>
      <p id="diagnostic-lock-body">${message('diagnosticGate.body')}</p>
      <div class="learning-actions">
        <button class="button button-primary" id="diagnostic-lock-home" type="button">${message('diagnosticGate.action')}</button>
      </div>
    </dialog>
  `;
  const dialog = main.querySelector('dialog');
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  dialog.showModal();
  dialog.querySelector('button').addEventListener('click', () => { location.hash = '#diagnostico'; });
}

async function renderAssessmentRoute(diagnostic, loggedIn) {
  const title = diagnostic ? message('evalNames')[0] : message('assessments');
  if (!loggedIn) {
    main.innerHTML = `
      <section class="learning-panel" aria-labelledby="section-title">
        <h1 id="section-title">${title}</h1>
        <p>${message(diagnostic ? 'lockedDiagnostic' : 'lockedMessage')}</p>
        <div class="learning-actions">
          <button class="button button-primary" type="button" id="assessment-login">${message('signIn')}</button>
          <a class="button button-secondary" href="#laboratorio">${message('menuLaboratory')}</a>
        </div>
      </section>
    `;
    main.querySelector('#assessment-login').addEventListener('click', () => openSignIn());
    return;
  }

  const sessionId = getCurrentUser().learnerSessionId;
  main.innerHTML = `
    ${pageHeader(diagnostic ? message('menuDiagnostic') : '', title,
      diagnostic ? message('evalDescriptions')[0] : message('assessmentIntro'), diagnostic ? 'clipboard' : 'brain')}
    <div id="eval-mount" class="assessment-screen"></div>
  `;
  const mount = main.querySelector('#eval-mount');
  async function load() {
    mount.replaceChildren();
    showSkeleton(mount, 'page');
    const updated = await refreshDashboard();
    if (!mount.isConnected) return;
    hideSkeleton(mount);
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    if (!updated) {
      status.textContent = message('assessmentUnavailable');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'button button-secondary';
      retry.textContent = message('retry');
      retry.addEventListener('click', load);
      mount.append(retry);
      return;
    }
    const options = { sessionId, dashboard: updated, onRefreshDashboard: refreshDashboard };
    if (diagnostic) await renderDiagnosticView(mount, options);
    else renderAdaptiveAssessmentView(mount, options);
  }
  await load();
}

/** Home and the Laboratory share one sliding track (Goal 21, UX-03). It is rebuilt only when the account or language changes. */
let trackKey = null;

function currentTrackKey() {
  return `${getCurrentUser()?.id ?? 'guest'}:${document.documentElement.lang}:${firstDiagnostic?.status ?? ''}`;
}

function trackViewFor(route) {
  return route === 'diagnostico' || route === 'primeiro-diagnostico' ? 'inicio' : panelViewFor(route);
}

/** Landing spot inside the Home panel: the diagnostic, a `?secao=` section, or the top. */
function landOnHomeSection(route) {
  const sectionId = parseHash(location.hash).params.get('secao');
  const target = route === 'diagnostico' || route === 'primeiro-diagnostico'
    ? main.querySelector('#home-diagnostic')
    : sectionId && main.querySelector(`.painel[data-vista="inicio"] [id="${CSS.escape(sectionId)}"]`);
  if (target) jumpToElement(target);
  return Boolean(target);
}

async function switchTrackPanel(route, slide = null) {
  const janela = main.querySelector(':scope > .janela');
  const vista = trackViewFor(route);
  const version = renderVersion;
  previousRoute = route;
  updateChrome();
  if (janela.dataset.vista !== vista) {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    await activatePanel(janela, vista, { slide: slide ? animateTrack : slideTrack });
    // UX-15: a newer navigation started during the slide; it owns the page state now.
    if (version !== renderVersion) return;
  }
  showHomeOnlySections(route);
  if (vista === 'inicio') landOnHomeSection(route);
  updateLaboratoryProgress();
}

/** Goal 23 (UX-15): "How it works" belongs to the Home landing view only, not to #diagnostico, its aliases or the Lab panel. */
function showHomeOnlySections(route) {
  const steps = main.querySelector('#como-funciona');
  if (steps) steps.hidden = route !== 'inicio';
}

async function render(focusMain = false) {
  const requestedRoute = currentRouteId();
  const slide = takeMenuSlide(requestedRoute);
  const trackView = trackViewFor(requestedRoute);
  if (trackView && trackViewFor(previousRoute) && trackKey === currentTrackKey()
      && main.querySelector(':scope > .janela')) {
    ++renderVersion;
    await switchTrackPanel(requestedRoute, slide);
    return;
  }
  const nav = beginNavigation('route', '#' + requestedRoute);
  try {
    await renderRoute(focusMain, nav, slide);
  } catch (error) {
    nav.fail(error);
    throw error;
  }
}

async function renderRoute(focusMain, nav, slide = null) {
  const version = ++renderVersion;
  // G2: a menu slide starts from a still copy of the page on screen; any other change ends a running slide at once.
  const snapshot = slide ? capturePage(main) : null;
  if (!slide) {
    finishTrackSlide();
    finishPageSlide();
  }
  const action = applyAccessDecision(accessDecision(currentRouteId()));
  if (action !== 'render') {
    // AUTH says wait (skeleton), retry (offline) or restricted (403): the gate replaces the page (UX-09).
    cleanupHome?.();
    cleanupHome = undefined;
    cleanupClass?.();
    cleanupClass = undefined;
    cleanupFirstDiagnostic?.();
    cleanupFirstDiagnostic = undefined;
    trackKey = null;
    previousRoute = currentRouteId();
    main.classList.remove('home-main');
    updateChrome();
    const heading = renderSessionGate(main, { action, showSkeleton, hideSkeleton, onRetry: () => restoreAccount() });
    if (focusMain) heading?.focus({ preventScroll: true });
    nav.complete();
    return;
  }
  hideSkeleton(main);
  const requestedRoute = currentRouteId();
  const diagnosticHomeRoute = requestedRoute === 'diagnostico' || requestedRoute === 'primeiro-diagnostico';
  const trackView = trackViewFor(requestedRoute);
  const homeRoute = trackView !== null;
  const routeChanged = requestedRoute !== previousRoute;
  cleanupHome?.();
  cleanupHome = undefined;
  cleanupClass?.();
  cleanupClass = undefined;
  cleanupFirstDiagnostic?.();
  cleanupFirstDiagnostic = undefined;
  trackKey = null;
  if (routeChanged && previousRoute === 'comecar') resetOnboardingDraft();
  previousRoute = requestedRoute;
  main.classList.toggle('home-main', homeRoute);
  const loggedIn = isAuthenticated();
  updateChrome();
  const diagnosticGatedRoute = loggedIn && requiresFirstDiagnostic(requestedRoute, LAB_ROUTES);
  if (diagnosticGatedRoute) {
    await refreshFirstDiagnostic();
    if (version !== renderVersion) return;
    updateChrome();
  }
  if (loggedIn && CLASS_ROUTES.includes(requestedRoute) && firstDiagnostic?.status !== 'completed') {
    // The class decides between saving and the diagnostic invitation, so confirm the status first.
    await refreshFirstDiagnostic();
    if (version !== renderVersion) return;
  }
  const diagnosticLocked = diagnosticGatedRoute && firstDiagnostic?.status !== 'completed';
  const completionGate = classCompletionGate(loggedIn, firstDiagnostic?.status);
  const signInToSaveClass = () => openSignIn({ proximo: `#${requestedRoute}?step=finish` });
  let classCompletions = null;
  if (loggedIn && !diagnosticLocked && firstDiagnostic?.status === 'completed'
      && (homeRoute || ['laboratorio', ...CLASS_ROUTES].includes(requestedRoute))) {
    classCompletions = await loadFinishedClasses();
    if (version !== renderVersion) return;
  }
  finishedClasses = classCompletions ?? [];

  if (diagnosticLocked) {
    renderDiagnosticLock();
  } else if (homeRoute) {
    main.innerHTML = `
      <div class="janela" data-vista="${trackView}">
        <div class="trilho">
          <div class="painel" data-vista="inicio"></div>
          <div class="painel" data-vista="explorar"></div>
        </div>
      </div>`;
    const [intro, explore] = main.querySelectorAll('.painel');
    renderLaboratoryLanding(explore);
    trackKey = currentTrackKey();
    for (const panel of [intro, explore]) {
      const open = panel.dataset.vista === trackView;
      panel.inert = !open;
      if (open) panel.removeAttribute('aria-hidden');
      else panel.setAttribute('aria-hidden', 'true');
    }
    cleanupHome = renderHome(intro, LAB_ROUTES, firstDiagnostic, classCompletions, {
      signedIn: loggedIn,
      onState: (state) => {
        const completedNow = state.status === 'completed' && firstDiagnostic?.status !== 'completed';
        rememberFirstDiagnostic(state);
        updateChrome();
        if (completedNow) {
          void retryAccountProgress();
          void refreshDashboard();
        }
      },
    });
    showHomeOnlySections(requestedRoute);
  } else if (requestedRoute === 'carreira') {
    // Goal 23 (UX-16): an empty Career page between the shared header and footer, named for screen readers.
    main.innerHTML = `<section class="career-page" aria-labelledby="career-title"><h1 class="sr-only" id="career-title">${message('menuCareer')}</h1></section>`;
  } else if (requestedRoute === 'comecar') {
    renderOnboardingQuiz(main, () => { location.hash = '#inicio'; });
  } else if (requestedRoute === 'aula-1') {
    if (routeChanged) recordLessonActivity('lesson-1');
    cleanupClass = renderLabClass(main, {
      route: requestedRoute,
      header: pageHeader(message('lesson'), message('lessonTitle'), message('lessonIntro'), 'play'),
      completed: finishedClasses.includes('lesson1'),
      mountWorkshop: renderLessonWorkshop,
      tourMarkup: renderLabTour(),
      bindTour: (workshop) => bindLabTour(workshop, requestedRoute, { autoStart: !landsOnFinish() }),
      completionGate,
      onSignIn: signInToSaveClass,
    });
  } else if (requestedRoute === 'entrar') {
    await renderSignInPage(main, signInPageOptions(location.hash));
    if (version !== renderVersion) return;
  } else if (requestedRoute === 'redefinir-senha') {
    renderPasswordReset(main, pendingAccountLink?.token, onPasswordReset, pendingAccountLink?.completed);
  } else if (requestedRoute === 'painel') {
    await renderAdminProgress(main);
    if (version !== renderVersion) return;
  } else if (requestedRoute === 'privacidade') {
    await renderPrivacy(main);
    if (version !== renderVersion) return;
  } else if (requestedRoute === 'configuracoes') {
    await renderSettings(main, finishAccountDeletion, (user) => {
      updateSessionUser(user);
      renderTopbarAuth();
      main.querySelector('#new-password')?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    if (version !== renderVersion) return;
  } else if (requestedRoute === REVIEW_ROUTE) {
    // Goal 23 (ASM-08): the owner's answer key, apart from the results. Signed-out visitors never reach it (session.js).
    cleanupFirstDiagnostic = renderFirstDiagnosticReview(main);
  } else if (requestedRoute === 'diagnostico-inicial') {
    renderKnowledgeDiagnostic(main);
  } else if (requestedRoute === 'avaliacoes' || requestedRoute === 'diagnostico-adaptativo') {
    await renderAssessmentRoute(requestedRoute === 'diagnostico-adaptativo', loggedIn);
  } else {
    const index = LAB_MENUS.findIndex((m) => m.id === requestedRoute);
    if (index !== -1) {
      if (routeChanged) countLearningEvent('lab_opened');
      const labMenu = LAB_MENUS[index];
      recordLabActivity(labMenu.id, 'started');
      const names = message('labNames');
      const introduction = message('labDescriptions')[index];
      cleanupClass = renderLabClass(main, {
        route: requestedRoute,
        header: pageHeader(message('menuLaboratory'), names[index], introduction, labMenu.icon),
        completed: finishedClasses.includes(labMenu.conceptId),
        tourMarkup: renderLabTour(),
        bindTour: (workshop) => bindLabTour(workshop, requestedRoute, { autoStart: !landsOnFinish() }),
        mountWorkshop: (mount) => labMenu.renderFn(mount, { dashboard, onCompleteMission: completeMissionCallback }),
        completionGate,
        onSignIn: signInToSaveClass,
      });
    }
  }

  if (version !== renderVersion) return;
  const finishBar = CLASS_ROUTES.includes(requestedRoute) && landsOnFinish()
    && main.querySelector('[data-class-finish-bar]');
  if (homeRoute && trackView === 'inicio' && landOnHomeSection(requestedRoute)) {
    // Landed on a Home section below the header.
  } else if (finishBar) {
    // C2: `?step=finish` (for example back from sign-in) lands on the Finish bar once the simulator above it is in.
    finishBar.focus({ preventScroll: true });
    const landing = version;
    void Promise.resolve(cleanupClass?.ready).then(() => { if (landing === renderVersion) void scrollToElement(finishBar); });
  } else if (focusMain && requestedRoute === currentRouteId()) {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const heading = (homeRoute ? main.querySelector(`.painel[data-vista="${trackView}"]`) : main)?.querySelector('h1');
    const target = heading ?? main;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    // Goal 22 (D1): no page change animation or highlight; focus moves to the new heading at once.
    target.focus({ preventScroll: true });
  }
  if (snapshot) void playPageSlide(main, snapshot, slide);
  nav.complete();
}

window.addEventListener('blocklab:rate-limited', () => {
  const status = main.querySelector('[data-class-status]');
  if (status) status.textContent = message('labClass.rateLimited');
});

main.addEventListener('lab-class-finished', ({ detail: classId }) => {
  finishedClasses = [classId, ...finishedClasses.filter(id => id !== classId)];
  if (classId === 'lesson1') countLearningEvent('lesson_1_completed');
});

document.querySelector('#brand-mark').innerHTML = icon('layers');
document.querySelector('.brand').addEventListener('click', (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (currentRouteId() !== 'inicio') return; // elsewhere the link goes Home
  event.preventDefault();
  location.reload();
});
menuToggle.insertAdjacentHTML('beforeend', icon('menu', 'menu-open-icon') + icon('close', 'menu-close-icon'));

document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  jumpToElement(main);
});

accountProgress.addEventListener('click', async (event) => {
  if (!event.target.closest('#reset-progress') || !isAuthenticated()) return;
  const user = getCurrentUser();
  if (!window.confirm(message('resetConfirmation'))) return;
  await apiFetch(`/api/sessions/${user.learnerSessionId}`, { method: 'DELETE' });
  await Promise.all([refreshDashboard(), refreshFirstDiagnostic()]);
  setMenu(false);
  location.hash = 'inicio';
  render(true);
});


preferences.addEventListener('click', async (event) => {
  const toggle = event.target.closest('#theme-toggle');
  if (toggle) {
    toggleTheme();
    toggle.setAttribute('aria-checked', String(document.documentElement.dataset.theme === 'dark'));
    return;
  }

  // A2: one click anywhere on the PT/EN pill switches to the other language.
  const button = event.target.closest('#lang-toggle');
  if (!button || button.getAttribute('aria-busy') === 'true') return;
  const previous = button.dataset.active;
  const next = button.dataset.switchTo;
  preferences.querySelector('[role="alert"]')?.remove();
  button.dataset.active = next;
  button.setAttribute('aria-busy', 'true');
  try {
    await changeLanguage(next);
  } catch {
    setLanguageButton(button, previous);
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    error.textContent = message('languageError');
    preferences.append(error);
    return;
  } finally {
    button.removeAttribute('aria-busy');
  }
  setLanguageButton(button, next);
  const themeToggle = preferences.querySelector('#theme-toggle');
  themeToggle.setAttribute('aria-label', message('darkTheme'));
  themeToggle.title = message('darkTheme');
  await render();
});

window.addEventListener('hashchange', () => {
  setMenu(false);
  captureAccountLink();
  if (ready) render(true);
});

window.addEventListener('online', () => { void retryAccountProgress(); });
window.addEventListener('progress-sync', (event) => {
  syncStatus = event.detail;
  if (ready) updateLaboratoryProgress();
});

initMotion({ overlayRoutes: ['avaliacoes', 'diagnostico-adaptativo', 'configuracoes', 'painel', 'privacidade', REVIEW_ROUTE] });

(async function init() {
  const githubReturn = location.hash === '#github-sign-in';
  let githubFailed = location.hash === '#github-sign-in-error';
  const githubTarget = githubReturn || githubFailed ? takeGitHubReturnRoute() : null;
  if (githubReturn || githubFailed) history.replaceState(null, '', signInHash(githubTarget));
  captureAccountLink();
  main.setAttribute('aria-busy', 'true');
  try {
    await initOnboarding();
  } catch {
    main.innerHTML = `<section class="learning-panel" role="alert" lang="en">
      <p>The learning path could not load.</p>
      <button class="button button-primary" type="button">Try again</button>
    </section>`;
    main.querySelector('button').addEventListener('click', () => location.reload());
    main.removeAttribute('aria-busy');
    return;
  }
  preferences.innerHTML = renderPreferences();
  renderFooter(); // UX-14: the translated footer on every first load, not only on Home.
  let githubSession;
  if (githubReturn) {
    try {
      githubSession = await redeemGitHubSession();
    } catch {
      githubFailed = true;
    }
  }
  if (githubSession) {
    ready = true;
    await onVerified(githubSession, githubTarget);
    main.removeAttribute('aria-busy');
    return;
  }
  if (githubFailed) {
    const hash = signInHash(githubTarget);
    history.replaceState(null, '', hash + (hash.includes('?') ? '&' : '?') + 'github=error');
  }
  ready = true;
  await restoreAccount(false);
  main.removeAttribute('aria-busy');
})();
