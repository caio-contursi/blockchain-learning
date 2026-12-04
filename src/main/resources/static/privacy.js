import { apiFetch, getAuthToken, getCurrentUser, isAuthenticated } from './auth.js';
import { bindForm, bindNickname, bindPassword, formError, loadAuthConfig, openSignIn, passwordField, reportFieldError, ruleText } from './auth-ui.js';
import { message } from './onboarding.js';
import { validatePassword } from './validation.js';

const auth = (key) => message('auth.' + key);
const account = (key) => message('accountSettings.' + key);

export async function renderPrivacy(container) {
  container.innerHTML = `
    <article class="learning-panel privacy-panel" aria-labelledby="privacy-title">
      <h1 id="privacy-title">${message('privacy')}</h1>
      ${message('privacySections').map(([title, body]) => `
        <section><h2>${title}</h2><p>${body}</p></section>
      `).join('')}
      <section id="diagnostic-privacy">
        <h2>${message('firstDiagnostic.title')}</h2>
        <p>${message('firstDiagnostic.consent')}</p>
      </section>
      <section id="ai-privacy" hidden>
        <h2>${message('aiPrivacyTitle')}</h2>
        <p>${message('aiPrivacyBody')}</p>
      </section>
      <p class="learning-note">${message('imageCredits')}</p>
      <section>
        <h2>${message('privacyContactTitle')}</h2>
        <p id="privacy-contact">${message('privacyContactFallback')}</p>
        <p class="privacy-references">
          <a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm">LGPD</a>
          <a href="https://eur-lex.europa.eu/eli/reg/2016/679">${message('gdprLabel')}</a>
        </p>
      </section>
    </article>
  `;
  const contact = container.querySelector('#privacy-contact');
  const aiNotice = container.querySelector('#ai-privacy');
  try {
    const response = await fetch('/api/privacy/contact');
    if (!response.ok) return;
    const { controller, email, externalAiEnabled } = await response.json();
    aiNotice.hidden = !externalAiEnabled;
    if (email) {
      const link = document.createElement('a');
      link.href = `mailto:${email}`;
      link.textContent = email;
      contact.replaceChildren(message('privacyContactPrefix', { controller }), ' ', link);
    }
  } catch {
    // The notice remains available when its contact metadata cannot be fetched.
  }
}

export async function renderSettings(container, onDeleted, onProfileSaved) {
  if (!isAuthenticated()) {
    container.innerHTML = `
      <section class="learning-panel">
        <h1>${message('settings')}</h1>
        <p>${message('settingsSignIn')}</p>
        <div><button class="button button-primary" type="button">${message('signIn')}</button></div>
      </section>
    `;
    container.querySelector('button').addEventListener('click', openSignIn);
    return;
  }
  container.innerHTML = `
    <section class="learning-panel" aria-labelledby="settings-title">
      <h1 id="settings-title">${message('settings')}</h1>
      <section class="privacy-section" aria-labelledby="profile-title">
        <h2 id="profile-title">${account('profile')}</h2>
        <form class="auth-form settings-form" id="profile-form">
          <label for="profile-name">${auth('fullName')}</label>
          <input class="lab-field" id="profile-name" name="fullName" autocomplete="name" maxlength="100">
          <label for="profile-nickname">${auth('nickname')}</label>
          <input class="lab-field" id="profile-nickname" name="nickname" autocomplete="nickname" minlength="3"
            maxlength="20" autocapitalize="none" spellcheck="false" aria-describedby="profile-nickname-feedback" required>
          <p id="profile-nickname-feedback" class="auth-hint" role="status"></p>
          <p class="auth-error" role="alert"></p>
          <p class="auth-hint" role="status" data-form-status></p>
          <div class="learning-actions">
            <button class="button button-primary" type="submit">${account('saveProfile')}</button>
          </div>
        </form>
      </section>
      <section class="privacy-section" aria-labelledby="password-title">
        <h2 id="password-title">${auth('password')}</h2>
        <form class="auth-form settings-form" id="settings-password-form">
          ${passwordField('current-password', 'currentPassword', account('currentPassword'), 'current-password')}
          ${passwordField('new-password', 'newPassword', auth('newPassword'), 'new-password', true)}
          ${passwordField('confirm-password', 'confirmPassword', account('confirmPassword'), 'new-password')}
          <p class="auth-error" role="alert"></p>
          <p class="auth-hint" role="status" data-form-status></p>
          <div class="learning-actions">
            <button class="button button-primary" type="submit">${account('changePassword')}</button>
            <button class="button button-secondary" type="button" data-reset-password>${auth('forgotPassword')}</button>
          </div>
        </form>
      </section>
      <div class="privacy-section">
        <h2>${message('notifications')}</h2>
        <label class="notification-checkbox">
          <input type="checkbox" id="notification-opt-in" disabled>
          <span>${message('notificationOptIn')}</span>
        </label>
        <p class="account-status" id="settings-status" role="status"></p>
      </div>
      <div class="privacy-section">
        <h2>${message('deleteAccount')}</h2>
        <p>${message('deleteAccountDescription')}</p>
        <button class="button button-danger" type="button" id="delete-account">${message('deleteAccount')}</button>
      </div>
    </section>
  `;
  bindProfileSettings(container.querySelector('#profile-form'), onProfileSaved);
  bindPasswordSettings(container.querySelector('#settings-password-form'));
  const checkbox = container.querySelector('#notification-opt-in');
  const status = container.querySelector('#settings-status');
  container.querySelector('#delete-account').addEventListener('click', () => confirmDeletion(onDeleted));
  checkbox.addEventListener('change', async () => {
    const checked = checkbox.checked;
    checkbox.disabled = true;
    try {
      const response = await apiFetch('/api/account/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationOptIn: checked }),
      });
      if (!response.ok) throw new Error('Settings request failed');
      status.textContent = message('settingsSaved');
    } catch {
      checkbox.checked = !checked;
      status.textContent = message('settingsError');
    } finally {
      checkbox.disabled = false;
    }
  });
  try {
    const response = await apiFetch('/api/account');
    if (!response.ok) throw new Error('Settings request failed');
    checkbox.checked = (await response.json()).notificationOptIn;
    checkbox.disabled = false;
  } catch {
    status.textContent = message('settingsError');
  }
}

function bindProfileSettings(form, onProfileSaved) {
  const { fullName, nickname } = getCurrentUser();
  form.elements.fullName.value = fullName ?? '';
  form.elements.nickname.value = nickname;
  const checkNickname = bindNickname(form, { ownNickname: () => getCurrentUser()?.nickname ?? '' });
  bindForm(form, async (values) => {
    const submittedNickname = values.get('nickname');
    if (!await checkNickname(submittedNickname)) {
      if (form.elements.nickname.value === submittedNickname) form.elements.nickname.focus();
      return;
    }
    const token = getAuthToken();
    if (!token) return;
    const response = await apiFetch('/api/account/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: values.get('fullName'), nickname: submittedNickname }),
    });
    if (response.status === 400 || response.status === 409) return reportFieldError(form, response);
    if (!response.ok) throw new Error('Profile update failed');
    const user = await response.json();
    if (getAuthToken() !== token) return;
    if (form.elements.fullName.value === values.get('fullName')) form.elements.fullName.value = user.fullName ?? "";
    if (form.elements.nickname.value === submittedNickname) form.elements.nickname.value = user.nickname;
    form.querySelector('[data-form-status]').textContent = account('profileSaved');
    onProfileSaved(user);
  });
}

function bindPasswordSettings(form) {
  bindPassword(form, () => getCurrentUser() ?? {});
  const reset = form.querySelector('[data-reset-password]');
  // Password recovery by email exists only while the email switch is on.
  reset.hidden = true;
  void loadAuthConfig().then((config) => { if (config.emailLoginEnabled) reset.hidden = false; else reset.remove(); });
  reset.addEventListener('click', () => {
    openSignIn({ view: 'forgot', email: getCurrentUser()?.email ?? '' });
  });
  bindForm(form, async (values) => {
    const currentPassword = values.get('currentPassword');
    const newPassword = values.get('newPassword');
    const user = getCurrentUser();
    if (!user) return;
    const problems = validatePassword(newPassword, user.email, user.nickname);
    if (problems.length) {
      formError(form, problems.map(ruleText).join(' '), 'newPassword');
      return;
    }
    if (newPassword !== values.get('confirmPassword')) {
      formError(form, account('passwordMismatch'), 'confirmPassword');
      return;
    }
    const response = await apiFetch('/api/account/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (response.status === 400) return reportFieldError(form, response);
    if (!response.ok) throw new Error('Password update failed');
    form.reset();
    for (const toggle of form.querySelectorAll('[data-show-password]')) {
      if (toggle.previousElementSibling.type === 'text') toggle.click();
    }
    form.elements.newPassword.dispatchEvent(new Event('input', { bubbles: true }));
    form.querySelector('[data-form-status]').textContent = account('passwordChanged');
  });
}

function confirmDeletion(onDeleted) {
  const dialog = document.createElement('dialog');
  dialog.className = 'account-dialog';
  dialog.setAttribute('aria-labelledby', 'confirm-deletion-title');
  dialog.innerHTML = `
    <h2 id="confirm-deletion-title">${message('confirmDeletionTitle')}</h2>
    <p>${message('confirmDeletionBody')}</p>
    <div class="learning-actions">
      <button class="button button-secondary" type="button" data-cancel autofocus>${message('cancel')}</button>
      <button class="button button-danger" type="button" data-confirm>${message('deleteAccount')}</button>
    </div>
    <p class="account-status" role="status"></p>
  `;
  document.body.append(dialog);
  const cancel = dialog.querySelector('[data-cancel]');
  const confirm = dialog.querySelector('[data-confirm]');
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('cancel', (event) => {
    if (confirm.disabled) event.preventDefault();
  });
  confirm.addEventListener('click', async () => {
    confirm.disabled = true;
    cancel.disabled = true;
    try {
      const response = await apiFetch('/api/account', { method: 'DELETE' });
      if (!response.ok) throw new Error('Account deletion failed');
    } catch {
      dialog.querySelector('[role="status"]').textContent = message('deletionError');
      confirm.disabled = false;
      cancel.disabled = false;
      return;
    }
    dialog.close();
    onDeleted();
  });
  dialog.showModal();
}
