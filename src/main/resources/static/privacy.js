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
    <section class="learning-panel profile-page" aria-labelledby="settings-title">
      <header class="profile-page-header">
        <h1 id="settings-title">${account('pageTitle')}</h1>
        <p>${account('pageIntro')}</p>
      </header>
      <section class="privacy-section profile-photo" aria-labelledby="photo-title">
        <h2 id="photo-title">${account('photoTitle')}</h2>
        <div class="profile-photo-row">
          <div class="profile-photo-frame" data-photo-frame>
            <img data-photo-image alt="${account('photoAlt')}" hidden>
            <span class="profile-photo-initial" data-photo-initial aria-hidden="true"></span>
          </div>
          <div class="profile-photo-controls">
            <p data-photo-none>${account('photoNone')}</p>
            <div class="learning-actions">
              <label class="button button-secondary profile-photo-pick">
                <input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" data-photo-input
                  aria-describedby="photo-hint photo-privacy">
                <span data-photo-pick-label>${account('photoAdd')}</span>
              </label>
              <button class="button button-secondary" type="button" data-photo-remove hidden>${account('photoRemove')}</button>
            </div>
            <p class="auth-hint" id="photo-hint">${account('photoHint').replace('{size}', PHOTO_LIMIT_LABEL)}</p>
            <p class="auth-hint" id="photo-privacy">${account('photoPrivacy')}</p>
            <p class="auth-error" id="photo-error" role="alert" data-photo-error></p>
            <p class="auth-hint" role="status" data-photo-status></p>
          </div>
        </div>
      </section>
      <section class="privacy-section" aria-labelledby="profile-title">
        <h2 id="profile-title">${account('profile')}</h2>
        <form class="auth-form settings-form" id="profile-form">
          <label for="profile-name">${auth('fullName')}</label>
          <input class="lab-field" id="profile-name" name="fullName" autocomplete="name" maxlength="100">
          <label for="profile-nickname">${auth('nickname')}</label>
          <input class="lab-field" id="profile-nickname" name="nickname" autocomplete="nickname" minlength="3"
            maxlength="20" autocapitalize="none" spellcheck="false" aria-describedby="profile-nickname-hint profile-nickname-feedback" required>
          <p id="profile-nickname-hint" class="auth-hint">${account('nicknameHint')}</p>
          <p id="profile-nickname-feedback" class="auth-hint" role="status"></p>
          <p class="auth-error" role="alert"></p>
          <p class="auth-hint" role="status" data-form-status></p>
          <div class="learning-actions">
            <button class="button button-primary" type="submit">${account('saveProfile')}</button>
          </div>
        </form>
      </section>
      <section class="privacy-section" aria-labelledby="email-title" data-email-section hidden>
        <h2 id="email-title">${account('emailTitle')}</h2>
        <form class="auth-form settings-form" id="settings-email-form">
          <label for="profile-email">${account('email')}</label>
          <input class="lab-field" id="profile-email" name="email" type="email" autocomplete="email" maxlength="254"
            spellcheck="false" autocapitalize="none" aria-describedby="profile-email-hint">
          <p id="profile-email-hint" class="auth-hint">${account('emailHint')}</p>
          ${passwordField('email-current-password', 'currentPassword', account('currentPassword'), 'current-password')}
          <p class="auth-error" role="alert"></p>
          <p class="auth-hint" role="status" data-form-status></p>
          <div class="learning-actions">
            <button class="button button-primary" type="submit">${account('saveEmail')}</button>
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
  bindPhotoSettings(container.querySelector('.profile-photo'));
  bindEmailSettings(container.querySelector('[data-email-section]'), onProfileSaved);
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

// ---- Goal 23 (ACC-14): profile photo and optional email ----
const PHOTO_LIMIT = 1024 * 1024;
const PHOTO_LIMIT_LABEL = '1 MB';
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** A client-side check before upload; the server checks the file's content again. */
export function photoProblem(file) {
  if (!file) return null;
  if (!PHOTO_TYPES.includes(file.type)) return 'photoType';
  if (file.size > PHOTO_LIMIT) return 'photoSize';
  return null;
}

function bindPhotoSettings(section) {
  const image = section.querySelector('[data-photo-image]');
  const initial = section.querySelector('[data-photo-initial]');
  const none = section.querySelector('[data-photo-none]');
  const input = section.querySelector('[data-photo-input]');
  const pickLabel = section.querySelector('[data-photo-pick-label]');
  const remove = section.querySelector('[data-photo-remove]');
  const error = section.querySelector('[data-photo-error]');
  const status = section.querySelector('[data-photo-status]');
  const photoText = (key) => account(key).replace('{size}', PHOTO_LIMIT_LABEL);
  const describedBy = input.getAttribute('aria-describedby');
  // The error is tied to the file input so a screen reader hears it again on focus.
  function setError(text) {
    error.textContent = text;
    input.setAttribute('aria-describedby', text ? `${describedBy} photo-error` : describedBy);
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  initial.textContent = (getCurrentUser()?.nickname ?? '?').slice(0, 1).toUpperCase();

  function show(blob) {
    image.hidden = !blob;
    if (blob) {
      // The decoded picture stays in the <img>; the blob: URL is released as soon as it is read.
      const url = URL.createObjectURL(blob);
      const release = () => URL.revokeObjectURL(url);
      image.addEventListener('load', release, { once: true });
      image.addEventListener('error', release, { once: true });
      image.src = url;
    } else image.removeAttribute('src');
    initial.hidden = Boolean(blob);
    none.hidden = Boolean(blob);
    remove.hidden = !blob;
    pickLabel.textContent = account(blob ? 'photoReplace' : 'photoAdd');
  }

  function busy(on) {
    input.disabled = on;
    remove.disabled = on;
    section.toggleAttribute('aria-busy', on);
  }

  async function load() {
    try {
      const response = await apiFetch('/api/account/photo');
      if (!section.isConnected) return;
      show(response.ok ? await response.blob() : null);
    } catch {
      if (section.isConnected) show(null);
    }
  }

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError('');
    status.textContent = '';
    const problem = photoProblem(file);
    if (problem) {
      setError(photoText(problem));
      return;
    }
    busy(true);
    status.textContent = account('photoUploading');
    try {
      const response = await apiFetch('/api/account/photo', { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      if (!section.isConnected) return;
      if (response.status === 413) throw Object.assign(new Error('size'), { key: 'photoSize' });
      if (response.status === 400) throw Object.assign(new Error('type'), { key: 'photoType' });
      if (!response.ok) throw new Error('Photo upload failed');
      show(file);
      status.textContent = account('photoSaved');
    } catch (failure) {
      if (!section.isConnected) return;
      status.textContent = '';
      setError(photoText(failure.key ?? 'photoError'));
    } finally {
      busy(false);
    }
  });

  remove.addEventListener('click', async () => {
    setError('');
    busy(true);
    try {
      const response = await apiFetch('/api/account/photo', { method: 'DELETE' });
      if (!response.ok) throw new Error('Photo removal failed');
      if (!section.isConnected) return;
      show(null);
      status.textContent = account('photoRemoved');
      input.focus();
    } catch {
      if (section.isConnected) setError(account('photoRemoveError'));
    } finally {
      busy(false);
    }
  });

  void load();
}

/** The optional email: shown while email sign-in is on, or while the account still has one to remove. */
function bindEmailSettings(section, onProfileSaved) {
  const form = section.querySelector('form');
  const field = form.elements.email;
  const currentEmail = () => getCurrentUser()?.email ?? '';
  field.value = currentEmail();
  bindPassword(form, () => getCurrentUser() ?? {});
  void loadAuthConfig().then((config) => {
    if (section.isConnected) section.hidden = !config.emailLoginEnabled && !currentEmail();
  });
  bindForm(form, async (values) => {
    const email = String(values.get('email') ?? '').trim();
    const token = getAuthToken();
    if (!token) return;
    const response = await apiFetch('/api/account/email', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: values.get('currentPassword'), email }),
    });
    if (response.status === 409) return formError(form, account('emailUnavailable'), 'email');
    if (response.status === 400) {
      const { field: name, rules } = await response.json();
      const rule = Array.isArray(rules) ? rules[0] : null;
      const text = rule === 'email.disabled' ? account('emailDisabled')
        : rule === 'email.taken' ? account('emailUnavailable') : ruleText(rule);
      return formError(form, text, name);
    }
    if (!response.ok) throw new Error('Email update failed');
    const user = await response.json();
    if (getAuthToken() !== token) return;
    field.value = user.email ?? '';
    form.elements.currentPassword.value = '';
    form.querySelector('[data-form-status]').textContent = account(user.email ? 'emailSaved' : 'emailRemoved');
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
