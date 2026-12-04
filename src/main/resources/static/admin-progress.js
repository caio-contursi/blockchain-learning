import { apiFetch } from './auth.js';
import { message } from './onboarding.js';

const t = (key) => message('adminProgress.' + key);
const CLASS_IDS = ['lesson1', 'hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function number(value) {
  return new Intl.NumberFormat(document.documentElement.lang || 'pt-BR').format(value);
}

function summaryCard(label, value) {
  return `<div class="admin-card"><dt>${escapeHtml(label)}</dt><dd>${number(value)}</dd></div>`;
}

function ensureStyles() {
  if (document.querySelector('link[data-admin-progress]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = './admin-progress.css?v=1';
  link.dataset.adminProgress = '';
  document.head.append(link);
}

export async function renderAdminProgress(container) {
  ensureStyles();
  container.innerHTML = `
    <article class="learning-panel admin-panel" aria-labelledby="admin-progress-title">
      <h1 id="admin-progress-title" tabindex="-1">${t('title')}</h1>
      <p class="learning-note">${t('privacyNote')}</p>
      <div data-admin-body role="status">${t('loading')}</div>
    </article>`;
  container.querySelector('h1').focus();
  const body = container.querySelector('[data-admin-body]');
  try {
    const response = await apiFetch('/api/admin/class-progress');
    if (response.status === 403 || response.status === 401) {
      body.removeAttribute('role');
      body.innerHTML = `<p class="auth-error">${t('forbidden')}</p>`;
      return;
    }
    if (!response.ok) throw new Error(String(response.status));
    body.removeAttribute('role');
    body.innerHTML = draw(await response.json());
  } catch {
    body.innerHTML = `<p class="auth-error" role="alert">${t('error')}</p>`;
  }
}

function questionTables(stats) {
  const tables = CLASS_IDS.map((id) => {
    const list = stats?.[id] ?? [];
    if (!list.length) return '';
    const rows = list.map((q) => `<tr><th scope="row">${escapeHtml(q.prompt)}</th><td>${number(q.responses)}</td><td>${number(q.wrongPercent)}%</td></tr>`).join('');
    return `<h3>${t('classes.' + id)}</h3><div class="admin-table-wrap"><table class="admin-table"><thead><tr>
      <th scope="col">${t('question')}</th><th scope="col">${t('responses')}</th><th scope="col">${t('wrong')}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }).join('');
  return tables || `<p>${t('none')}</p>`;
}

function draw(report) {
  const rows = CLASS_IDS.map((id) => {
    const test = report.classTests?.[id] ?? { finished: 0, averageScorePercent: null };
    const average = test.averageScorePercent == null ? '—' : `${Math.round(test.averageScorePercent)}%`;
    return `<tr><th scope="row">${t('classes.' + id)}</th>
      <td>${number(report.finishedClasses?.[id] ?? 0)}</td>
      <td>${number(test.finished)}</td><td>${average}</td></tr>`;
  }).join('');
  const actions = Object.entries(report.activityByAction ?? {}).map(([action, total]) =>
    `<tr><th scope="row">${escapeHtml(action)}</th><td>${number(total)}</td></tr>`).join('');
  const learners = (report.learners ?? []).map((learner) =>
    `<tr><th scope="row">${escapeHtml(learner.nickname)}</th>
      <td>${learner.joinedAt ? escapeHtml(new Date(learner.joinedAt).toLocaleDateString(document.documentElement.lang || 'pt-BR')) : '—'}</td>
      <td>${learner.diagnosticDone ? t('yes') : t('no')}</td></tr>`).join('');
  return `
    <dl class="admin-cards">
      ${summaryCard(t('signUps'), report.signUps)}
      ${summaryCard(t('diagnostics'), report.finishedDiagnostics)}
      ${summaryCard(t('logins'), report.loginsLast24h)}
    </dl>
    <section><h2>${t('byClass')}</h2>
      <div class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th scope="col">${t('class')}</th><th scope="col">${t('finishedClass')}</th>
          <th scope="col">${t('finishedTest')}</th><th scope="col">${t('average')}</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <p class="learning-note">${t('testsNote')}</p></section>
    <section><h2>${t('questionStats')}</h2><p class="learning-note">${t('questionStatsNote')}</p>${questionTables(report.questionStats)}</section>
    <section><h2>${t('activity')}</h2>
      ${actions ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th scope="col">${t('action')}</th>
        <th scope="col">${t('total')}</th></tr></thead><tbody>${actions}</tbody></table></div>` : `<p>${t('none')}</p>`}</section>
    <section><h2>${t('learners')}</h2>
      ${learners ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th scope="col">${t('nickname')}</th>
        <th scope="col">${t('joined')}</th><th scope="col">${t('diagnosticDone')}</th></tr></thead>
        <tbody>${learners}</tbody></table></div>` : `<p>${t('none')}</p>`}</section>`;
}
