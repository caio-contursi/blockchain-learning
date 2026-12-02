import { message } from './onboarding.js';

export function explainDescriptionId(key, instance = '') {
  return `lab-explain-${key}${instance !== '' ? `-${instance}` : ''}`;
}

function escapeText(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function explainButton(key, instance, values = {}) {
  const id = explainDescriptionId(key, instance);
  const label = message(`labExplain.${key}.label`, values);
  const does = escapeText(message(`labExplain.${key}.does`, values));
  const watch = escapeText(message(`labExplain.${key}.watch`, values));
  const doesLabel = message('labExplain.doesLabel');
  const watchLabel = message('labExplain.watchLabel');
  return `
    <span class="lab-explain" lang="${document.documentElement.lang}">
      <button type="button" class="lab-explain-button"
        aria-label="${escapeText(message('labExplain.helpFor', { label }))}"
        aria-describedby="${id}" data-explain data-explain-label="${escapeText(label)}" aria-controls="${id}-popover"
        aria-expanded="false">?</button>
      <span class="sr-only" id="${id}">${doesLabel}. ${does} ${watchLabel}. ${watch}</span>
      <span class="lab-explain-popover" id="${id}-popover" popover="manual" aria-hidden="true">
        <span class="lab-explain-part"><strong>${doesLabel}</strong>${does}</span>
        <span class="lab-explain-part"><strong>${watchLabel}</strong>${watch}</span>
      </span>
    </span>`;
}

export function explainedButton(key, button, instance, values) {
  return `<span class="lab-explain-control">
    ${button(explainDescriptionId(key, instance))}
    ${explainButton(key, instance, values)}
  </span>`;
}

export function initExplanations(root) {
  let active;

  function close() {
    if (!active) return;
    const { button, popup } = active;
    active = undefined;
    button.setAttribute('aria-expanded', 'false');
    popup.hidePopover();
  }

  function position() {
    if (!active) return;
    const { button, popup } = active;
    if (!button.isConnected) {
      close();
      return;
    }

    const margin = 8;
    const viewport = document.documentElement;
    const anchor = button.getBoundingClientRect();
    if (anchor.bottom <= 0 || anchor.top >= viewport.clientHeight) {
      close();
      return;
    }

    const roomAbove = anchor.top - margin;
    const roomBelow = viewport.clientHeight - anchor.bottom - margin;
    popup.style.maxHeight = '';
    const above = popup.offsetHeight > roomBelow && roomAbove > roomBelow;
    popup.style.maxHeight = `${Math.max(0, above ? roomAbove : roomBelow)}px`;
    const left = Math.min(anchor.left, viewport.clientWidth - margin - popup.offsetWidth);
    popup.style.left = `${Math.max(margin, left)}px`;
    popup.style.top = `${above ? anchor.top - popup.offsetHeight : anchor.bottom}px`;
  }

  function open(button) {
    if (button === active?.button) return;
    close();
    const popup = document.getElementById(button.getAttribute('aria-controls'));
    active = { button, popup };
    popup.showPopover();
    button.setAttribute('aria-expanded', 'true');
    position();
  }

  root.addEventListener('pointerover', (event) => {
    const button = event.target.closest('[data-explain]');
    if (button && event.pointerType === 'mouse') open(button);
  });
  root.addEventListener('pointerout', (event) => {
    if (!active || event.pointerType !== 'mouse') return;
    const group = active.button.closest('.lab-explain');
    if (group.contains(event.target) && !group.contains(event.relatedTarget)
        && document.activeElement !== active.button) close();
  });
  root.addEventListener('focusin', (event) => {
    if (event.target.matches('[data-explain]')) open(event.target);
  });
  root.addEventListener('focusout', (event) => {
    if (event.target === active?.button) close();
  });
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-explain]');
    if (button) open(button);
  });
  document.addEventListener('pointerdown', (event) => {
    if (active && !active.button.closest('.lab-explain').contains(event.target)) close();
  });
  document.addEventListener('keydown', (event) => {
    if (active && event.key === 'Escape') {
      close();
      event.preventDefault();
    }
  });
  window.addEventListener('resize', position);
  document.addEventListener('scroll', position, true);
}
