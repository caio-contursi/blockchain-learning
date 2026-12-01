import { message } from './onboarding.js';

const DISMISSAL_KEY = 'blocolab.save-progress-dismissed.v1';

function emailForm(id) {
  return `
    <form class="magic-form">
      <label for="${id}">${message('emailAddress')}</label>
      <input class="lab-field" id="${id}" name="email" type="email" maxlength="160" autocomplete="email" required>
      <div class="learning-actions">
        <button class="button button-primary" type="submit">${message('sendLink')}</button>
        ${id === 'save-email' ? `<button class="button button-secondary" type="button" data-dismiss>${message('maybeLater')}</button>` : ''}
      </div>
      <p class="magic-status" role="status"></p>
    </form>
  `;
}

function bindEmailForm(form) {
  const status = form.querySelector('[role="status"]');
  const submit = form.querySelector('[type="submit"]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    status.textContent = message('sendingLink');
    try {
      const response = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.elements.email.value.trim(), language: document.documentElement.lang }),
      });
      if (response.ok) {
        status.textContent = message('checkEmail');
      } else {
        status.textContent = message(response.status === 400 ? 'invalidEmail' : 'sendLinkError');
      }
    } catch {
      status.textContent = message('sendLinkError');
    } finally {
      submit.disabled = false;
    }
  });
}

export function openSignIn() {
  const dialog = document.createElement('dialog');
  dialog.className = 'magic-dialog';
  dialog.setAttribute('aria-labelledby', 'magic-dialog-title');
  dialog.innerHTML = `
    <button class="button button-secondary magic-close" type="button">${message('close')}</button>
    <h2 id="magic-dialog-title">${message('signIn')}</h2>
    <p>${message('signInDescription')}</p>
    ${emailForm('login-email')}
  `;
  document.body.append(dialog);
  dialog.querySelector('.magic-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  bindEmailForm(dialog.querySelector('form'));
  dialog.querySelector('input').autofocus = true;
  dialog.showModal();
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
      ${emailForm('save-email')}
    </section>
  `;
  bindEmailForm(container.querySelector('form'));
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

export function renderLinkConfirmation(container, token, onVerified) {
  container.innerHTML = `
    <section class="learning-panel" aria-labelledby="confirm-login-title">
      <h1 id="confirm-login-title">${message('signIn')}</h1>
      <p>${message(token ? 'confirmLinkDescription' : 'invalidLink')}</p>
      <div class="learning-actions">
        <button class="button button-primary" type="button">${message(token ? 'confirmSignIn' : 'requestLink')}</button>
        <a class="button button-secondary" href="#inicio">${message('home')}</a>
      </div>
      <p class="magic-status" role="status"></p>
    </section>
  `;
  const button = container.querySelector('button');
  const status = container.querySelector('[role="status"]');
  button.addEventListener('click', async () => {
    if (!token) {
      openSignIn();
      return;
    }
    button.disabled = true;
    try {
      const response = await fetch('/api/auth/verify', {
        cache: 'no-store',
        headers: { 'X-Magic-Link-Token': token },
      });
      if (response.status === 401) {
        token = null;
        status.textContent = message('invalidLink');
        button.textContent = message('requestLink');
      } else if (response.ok) {
        token = null;
        await onVerified(await response.json());
      } else {
        status.textContent = message('verifyLinkError');
      }
    } catch {
      status.textContent = message('verifyLinkError');
    } finally {
      button.disabled = false;
    }
  });
}
