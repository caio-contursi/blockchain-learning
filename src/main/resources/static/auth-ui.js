import { icon } from './icons.js';
import { message } from './onboarding.js';
import { safeReturnRoute, sessionVersion, setAuthSession, signInHash, verifyStoredSession, withinSession } from './session.js';
import { validateNickname, validatePassword } from './validation.js';

const DISMISSAL_KEY = 'blocolab.save-progress-dismissed.v1';
const auth = (key, values) => message('auth.' + key, values);
let signedIn = () => {};
let authConfig = { emailLoginEnabled: false, githubEnabled: false };

export function onSignIn(callback) {
  signedIn = callback;
}

export function getAuthConfig() {
  return authConfig;
}

export async function loadAuthConfig() {
  const version = sessionVersion();
  try {
    const response = await withinSession(version, () => fetch('/api/auth/config', { cache: 'no-store' }));
    if (response.ok) {
      const config = await withinSession(version, () => response.json());
      if (version !== sessionVersion()) return authConfig;
      authConfig = { emailLoginEnabled: Boolean(config.emailLoginEnabled), githubEnabled: Boolean(config.githubEnabled) };
    }
  } catch {
    // Keep the safe default: nickname and password only.
  }
  return authConfig;
}

function postAccount(path, body, headers = {}) {
  return withinSession(sessionVersion(), () => fetch('/api/auth/' + path, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Accept-Language': document.documentElement.lang, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
}

function emailField(id, autocomplete = 'email') {
  return `<label for="${id}">${message('emailAddress')}</label>
    <input class="lab-field" id="${id}" name="email" type="email" maxlength="160" autocomplete="${autocomplete}" required>`;
}

export function passwordField(id, name, label, autocomplete, meter = false) {
  return `<label for="${id}">${label}</label>
    <div class="auth-password">
      <input class="lab-field" id="${id}" name="${name}" type="password" autocomplete="${autocomplete}"
        ${meter ? `aria-describedby="${id}-rules"` : ''} required>
      <button class="button button-secondary" type="button" data-show-password aria-controls="${id}">${auth('showPassword')}</button>
    </div>
    ${meter ? `<div class="auth-password-rules" id="${id}-rules">
      <label for="${id}-meter">${auth('passwordStrength')}</label>
      <meter id="${id}-meter" min="0" max="8" value="0"></meter>
      <p data-strength role="status"></p>
      <ul data-password-rules></ul>
    </div>` : ''}`;
}

export function ruleText(rule) {
  return auth('validation.' + rule) ?? auth('requestError');
}

export function bindPassword(form, identity = () => ({
  email: form.elements.email?.value ?? '',
  nickname: form.elements.nickname?.value,
})) {
  for (const toggle of form.querySelectorAll('[data-show-password]')) {
    const input = toggle.previousElementSibling;
    toggle.addEventListener('click', () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      toggle.textContent = auth(visible ? 'hidePassword' : 'showPassword');
    });
  }
  const meter = form.querySelector('meter');
  if (!meter) return;
  const password = form.querySelector('.auth-password input[aria-describedby]');
  const list = form.querySelector('[data-password-rules]');
  const strength = form.querySelector('[data-strength]');
  function update() {
    const { email, nickname } = identity();
    const rules = validatePassword(password.value, email, nickname);
    meter.value = password.value ? meter.max - rules.length : 0;
    const status = rules.length ? auth('passwordRulesRemaining', { count: rules.length }) : auth('passwordRulesMet');
    if (strength.textContent !== status) strength.textContent = status;
    list.replaceChildren(...rules.map((rule) => {
      const item = document.createElement('li');
      item.textContent = ruleText(rule);
      return item;
    }));
  }
  form.addEventListener('input', update);
  update();
}


function setPageFieldError(form, field, text) {
  const input = field && form.elements.namedItem(field);
  const description = input?.id && form.querySelector('#' + input.id + '-error');
  if (!description) return false;
  description.textContent = text;
  if (text) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  return true;
}

export function formError(form, text, field) {
  const alert = form.querySelector('[role="alert"]');
  const input = field && form.elements.namedItem(field);
  if (setPageFieldError(form, field, text)) {
    input.focus();
    return;
  }
  alert.textContent = text;
  if (input instanceof HTMLInputElement) {
    if (form.id && !alert.id) alert.id = form.id + '-error';
    if (alert.id) describe(input, alert.id);
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
}

function describe(input, id) {
  const existing = (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  if (!existing.includes(id)) input.setAttribute('aria-describedby', [...existing, id].join(' '));
}

export async function reportFieldError(form, response) {
  const version = sessionVersion();
  const { field, rules } = await withinSession(version, () => response.json());
  if (form.isConnected) {
    formError(form, Array.isArray(rules) ? rules.map(ruleText).join(' ') : auth('requestError'), field);
  }
}

function validateEntryForm(form) {
  const errors = new Map();
  for (const input of form.elements) {
    if (!input.required) continue;
    const value = input.name === 'password' ? input.value : input.value.trim();
    if (!value) {
      errors.set(input.name, auth('fieldRequired'));
    } else if (input.type === 'email' && input.validity.typeMismatch) {
      errors.set(input.name, auth('invalidEmail'));
    } else if (form.id === 'signup-form') {
      const rules = input.name === 'nickname' ? validateNickname(input.value)
        : input.name === 'password' ? validatePassword(value, form.elements.email?.value, form.elements.nickname.value)
        : [];
      if (rules.length) errors.set(input.name, rules.map(ruleText).join(' '));
    }
  }
  return errors;
}

export function bindForm(form, onSubmit, { validate } = {}) {
  const submit = form.querySelector('[type="submit"]');
  const alert = form.querySelector('[role="alert"]');
  const status = form.querySelector('[data-form-status]');
  let attempted = false;

  if (validate) {
    for (const input of form.elements) {
      if (input.id && form.querySelector('#' + input.id + '-error')) describe(input, input.id + '-error');
    }
  }

  function updateErrors() {
    const errors = validate?.(form);
    if (errors) {
      for (const input of form.elements) {
        if (input.name) setPageFieldError(form, input.name, errors.get(input.name) ?? '');
      }
    }
    return errors?.keys().next().value;
  }

  form.addEventListener('input', (event) => {
    if (attempted && validate) updateErrors();
    else event.target.removeAttribute('aria-invalid');
    alert.textContent = '';
    if (status) status.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    attempted = true;
    alert.textContent = '';
    if (status) status.textContent = '';
    const field = updateErrors();
    if (field) {
      form.elements.namedItem(field).focus();
      return;
    }

    const version = sessionVersion();
    const values = new FormData(form);
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    form.setAttribute('data-pending', '');
    try {
      await onSubmit(values);
    } catch (error) {
      if (form.isConnected && version === sessionVersion() && error?.name !== 'AbortError') {
        formError(form, auth('requestError'));
      }
    } finally {
      submit.disabled = false;
      form.removeAttribute('aria-busy');
      form.removeAttribute('data-pending');
    }
  });
}

export function bindNickname(form, { dialog, ownNickname = () => '' } = {}) {
  const input = form.elements.nickname;
  // The field may also be described by a hint (Goal 23 profile); the live feedback is the role="status" one.
  const described = (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => form.querySelector('#' + id));
  const status = described.find((element) => element?.getAttribute('role') === 'status') ?? described[0];
  let timer;
  let activeRequest;
  let checkedNickname = null;

  async function check(nickname) {
    clearTimeout(timer);
    if (!input.isConnected) return false;
    if (checkedNickname === nickname) return true;
    activeRequest?.abort();
    const rules = validateNickname(nickname);
    if (rules.length) {
      status.textContent = nickname ? rules.map(ruleText).join(' ') : '';
      if (nickname) input.setAttribute('aria-invalid', 'true');
      return false;
    }
    if (nickname.toLowerCase() === ownNickname().toLowerCase()) {
      input.removeAttribute('aria-invalid');
      status.textContent = '';
      return true;
    }
    const request = new AbortController();
    activeRequest = request;
    status.textContent = auth('nicknameChecking');
    try {
      const response = await fetch('/api/auth/nickname-available?' + new URLSearchParams({ nickname }),
        { signal: request.signal, cache: 'no-store' });
      const result = await response.json();
      if (request.signal.aborted || input.value !== nickname) return false;
      if (response.ok && result.available) {
        checkedNickname = nickname;
        input.removeAttribute('aria-invalid');
        status.textContent = auth('nicknameAvailable');
        return true;
      }
      status.textContent = result.problems?.map(ruleText).join(' ') || auth('nicknameCheckError');
      if (response.ok) input.setAttribute('aria-invalid', 'true');
    } catch {
      if (!request.signal.aborted && input.value === nickname) status.textContent = auth('nicknameCheckError');
    }
    return false;
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    activeRequest?.abort();
    checkedNickname = null;
    status.textContent = '';
    timer = setTimeout(() => void check(input.value), 400);
  });
  dialog?.addEventListener('close', () => {
    clearTimeout(timer);
    activeRequest?.abort();
  });
  return check;
}


const GITHUB_RETURN_KEY = 'blocolab.github-return.v1';
let signInDraft;

export function signInPageOptions(hash) {
  const params = new URLSearchParams(hash.startsWith('#entrar?') ? hash.slice(8) : '');
  const target = params.get('proximo');
  const view = params.get('view');
  return {
    proximo: target?.startsWith('#') ? safeReturnRoute(target) : null,
    view: ['register', 'forgot'].includes(view) ? view : 'signin',
    githubFailed: params.get('github') === 'error',
  };
}

export function openSignIn({ view = 'signin', email = '', githubFailed = false, proximo } = {}) {
  const previous = signInPageOptions(location.hash);
  const target = safeReturnRoute(proximo ?? location.hash) ?? previous.proximo;
  const params = new URLSearchParams();
  if (view === 'signup') view = 'register';
  if (view === 'register' || view === 'forgot') params.set('view', view);
  if (githubFailed) params.set('github', 'error');
  if (email) signInDraft = { email, version: sessionVersion() };
  const hash = signInHash(target);
  if (params.size) location.hash = hash + (target ? '&' : '?') + params;
  else location.hash = hash;
}

export function takeGitHubReturnRoute() {
  try {
    const target = safeReturnRoute(sessionStorage.getItem(GITHUB_RETURN_KEY));
    sessionStorage.removeItem(GITHUB_RETURN_KEY);
    return target;
  } catch {
    return null;
  }
}

function fieldError(id) {
  return '<p id="' + id + '-error" class="auth-error" data-field-error></p>';
}

function signInPanels(config) {
  const optionalEmail = config.emailLoginEnabled;
  return `<div class="auth-tabs" role="tablist" aria-label="${auth('entryOptions')}">
      <button type="button" class="auth-tab" role="tab" id="signin-tab" aria-controls="signin-panel">${message('signIn')}</button>
      <button type="button" class="auth-tab" role="tab" id="signup-tab" aria-controls="signup-panel">${auth('createAccount')}</button>
    </div>
    <section role="tabpanel" id="signin-panel" aria-labelledby="signin-tab">
      <form class="auth-form" id="signin-form" novalidate>
        <label for="login-nickname">${auth(optionalEmail ? 'nicknameOrEmail' : 'nickname')}</label>
        <input class="lab-field" id="login-nickname" name="nickname" autocomplete="username" maxlength="160"
          autocapitalize="none" spellcheck="false" required>
        ${fieldError('login-nickname')}
        ${passwordField('login-password', 'password', auth('password'), 'current-password')}
        ${fieldError('login-password')}
        <p class="auth-error" role="alert"></p>
        <div class="learning-actions">
          <button class="button button-primary" type="submit">${message('signIn')}</button>
          ${optionalEmail ? `<button class="button button-secondary" type="button" data-forgot>${auth('forgotPassword')}</button>` : ''}
        </div>
      </form>
    </section>
    <section role="tabpanel" id="signup-panel" aria-labelledby="signup-tab" hidden>
      <form class="auth-form" id="signup-form" novalidate>
        ${optionalEmail ? `<label for="signup-name">${auth('fullName')}</label>
          <input class="lab-field" id="signup-name" name="fullName" autocomplete="name" maxlength="100" required>
          ${fieldError('signup-name')}` : ''}
        <label for="signup-nickname">${auth('nickname')}</label>
        <input class="lab-field" id="signup-nickname" name="nickname" autocomplete="username" minlength="3" maxlength="20"
          autocapitalize="none" spellcheck="false" aria-describedby="nickname-feedback" required>
        <p id="nickname-feedback" class="auth-hint" role="status"></p>
        ${fieldError('signup-nickname')}
        ${optionalEmail ? emailField('signup-email') + fieldError('signup-email') : ''}
        ${passwordField('signup-password', 'password', auth('password'), 'new-password', true)}
        ${fieldError('signup-password')}
        <p class="auth-error" role="alert"></p>
        <div class="learning-actions"><button class="button button-primary" type="submit">${auth('createAccount')}</button></div>
      </form>
    </section>
    ${optionalEmail ? `<section data-auth-followup aria-labelledby="auth-page-title" hidden>
      <p>${auth('forgotDescription')}</p>
      <form class="auth-form" id="forgot-form" novalidate>
        ${emailField('forgot-email')}
        ${fieldError('forgot-email')}
        <p class="auth-hint" data-form-status role="status"></p>
        <p class="auth-error" role="alert"></p>
        <div class="learning-actions">
          <button class="button button-primary" type="submit">${auth('sendResetLink')}</button>
          <button class="button button-secondary" type="button" data-back>${message('signIn')}</button>
        </div>
      </form>
    </section>` : ''}
    ${config.githubEnabled ? `<div class="learning-actions" data-github-sign-in hidden>
      <a class="button button-secondary" href="/api/auth/github">${auth('continueWithGitHub')}</a>
    </div>` : ''}`;
}

export async function renderSignInPage(container, { proximo, view = 'signin', onSignedIn, githubFailed = false } = {}) {
  const target = safeReturnRoute(proximo);
  const email = signInDraft?.version === sessionVersion() ? signInDraft.email : '';
  signInDraft = undefined;
  const version = sessionVersion();
  container.innerHTML = `<section class="auth-shell" aria-labelledby="auth-page-title">
    <div class="auth-intro">
      <a class="auth-brand" href="#inicio" aria-label="${message('brand')}">${icon('layers')} <span>BlockLab</span></a>
      <p>${auth('signInDescription')}</p>
    </div>
    <div class="auth-form-area">
      <a class="auth-back" href="#inicio">${auth('backHome')}</a>
      <h1 id="auth-page-title" tabindex="-1">${message('signIn')}</h1>
      <div data-auth-content aria-busy="true"><p role="status">${auth('loadingSignIn')}</p></div>
    </div>
  </section>`;
  const shell = container.querySelector('.auth-shell');
  const config = await loadAuthConfig();
  if (!shell.isConnected || version !== sessionVersion()) return;
  const content = shell.querySelector('[data-auth-content]');
  const heading = shell.querySelector('h1');
  content.innerHTML = signInPanels(config);
  content.removeAttribute('aria-busy');

  const tabList = content.querySelector('[role="tablist"]');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  const login = content.querySelector('#signin-form');
  const signup = content.querySelector('#signup-form');
  const forgot = content.querySelector('#forgot-form');
  const github = content.querySelector('[data-github-sign-in]');
  let githubReady = false;
  let activeForm;

  function select(next, focus = false) {
    if (activeForm?.hasAttribute('data-pending')) return;
    activeForm = next;
    tabList.hidden = next === forgot;
    heading.textContent = next === signup ? auth('createAccount')
      : next === forgot ? auth('forgotTitle') : message('signIn');
    tabs.forEach((tab, index) => {
      const form = index === 0 ? login : signup;
      const selected = next === form;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle('is-active', selected);
      form.closest('[role="tabpanel"]').hidden = !selected;
      if (selected && focus) tab.focus();
    });
    if (forgot) forgot.parentElement.hidden = next !== forgot;
    if (github) github.hidden = !githubReady || next === forgot;
  }

  async function complete(response, form) {
    if (!response.ok) {
      if (response.status === 429) showRateLimit(form, response);
      else formError(form, auth(response.status === 401 ? 'incorrectCredentials' : 'requestError'));
      return;
    }
    const session = await withinSession(version, () => response.json());
    if (!form.isConnected || version !== sessionVersion()) return;
    setAuthSession(session.token, session.user);
    if (onSignedIn) await onSignedIn(target);
    else await signedIn(session, target);
  }

  const submitOptions = { validate: validateEntryForm };
  bindPassword(login);
  bindPassword(signup);
  bindNickname(signup);
  bindForm(login, async (values) => {
    const response = await postAccount('login', credentials(config, values.get('nickname').trim(), values.get('password')));
    if (login.isConnected && version === sessionVersion()) await complete(response, login);
  }, submitOptions);
  bindForm(signup, async (values) => {
    const details = Object.fromEntries(values);
    const response = await postAccount('register', { ...details, language: document.documentElement.lang });
    if (!signup.isConnected || version !== sessionVersion()) return;
    if (response.status === 400) {
      await reportFieldError(signup, response);
    } else if (response.ok) {
      const signedInResponse = await postAccount('login', credentials(config, details.nickname, details.password));
      if (signup.isConnected && version === sessionVersion()) await complete(signedInResponse, signup);
    } else if (response.status === 429) {
      showRateLimit(signup, response);
    } else {
      formError(signup, auth('requestError'));
    }
  }, submitOptions);

  if (forgot) {
    login.querySelector('[data-forgot]').addEventListener('click', () => {
      forgot.elements.email.value = login.elements.nickname.value;
      select(forgot);
      if (activeForm === forgot) forgot.elements.email.focus();
    });
    forgot.querySelector('[data-back]').addEventListener('click', () => {
      select(login);
      if (activeForm === login) {
        login.elements.nickname.value = forgot.elements.email.value;
        login.elements.nickname.focus();
      }
    });
    bindForm(forgot, async (values) => {
      const response = await postAccount('password/forgot', { email: values.get('email'), language: document.documentElement.lang });
      if (!forgot.isConnected || version !== sessionVersion()) return;
      if (response.status === 429) showRateLimit(forgot, response);
      else if (!response.ok) formError(forgot, auth('requestError'));
      else forgot.querySelector('[data-form-status]').textContent = auth('resetRequested');
    }, submitOptions);
  }

  tabs.forEach((tab, index) => {
    const forms = [login, signup];
    tab.addEventListener('click', () => select(forms[index]));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + 1) % tabs.length;
      select(forms[next], true);
    });
  });

  if (github) {
    github.querySelector('a').addEventListener('click', () => {
      try {
        if (target) sessionStorage.setItem(GITHUB_RETURN_KEY, target);
        else sessionStorage.removeItem(GITHUB_RETURN_KEY);
      } catch {
        // Sign-in still works without a return destination.
      }
    });
    void fetch('/api/auth/github/status', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((status) => {
        if (github.isConnected && version === sessionVersion()) {
          githubReady = Boolean(status?.enabled);
          github.hidden = !githubReady || activeForm === forgot;
        }
      })
      .catch(() => {});
  }
  login.elements.nickname.value = email;
  if (forgot) forgot.elements.email.value = email;
  select(view === 'register' ? signup : view === 'forgot' && forgot ? forgot : login);
  if (githubFailed) formError(login, auth('githubSignInError'));
  return heading;
}

function showRateLimit(form, response) {
  const header = response.headers.get('Retry-After');
  const seconds = /^\d+$/.test(header ?? '') ? Number(header) : 0;
  formError(form, seconds ? auth('retryAfter', { seconds }) : auth('loginRateLimited'));
}

export function renderSessionGate(container, { action, showSkeleton, hideSkeleton, onRetry = verifyStoredSession }) {
  hideSkeleton?.(container);
  if (action === 'wait') {
    container.replaceChildren();
    if (showSkeleton) showSkeleton(container, 'dashboard');
    else container.innerHTML = `<p role="status">${auth('sessionChecking')}</p>`;
    return;
  }

  const retry = action === 'retry';
  container.innerHTML = `<section class="learning-panel" aria-labelledby="session-status-title">
    <h1 id="session-status-title" tabindex="-1">${auth(retry ? 'sessionOfflineTitle' : 'sessionRestrictedTitle')}</h1>
    <p>${auth(retry ? 'sessionOfflineBody' : 'sessionRestrictedBody')}</p>
    <div class="learning-actions">
      ${retry ? `<button class="button button-primary" type="button" data-retry-session>${message('retry')}</button>` : ''}
      <a class="button button-secondary" href="#inicio">${auth('backHome')}</a>
    </div>
  </section>`;
  container.querySelector('[data-retry-session]')?.addEventListener('click', onRetry);
  return container.querySelector('h1');
}

function credentials(config, identifier, password) {
  return config.emailLoginEnabled && identifier.includes('@')
    ? { email: identifier, password }
    : { nickname: identifier, password };
}

export async function redeemGitHubSession() {
  const version = sessionVersion();
  const response = await postAccount('github/session', undefined, { 'X-BlockLab-OAuth': 'github' });
  if (!response.ok) throw new Error('GitHub sign-in did not complete');
  return withinSession(version, () => response.json());
}


let savePromptDismissed = false;
try {
  savePromptDismissed = globalThis.window?.localStorage?.getItem(DISMISSAL_KEY) === '1';
} catch {
  // Dismissal can still apply to the open page.
}

export function clearSavePromptDismissal() {
  savePromptDismissed = false;
  try {
    localStorage.removeItem(DISMISSAL_KEY);
  } catch {
    // This page can continue when storage is unavailable.
  }
}

export function showSavePrompt(container) {
  if (!container || savePromptDismissed || container.querySelector('#save-progress-title')) return;
  container.innerHTML = `
    <section class="learning-panel save-progress" aria-labelledby="save-progress-title">
      <h2 id="save-progress-title">${message('saveProgress')}</h2>
      <p>${message('saveProgressDescription')}</p>
      <div class="learning-actions">
        <button class="button button-primary" type="button" data-save-account>${auth('createAccount')}</button>
        <button class="button button-secondary" type="button" data-dismiss>${message('maybeLater')}</button>
      </div>
    </section>
  `;
  container.querySelector('[data-save-account]').addEventListener('click', () => openSignIn({ view: 'signup' }));
  container.querySelector('[data-dismiss]').addEventListener('click', () => {
    savePromptDismissed = true;
    try {
      localStorage.setItem(DISMISSAL_KEY, '1');
    } catch {
      // Dismissal still applies to the open page.
    }
    const lessonAction = document.querySelector('#main a[href="#lab-hash"]');
    container.replaceChildren();
    lessonAction?.focus();
  });
}

function renderAccountLinkPanel(container, title, description, actions) {
  container.innerHTML = `<section class="learning-panel account-link-panel" aria-labelledby="account-link-title">
    <h1 id="account-link-title" tabindex="-1">${title}</h1>
    <p>${description}</p>
    ${actions}
  </section>`;
  return container.firstElementChild;
}

export function renderSignInLanding(container) {
  return renderSignInPage(container, signInPageOptions(location.hash));
}
export function renderPasswordReset(container, token, onReset, completed = false) {
  if (!token || completed) {
    const panel = renderAccountLinkPanel(container, auth(completed ? 'resetComplete' : 'resetTitle'),
      auth(completed ? 'resetCompleteDescription' : 'invalidReset'),
      `<div class="learning-actions">
        <button class="button button-primary" type="button">${completed ? message('signIn') : auth('requestNewReset')}</button>
        <a class="button button-secondary" href="#inicio">${message('home')}</a>
      </div>`);
    panel.querySelector('button').addEventListener('click', () => openSignIn({ view: completed ? 'signin' : 'forgot' }));
    return panel.querySelector('h1');
  }

  const panel = renderAccountLinkPanel(container, auth('resetTitle'), auth('resetDescription'),
    `<form class="auth-form" id="reset-password-form">
      ${passwordField('reset-password', 'newPassword', auth('newPassword'), 'new-password', true)}
      <p class="auth-error" role="alert"></p>
      <div class="learning-actions">
        <button class="button button-primary" type="submit">${auth('saveNewPassword')}</button>
        <a class="button button-secondary" href="#inicio">${message('home')}</a>
      </div>
    </form>`);
  const form = panel.querySelector('form');
  bindPassword(form);
  bindForm(form, async (values) => {
    const newPassword = values.get('newPassword');
    const rules = validatePassword(newPassword);
    if (rules.length) {
      formError(form, rules.map(ruleText).join(' '), 'newPassword');
      return;
    }
    const response = await postAccount('password/reset', { token, newPassword });
    if (!panel.isConnected) return;
    if (response.status === 400) {
      await reportFieldError(form, response);
    } else if (response.ok || response.status === 401) {
      const succeeded = response.ok;
      await onReset(succeeded);
      if (panel.isConnected) renderPasswordReset(container, null, onReset, succeeded).focus();
    } else {
      formError(form, auth('requestError'));
    }
  });
  return panel.querySelector('h1');
}
