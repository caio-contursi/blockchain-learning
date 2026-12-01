import { icon } from './icons.js';
import {
  apiFetch,
  clearAuthSession,
  getCurrentUser,
  isAuthenticated,
  logoutSession,
  onUnauthorized,
  setAuthSession,
  verifyStoredSession,
} from './auth.js';
import { clearSavePromptDismissal, openSignIn, renderLinkConfirmation, showSavePrompt } from './auth-ui.js';
import { clearDeviceProgress, initializeAccountProgress, retryAccountProgress, stopAccountProgress } from './progress.js';
import { countLearningEvent } from './analytics.js';
import { renderPrivacy, renderSettings } from './privacy.js';
import {
  changeLanguage,
  clearLearningPreferences,
  initOnboarding,
  message,
  renderFirstLesson,
  renderLearningHome,
  renderPreferences,
  resetOnboardingDraft,
  toggleTheme,
} from './onboarding.js';
import { renderHashReaLab } from './lab-hash.js';
import { renderBlockReaLab, renderChainReaLab } from './lab-block-chain.js';
import {
  renderCoinbaseReaLab,
  renderDistributedReaLab,
  renderTokensReaLab,
} from './lab-network-ledger.js';
import {
  renderAdaptiveProgressionView,
  renderAiStatisticsView,
  renderDiagnosticView,
} from './assessments-ai.js';

const main = document.querySelector('#main');
const navigation = document.querySelector('#navigation');
const sidebar = document.querySelector('#sidebar');
const menuToggle = document.querySelector('#menu-toggle');
const sidebarBottom = document.querySelector('#sidebar-bottom');
const breadcrumbs = document.querySelector('#breadcrumbs');
const topbarAuth = document.querySelector('#topbar-auth');
const saveStatus = document.querySelector('#save-status');
const preferences = document.querySelector('#preferences');

const LAB_MENUS = [
  {
    id: 'lab-hash',
    conceptId: 'hash',
    title: 'Hash SHA-256',
    icon: 'hash',
    eyebrow: 'Laboratório REA · Módulo 1 de 6',
    description: 'Calcule digests SHA-256 em tempo real, inspecione o hash vazio e meça o efeito avalanche em bits e hexadecimais.',
    card: 'Impressão digital de 256 bits, determinismo e inspetor de efeito avalanche.',
    renderFn: renderHashReaLab,
  },
  {
    id: 'lab-block',
    conceptId: 'block',
    title: 'Bloco & Mineração',
    icon: 'block',
    eyebrow: 'Laboratório REA · Módulo 2 de 6',
    description: 'Edite número do bloco, nonce e dados, ajuste a dificuldade e execute Prova de Trabalho (0000) no backend Java.',
    card: 'Estrutura do bloco, seletor de dificuldade e mineração Proof-of-Work real.',
    renderFn: renderBlockReaLab,
  },
  {
    id: 'lab-chain',
    conceptId: 'chain',
    title: 'Blockchain (Cadeia)',
    icon: 'chain',
    eyebrow: 'Laboratório REA · Módulo 3 de 6',
    description: 'Explore 5 blocos encadeados pelo hash Prévio, provoque quebras em cascata e re-minere elos individualmente ou em série.',
    card: 'Cinco blocos interligados, invalidação em cascata e custo de reescrita histórica.',
    renderFn: renderChainReaLab,
  },
  {
    id: 'lab-distributed',
    conceptId: 'distributed',
    title: 'Rede Distribuída',
    icon: 'distributed',
    eyebrow: 'Laboratório REA · Módulo 4 de 6',
    description: 'Compare réplicas da blockchain entre Peer A, Peer B e Peer C e veja como o consenso majoritário barra nós adulterados.',
    card: 'Três nós independentes (Peers A, B, C), detecção de fork e reconciliação 2/3.',
    renderFn: renderDistributedReaLab,
  },
  {
    id: 'lab-tokens',
    conceptId: 'tokens',
    title: 'Tokens',
    icon: 'tokens',
    eyebrow: 'Laboratório REA · Módulo 5 de 6',
    description: 'Substitua textos livres por registros estruturados de transferências financeiras (Valor R$, De → Para) entre múltiplos nós.',
    card: 'Livro-razão de transferências financeiras protegido por PoW e consenso.',
    renderFn: renderTokensReaLab,
  },
  {
    id: 'lab-coinbase',
    conceptId: 'coinbase',
    title: 'Coinbase & Saldos',
    icon: 'coinbase',
    eyebrow: 'Laboratório REA · Módulo 6 de 6',
    description: 'Rastreie a criação de novas moedas via transação Coinbase e audite saldos acumulados contra tentativas de gasto sem fundo.',
    card: 'Emissão monetária de bloco e auditoria contábil automática de carteiras.',
    renderFn: renderCoinbaseReaLab,
  },
];

const EVAL_MENUS = [
  {
    id: 'diagnostico',
    title: 'Diagnóstico Inicial',
    icon: 'clipboard',
    eyebrow: 'Avaliações & IA · Perfilamento',
    description: 'Mapeia seu ponto de partida nos 6 módulos REA analisando acerto, tempo de resposta e grau de segurança.',
  },
  {
    id: 'avaliacoes',
    title: 'Progressão de Nível',
    icon: 'brain',
    eyebrow: 'Avaliações & IA · Níveis 1 a 5',
    description: 'Avaliações geradas dinamicamente pelo motor estatístico (IRT 2PL + BKT) que sobem de nível conforme sua evolução.',
  },
  {
    id: 'estatisticas',
    title: 'Estatísticas & IA',
    icon: 'chart',
    eyebrow: 'Avaliações & IA · Telemetria',
    description: 'Painel analítico com curva de proficiência por conceito, calibração metacognitiva, padrões de erro e parecer da IA.',
  },
];

const LEGACY_ALIASES = {
  hash: 'lab-hash',
  block: 'lab-block',
  chain: 'lab-chain',
  avaliacao: 'avaliacoes',
};

let dashboard = null;
let ready = false;
let syncStatus = 'pending';
let pendingMagicToken = null;
let previousRoute = null;
let accountDeleted = false;

function captureMagicLink() {
  if (!location.hash.startsWith('#magic-link=')) return;
  document.querySelector('.magic-dialog[open]')?.close();
  const token = location.hash.slice('#magic-link='.length);
  pendingMagicToken = /^[a-f0-9]{64}$/.test(token) ? token : null;
  history.replaceState(null, '', '#entrar');
}

async function onVerified({ token, user }) {
  pendingMagicToken = null;
  dashboard = null;
  syncStatus = 'pending';
  accountDeleted = false;
  clearSavePromptDismissal();
  resetOnboardingDraft();
  setAuthSession(token, user);
  await initializeAccountProgress(user.id);
  if (!isAuthenticated()) return;
  void refreshDashboard();
  history.replaceState(null, '', '#inicio');
  await render(true);
}

function finishAccountDeletion() {
  clearDeviceProgress();
  clearAuthSession();
  clearLearningPreferences();
  clearSavePromptDismissal();
  resetOnboardingDraft();
  dashboard = null;
  accountDeleted = true;
  history.replaceState(null, '', '#inicio');
  void render(true);
}

onUnauthorized(() => {
  dashboard = null;
  stopAccountProgress();
  resetOnboardingDraft();
  if (ready) render();
});

function currentRouteId() {
  const raw = location.hash.slice(1) || 'inicio';
  const mapped = LEGACY_ALIASES[raw] ?? raw;
  if (['inicio', 'aula-1', 'entrar', 'privacidade', 'configuracoes'].includes(mapped)) return mapped;
  if (LAB_MENUS.some((m) => m.id === mapped)) return mapped;
  if (EVAL_MENUS.some((m) => m.id === mapped)) return mapped;
  return 'inicio';
}

function setMenu(open) {
  sidebar.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
}

async function refreshDashboard() {
  const user = getCurrentUser();
  if (!isAuthenticated() || !user?.learnerSessionId) {
    dashboard = null;
    updateChrome();
    return null;
  }
  try {
    const res = await apiFetch(`/api/assessments/sessions/${user.learnerSessionId}/dashboard`);
    if (res.ok) {
      dashboard = await res.json();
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
  if (!isAuthenticated() || !user?.learnerSessionId) return null;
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
  if (!isAuthenticated()) {
    topbarAuth.innerHTML = `<button class="lab-button" type="button" id="topbar-login-btn">${message('signIn')}</button>`;
    topbarAuth.querySelector('#topbar-login-btn').addEventListener('click', openSignIn);
    return;
  }

  const user = getCurrentUser();

  topbarAuth.innerHTML = `
    <span class="user-chip" id="account-name"></span>
    <a class="button button-secondary" href="#configuracoes">${message('settings')}</a>
    <button class="lab-button lab-button-quiet" type="button" id="topbar-logout-btn">${icon('logout')} ${message('logout')}</button>
  `;
  topbarAuth.querySelector('#account-name').textContent = user.displayName || user.email;

  topbarAuth.querySelector('#topbar-logout-btn').addEventListener('click', async () => {
    await logoutSession();
    stopAccountProgress();
    clearSavePromptDismissal();
    resetOnboardingDraft();
    dashboard = null;
    history.replaceState(null, '', '#inicio');
    await render(true);
  });
}

function updateSaveStatus() {
  const guestStatus = accountDeleted ? 'accountDeleted' : 'saved';
  saveStatus.textContent = message(!isAuthenticated() ? guestStatus : syncStatus === 'saved' ? 'savedToAccount' : 'syncPending');
}

function updateChrome() {
  const loggedIn = isAuthenticated();
  const active = currentRouteId();
  const missionsByConcept = dashboard?.labMissionsByConcept ?? {};
  const globalLevel = dashboard?.globalLevel ?? 1;
  const diagDone = Boolean(dashboard?.diagnosticCompleted);
  const doneMissions = dashboard?.completedMissionsCount ?? 0;
  const totalMissions = dashboard?.totalMissionsCount ?? 18;

  renderTopbarAuth();
  updateSaveStatus();
  document.querySelector('.skip-link').textContent = message('skip');
  document.querySelector('.brand').setAttribute('aria-label', message('brand'));
  document.querySelector('#safety-note').textContent = message('security');
  document.querySelector('#storage-notice').textContent = message('storageNotice');
  document.querySelector('#privacy-link').textContent = message('privacy');
  menuToggle.setAttribute('aria-label', message('menu'));
  navigation.setAttribute('aria-label', message('navigation'));
  sidebar.setAttribute('aria-label', message('navigation'));

  const homeTitle = message('home');
  const labNames = message('labNames');
  const evalNames = message('evalNames');

  const homeItem = `
    <a class="nav-item${active === 'inicio' ? ' active' : ''}" href="#inicio" ${active === 'inicio' ? 'aria-current="page"' : ''}>
      ${icon('home')}<span>${homeTitle}</span>
    </a>
    <a class="nav-item${active === 'aula-1' ? ' active' : ''}" href="#aula-1" ${active === 'aula-1' ? 'aria-current="page"' : ''}>
      ${icon('play')}<span>${message('lesson')}</span>
    </a>
  `;

  const labItems = LAB_MENUS.map((m, index) => {
    const list = missionsByConcept[m.conceptId] ?? [];
    const done = list.filter((x) => x.completed).length;
    const total = list.length || 3;
    const complete = done === total;
    return `
      <a class="nav-item${active === m.id ? ' active' : ''}" href="#${m.id}" ${active === m.id ? 'aria-current="page"' : ''}>
        ${icon(m.icon)}<span>${labNames[index]}</span>
        ${loggedIn ? `<span class="nav-badge-mini ${complete ? 'is-complete' : ''}">${done}/${total}</span>` : ''}
      </a>
    `;
  }).join('');

  const evalItems = EVAL_MENUS.map((m, index) => {
    if (!loggedIn) {
      return `
        <a class="nav-item${active === m.id ? ' active' : ''}" href="#${m.id}" ${active === m.id ? 'aria-current="page"' : ''}>
          ${icon(m.icon)}<span>${evalNames[index]}</span>
          <span class="nav-badge-mini"><span class="sr-only">${message('locked')}</span>${icon('lock')}</span>
        </a>
      `;
    }
    let badge = '';
    if (m.id === 'diagnostico' && diagDone) {
      badge = '<span class="nav-badge-mini is-complete">OK</span>';
    } else if (m.id === 'avaliacoes') {
      badge = `<span class="nav-badge-mini">${message('levelShort', { level: globalLevel })}</span>`;
    }
    return `
      <a class="nav-item${active === m.id ? ' active' : ''}" href="#${m.id}" ${active === m.id ? 'aria-current="page"' : ''}>
        ${icon(m.icon)}<span>${evalNames[index]}</span>
        ${badge}
      </a>
    `;
  }).join('');

  navigation.innerHTML = `
    ${homeItem}
    <div class="nav-label">${message('labs')}</div>
    ${labItems}
    <div class="nav-label">${message('assessments')}</div>
    ${evalItems}
  `;

  if (!loggedIn) {
    sidebarBottom.replaceChildren();
  } else {
    const masteryPct = dashboard?.overallMasteryPercent ?? 25;
    sidebarBottom.innerHTML = `
      <div class="progress-widget">
        <div class="progress-title">${icon('brain')} ${dashboard?.globalLevelTitle
          ? `<span lang="pt-BR">${dashboard.globalLevelTitle}</span>` : message('levelBeginner')}</div>
        <progress max="100" value="${masteryPct}" aria-label="${message('globalMastery')}"></progress>
        <div class="progress-count">${message('mastery')} <strong>${masteryPct}%</strong> · ${message('missions')} <strong>${doneMissions}/${totalMissions}</strong></div>
      </div>
      <button class="reset-button" id="reset-progress" type="button">${icon('reset')} ${message('resetProgress')}</button>
    `;
  }

  const routeTitles = { 'aula-1': 'lesson', entrar: 'signIn', privacidade: 'privacy', configuracoes: 'settings' };
  const currentTitle = labNames[LAB_MENUS.findIndex((x) => x.id === active)]
    ?? evalNames[EVAL_MENUS.findIndex((x) => x.id === active)]
    ?? message(routeTitles[active] ?? 'home');
  breadcrumbs.innerHTML = active === 'inicio'
    ? `<span>${currentTitle}</span>`
    : `<a href="#inicio">${homeTitle}</a>${icon('separator')}<span>${currentTitle}</span>`;

  document.title = `${currentTitle} · BlockLab`;
}

function pageHeader(eyebrow, title, description, glyph) {
  return `
    <div class="page-intro">
      <span class="page-emblem">${icon(glyph)}</span>
      <div>
        <p class="eyebrow">${eyebrow}</p>
        <h1>${title}</h1>
        <p class="page-description">${description}</p>
      </div>
    </div>
  `;
}

async function render(focusMain = false) {
  const requestedRoute = currentRouteId();
  const routeChanged = requestedRoute !== previousRoute;
  previousRoute = requestedRoute;
  const loggedIn = isAuthenticated();
  updateChrome();

  if (requestedRoute === 'inicio') {
    renderLearningHome(main);
  } else if (requestedRoute === 'aula-1') {
    renderFirstLesson(main, (prompt) => {
      if (!isAuthenticated()) showSavePrompt(prompt);
    });
  } else if (requestedRoute === 'entrar') {
    renderLinkConfirmation(main, pendingMagicToken, onVerified);
  } else if (requestedRoute === 'privacidade') {
    void renderPrivacy(main);
  } else if (requestedRoute === 'configuracoes') {
    void renderSettings(main, finishAccountDeletion);
  } else {
    const index = LAB_MENUS.findIndex((m) => m.id === requestedRoute);
    if (index !== -1) {
      if (routeChanged) countLearningEvent('lab_opened');
      const labMenu = LAB_MENUS[index];
      const names = message('labNames');
      const nextIdx = (index + 1) % LAB_MENUS.length;
      const nextLab = LAB_MENUS[nextIdx];
      main.innerHTML = `
        ${pageHeader(message('labs'), names[index], message('labDescriptions')[index], labMenu.icon)}
        <p class="lab-safety-hint">${message('sampleData')}</p>
        <div id="lab-mount" lang="pt-BR"></div>
        <section class="activity-next">
          <div>
            <h2>${message('continueTitle')}</h2>
            <p>${message('continueText')}</p>
          </div>
          <div class="form-actions">
            ${loggedIn ? `<a class="button button-secondary" href="#avaliacoes">${icon('brain')} ${message('assessments')}</a>` : ''}
            <a class="button button-primary" href="#${nextLab.id}">${message('nextLab')} · ${names[nextIdx]}</a>
          </div>
        </section>
      `;
      await labMenu.renderFn(main.querySelector('#lab-mount'), {
        dashboard,
        onCompleteMission: completeMissionCallback,
      });
    } else if (!loggedIn) {
      const index = EVAL_MENUS.findIndex((m) => m.id === requestedRoute);
      main.innerHTML = `
        ${pageHeader(message('assessments'), message('evalNames')[index], message('lockedMessage'), 'lock')}
        <div class="learning-actions">
          <button class="button button-primary" type="button" id="assessment-login">${message('signIn')}</button>
          <a class="button button-secondary" href="#lab-hash">${message('guestLabAction')}</a>
        </div>
      `;
      main.querySelector('#assessment-login').addEventListener('click', openSignIn);
    } else {
      const sessionId = getCurrentUser().learnerSessionId;
      const evalMenu = EVAL_MENUS.find((m) => m.id === requestedRoute);
      main.innerHTML = `
        ${pageHeader(evalMenu.eyebrow, evalMenu.title, evalMenu.description, evalMenu.icon)}
        <div id="eval-mount"></div>
      `;
      const mount = main.querySelector('#eval-mount');
      if (requestedRoute === 'diagnostico') {
        await renderDiagnosticView(mount, {
          sessionId,
          dashboard,
          onRefreshDashboard: refreshDashboard,
        });
      } else if (requestedRoute === 'avaliacoes') {
        renderAdaptiveProgressionView(mount, {
          sessionId,
          dashboard,
          onRefreshDashboard: refreshDashboard,
        });
      } else if (requestedRoute === 'estatisticas') {
        await refreshDashboard();
        renderAiStatisticsView(mount, { dashboard });
      }
    }
  }

  if (focusMain && requestedRoute === currentRouteId()) {
    window.scrollTo(0, 0);
    main.focus();
  }
}

document.querySelector('#brand-mark').innerHTML = icon('layers');
menuToggle.insertAdjacentHTML('beforeend', icon('menu', 'menu-open-icon') + icon('close', 'menu-close-icon'));
menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));

document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
});

sidebarBottom.addEventListener('click', async (event) => {
  if (!event.target.closest('#reset-progress') || !isAuthenticated()) return;
  const user = getCurrentUser();
  if (!window.confirm(message('resetConfirmation'))) return;
  await apiFetch(`/api/sessions/${user.learnerSessionId}`, { method: 'DELETE' });
  await refreshDashboard();
  setMenu(false);
  location.hash = 'inicio';
  render(true);
});

navigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});

preferences.addEventListener('click', (event) => {
  if (!event.target.closest('#theme-toggle')) return;
  toggleTheme();
  preferences.innerHTML = renderPreferences();
  preferences.querySelector('#theme-toggle').focus();
});

preferences.addEventListener('change', async (event) => {
  const select = event.target;
  if (select.id !== 'language-select') return;
  select.disabled = true;
  try {
    await changeLanguage(select.value);
  } catch {
    preferences.innerHTML = renderPreferences();
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    error.textContent = message('languageError');
    preferences.append(error);
    preferences.querySelector('#language-select').focus();
    return;
  }
  preferences.innerHTML = renderPreferences();
  preferences.querySelector('#language-select').focus();
  await render();
});

window.addEventListener('hashchange', () => {
  setMenu(false);
  captureMagicLink();
  if (ready) render(true);
});

window.addEventListener('online', () => { void retryAccountProgress(); });
window.addEventListener('progress-sync', (event) => {
  syncStatus = event.detail;
  if (ready) updateSaveStatus();
});

(async function init() {
  captureMagicLink();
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
  await verifyStoredSession();
  preferences.innerHTML = renderPreferences();
  if (isAuthenticated()) {
    await initializeAccountProgress(getCurrentUser().id);
    void refreshDashboard();
  }
  ready = true;
  await render();
  main.removeAttribute('aria-busy');
})();
