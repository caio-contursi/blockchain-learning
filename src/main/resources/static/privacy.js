import { apiFetch, isAuthenticated } from './auth.js';
import { openSignIn } from './auth-ui.js';
import { message } from './onboarding.js';

export async function renderPrivacy(container) {
  container.innerHTML = `
    <article class="learning-panel privacy-panel" aria-labelledby="privacy-title">
      <h1 id="privacy-title">${message('privacy')}</h1>
      ${message('privacySections').map(([title, body]) => `
        <section><h2>${title}</h2><p>${body}</p></section>
      `).join('')}
      <section id="ai-privacy" hidden>
        <h2>${message('aiPrivacyTitle')}</h2>
        <p>${message('aiPrivacyBody')}</p>
      </section>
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

export async function renderSettings(container, onDeleted) {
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
      <div class="privacy-section">
        <h2>${message('notifications')}</h2>
        <label class="notification-checkbox">
          <input type="checkbox" id="notification-opt-in" disabled>
          <span>${message('notificationOptIn')}</span>
        </label>
        <p class="magic-status" id="settings-status" role="status"></p>
      </div>
      <div class="privacy-section">
        <h2>${message('deleteAccount')}</h2>
        <p>${message('deleteAccountDescription')}</p>
        <button class="button button-danger" type="button" id="delete-account">${message('deleteAccount')}</button>
      </div>
    </section>
  `;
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

function confirmDeletion(onDeleted) {
  const dialog = document.createElement('dialog');
  dialog.className = 'magic-dialog';
  dialog.setAttribute('aria-labelledby', 'confirm-deletion-title');
  dialog.innerHTML = `
    <h2 id="confirm-deletion-title">${message('confirmDeletionTitle')}</h2>
    <p>${message('confirmDeletionBody')}</p>
    <div class="learning-actions">
      <button class="button button-secondary" type="button" data-cancel autofocus>${message('cancel')}</button>
      <button class="button button-danger" type="button" data-confirm>${message('deleteAccount')}</button>
    </div>
    <p class="magic-status" role="status"></p>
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
