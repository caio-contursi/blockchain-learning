import { message } from './onboarding.js';
import { validateNickname, validatePassword } from './validation.js';

const DISMISSAL_KEY = 'blocolab.save-progress-dismissed.v1';
const auth = (key, values) => message('auth.' + key, values);
let signedIn = () => {};

export function onSignIn(callback) {
  signedIn = callback;
}

function postAccount(path, body, headers = {}) {
  return fetch('/api/auth/' + path, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Accept-Language': document.documentElement.lang, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
  email: form.elements.email?.value,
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

export function formError(form, text, field) {
  form.querySelector('[role="alert"]').textContent = text;
  const input = field && form.elements.namedItem(field);
  if (input instanceof HTMLInputElement) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
}

export async function reportFieldError(form, response) {
  const { field, rules } = await response.json();
  formError(form, Array.isArray(rules) ? rules.map(ruleText).join(' ') : auth('requestError'), field);
}

export function bindForm(form, onSubmit) {
  const submit = form.querySelector('[type="submit"]');
  const alert = form.querySelector('[role="alert"]');
  const status = form.querySelector('[data-form-status]');
  form.addEventListener('input', (event) => {
    event.target.removeAttribute('aria-invalid');
    alert.textContent = '';
    if (status) status.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    alert.textContent = '';
    if (status) status.textContent = '';
    try {
      await onSubmit(new FormData(form));
    } catch {
      formError(form, auth('requestError'));
    } finally {
      submit.disabled = false;
    }
  });
}

export function bindNickname(form, { dialog, ownNickname = () => '' } = {}) {
  const input = form.elements.nickname;
  const status = form.querySelector('#' + input.getAttribute('aria-describedby'));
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

function signInPanels() {
  return `<div data-auth-entry>
    <div class="auth-tabs" role="tablist" aria-label="${auth('entryOptions')}">
      <button type="button" class="auth-tab" role="tab" id="signin-tab" aria-controls="signin-panel">${message('signIn')}</button>
      <button type="button" class="auth-tab" role="tab" id="signup-tab" aria-controls="signup-panel">${auth('createAccount')}</button>
    </div>
    <section role="tabpanel" id="signin-panel" aria-labelledby="signin-tab">
      <form class="auth-form" id="signin-form">
        ${emailField('login-email', 'username')}
        ${passwordField('login-password', 'password', auth('password'), 'current-password')}
        <p class="auth-error" role="alert"></p>
        <div class="learning-actions">
          <button class="button button-primary" type="submit">${message('signIn')}</button>
          <button class="button button-secondary" type="button" data-forgot>${auth('forgotPassword')}</button>
        </div>
      </form>
    </section>
    <section role="tabpanel" id="signup-panel" aria-labelledby="signup-tab">
      <form class="auth-form" id="signup-form">
        <label for="signup-name">${auth('fullName')}</label>
        <input class="lab-field" id="signup-name" name="fullName" autocomplete="name" maxlength="100" required>
        <label for="signup-nickname">${auth('nickname')}</label>
        <input class="lab-field" id="signup-nickname" name="nickname" autocomplete="username" minlength="3" maxlength="20"
          autocapitalize="none" spellcheck="false" aria-describedby="nickname-feedback" required>
        <p id="nickname-feedback" class="auth-hint" role="status"></p>
        ${emailField('signup-email')}
        ${passwordField('signup-password', 'password', auth('password'), 'new-password', true)}
        <p class="auth-error" role="alert"></p>
        <div class="learning-actions"><button class="button button-primary" type="submit">${auth('createAccount')}</button></div>
      </form>
    </section>
  </div>`;
}

export function openSignIn({ view = 'signin', email = '' } = {}) {
  if (document.querySelector('dialog.auth-modal[open]')) return;
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = 'auth-modal';
  dialog.setAttribute('aria-labelledby', 'auth-dialog-title');
  dialog.innerHTML = `<header class="auth-modal-header">
      <h2 id="auth-dialog-title">${auth('accountTitle')}</h2>
      <button class="button button-secondary" type="button" data-close>${message('close')}</button>
    </header>
    ${signInPanels()}
    <div data-auth-followup hidden></div>`;
  document.body.append(dialog);
  const entry = dialog.querySelector('[data-auth-entry]');
  const followup = dialog.querySelector('[data-auth-followup]');
  const tabs = [...dialog.querySelectorAll('[role="tab"]')];
  const login = dialog.querySelector('#signin-form');
  const signup = dialog.querySelector('#signup-form');
  const checkNickname = bindNickname(signup, { dialog });
  let completed = false;

  function select(tab, focus = false) {
    followup.hidden = true;
    followup.replaceChildren();
    entry.hidden = false;
    for (const option of tabs) {
      const selected = option === tab;
      option.setAttribute('aria-selected', String(selected));
      option.tabIndex = selected ? 0 : -1;
      option.classList.toggle('is-active', selected);
      dialog.querySelector('#' + option.getAttribute('aria-controls')).hidden = !selected;
    }
    if (focus) tab.focus();
  }

  function showFollowup() {
    login.elements.password.value = '';
    signup.elements.password.value = '';
    signup.elements.password.dispatchEvent(new Event('input', { bubbles: true }));
    entry.hidden = true;
    followup.hidden = false;
  }

  function showLogin(address) {
    login.elements.email.value = address;
    select(tabs[0]);
    login.elements.email.focus();
  }

  function showConfirmation(address, pending) {
    showFollowup();
    followup.innerHTML = `<h3 tabindex="-1">${auth(pending ? 'confirmEmail' : 'checkEmail')}</h3>
      <p>${auth(pending ? 'unconfirmedDescription' : 'checkEmailDescription')}</p>
      <div class="learning-actions">
        <button class="button button-primary" type="button" data-resend>${auth('resendConfirmation')}</button>
        <button class="button button-secondary" type="button" data-back>${message('signIn')}</button>
      </div>
      <p class="auth-hint" role="status"></p><p class="auth-error" role="alert"></p>`;
    followup.querySelector('h3').focus();
    followup.querySelector('[data-back]').addEventListener('click', () => showLogin(address));
    const resend = followup.querySelector('[data-resend]');
    resend.addEventListener('click', async () => {
      resend.disabled = true;
      const status = followup.querySelector('[role="status"]');
      const error = followup.querySelector('[role="alert"]');
      status.textContent = '';
      error.textContent = '';
      try {
        const response = await postAccount('confirm-email/resend', { email: address, language: document.documentElement.lang });
        if (!response.ok) throw new Error();
        status.textContent = auth('confirmationRequested');
      } catch {
        error.textContent = auth('requestError');
      } finally {
        resend.disabled = false;
      }
    });
  }

  function showForgot(address) {
    showFollowup();
    followup.innerHTML = `<h3>${auth('forgotTitle')}</h3>
      <p>${auth('forgotDescription')}</p>
      <form class="auth-form">
        ${emailField('forgot-email')}
        <p class="auth-hint" role="status"></p><p class="auth-error" role="alert"></p>
        <div class="learning-actions">
          <button class="button button-primary" type="submit">${auth('sendResetLink')}</button>
          <button class="button button-secondary" type="button" data-back>${message('signIn')}</button>
        </div>
      </form>`;
    const form = followup.querySelector('form');
    form.elements.email.value = address;
    form.elements.email.focus();
    followup.querySelector('[data-back]').addEventListener('click', () => showLogin(form.elements.email.value));
    bindForm(form, async (values) => {
      const response = await postAccount('password/forgot', { email: values.get('email'), language: document.documentElement.lang });
      if (!response.ok) throw new Error();
      form.querySelector('[role="status"]').textContent = auth('resetRequested');
    });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + 1) % tabs.length;
      select(tabs[next], true);
    });
  });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!completed && opener?.isConnected) opener.focus();
  });
  login.querySelector('[data-forgot]').addEventListener('click', () => showForgot(login.elements.email.value));
  bindPassword(login);
  bindPassword(signup);
  bindForm(login, async (values) => {
    const address = values.get('email').trim();
    const response = await postAccount('login', { email: address, password: values.get('password') });
    if (!dialog.open) return;
    if (response.ok) {
      const session = await response.json();
      completed = true;
      dialog.close();
      await signedIn(session);
    } else if (response.status === 403 && (await response.json()).code === 'email_not_confirmed') {
      showConfirmation(address, true);
    } else {
      const key = response.status === 401 ? 'incorrectCredentials'
        : response.status === 429 ? 'loginRateLimited' : 'requestError';
      formError(login, auth(key));
    }
  });
  bindForm(signup, async (values) => {
    const details = Object.fromEntries(values);
    const problems = validatePassword(details.password, details.email, details.nickname);
    if (problems.length) {
      formError(signup, problems.map(ruleText).join(' '), 'password');
      return;
    }
    if (!await checkNickname(details.nickname)) {
      if (signup.elements.nickname.value === details.nickname) signup.elements.nickname.focus();
      return;
    }
    if (!dialog.open) return;
    const response = await postAccount('register', { ...details, language: document.documentElement.lang });
    if (!dialog.open) return;
    if (response.status === 400) await reportFieldError(signup, response);
    else if (response.ok) showConfirmation(details.email, false);
    else formError(signup, auth('requestError'));
  });
  login.elements.email.value = email;
  select(tabs[view === 'signup' ? 1 : 0]);
  dialog.showModal();
  if (view === 'forgot') showForgot(email);
  else (view === 'signup' ? signup.elements.fullName : login.elements.email).focus();
}


let savePromptDismissed = false;
try {
  savePromptDismissed = localStorage.getItem(DISMISSAL_KEY) === '1';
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
  const panel = renderAccountLinkPanel(container, message('signIn'), auth('signInDescription'),
    `<div class="learning-actions">
      <button class="button button-primary" type="button">${message('signIn')}</button>
      <a class="button button-secondary" href="#inicio">${message('home')}</a>
    </div>`);
  panel.querySelector('button').addEventListener('click', openSignIn);
}

export function renderEmailConfirmation(container, token, onVerified) {
  const panel = renderAccountLinkPanel(container, auth('confirmEmail'),
    auth(token ? 'confirmEmailDescription' : 'invalidConfirmation'),
    `<div class="learning-actions">
      <button class="button button-primary" type="button">${token ? auth('confirmEmailAction') : message('signIn')}</button>
      <a class="button button-secondary" href="#inicio">${message('home')}</a>
    </div><p class="auth-error" role="alert"></p>`);
  const button = panel.querySelector('button');
  const error = panel.querySelector('[role="alert"]');
  button.addEventListener('click', async () => {
    if (!token) {
      openSignIn();
      return;
    }
    button.disabled = true;
    error.textContent = '';
    try {
      const response = await postAccount('confirm-email', undefined, { 'X-Account-Token': token });
      if (response.status === 401) {
        token = null;
        error.textContent = auth('invalidConfirmation');
        button.textContent = message('signIn');
      } else if (response.ok) {
        token = null;
        await onVerified(await response.json());
      } else {
        error.textContent = auth('requestError');
      }
    } catch {
      error.textContent = auth('requestError');
    } finally {
      button.disabled = false;
    }
  });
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
