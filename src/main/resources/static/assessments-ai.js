import { icon } from './icons.js';
import { apiFetch } from './auth.js';
import { message } from './onboarding.js';
import { renderClassTests } from './class-tests.js';

const CONCEPTS = ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];
const assessment = (key, values) => message(`adaptiveUI.${key}`, values);
const conceptLabel = (id) => message('labNames')[CONCEPTS.indexOf(id)] ?? id;
const behavior = (flag) => assessment('behaviors')?.[flag] ?? assessment('behaviors.unknown');
const levelLabel = (level) => assessment('level', { level });
const english = () => document.documentElement.lang === 'en';

function runAnalysis(run) {
  if (!english()) return run.aiDiagnosis ?? '';
  if (run.aiDiagnosisEn) return run.aiDiagnosisEn;
  const labels = { score: run.scorePercent, before: run.levelBefore, after: run.levelAfter };
  return assessment(run.levelBefore === run.levelAfter ? 'analysisSameLevel' : 'analysisRun', labels);
}

function escapeText(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
  return (value ?? '').replace(/[&<>]/g, (character) => entities[character]);
}

function renderLevelStepper(currentLevel) {
  return `
    <ol class="level-stepper" role="list" aria-label="${assessment('stepper')}">
      ${Object.entries(assessment('levelNames')).map(([position, [name, description]]) => {
        const level = Number(position);
        const state = level === currentLevel ? 'currentStage' : level < currentLevel ? 'unlockedStage' : 'lockedStage';
        return `
          <li class="level-pill ${level === currentLevel ? 'is-current' : level < currentLevel ? 'is-unlocked' : ''}"
            ${level === currentLevel ? 'aria-current="step"' : ''}>
            <strong>${levelLabel(level)} · ${name}</strong>
            <span class="level-description">${description}</span>
            <span class="sr-only">${assessment(state)}</span>
          </li>
        `;
      }).join('')}
    </ol>
  `;
}

function renderCompletedRunCard(run, { onStartNext, isDiagnosticView }) {
  const promoted = run.levelAfter > run.levelBefore;
  return `
    <section class="panel reading-width" style="max-width:880px">
      <div class="score-single" style="justify-content:space-between;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:14px">
          <span class="score-number">${run.correctCount}/${run.totalQuestions}</span>
          <div>
            <h2>${assessment(run.assessmentType === 'DIAGNOSTIC' ? 'diagnosticComplete' : 'runComplete', { level: run.targetLevel })}</h2>
            <p>${assessment('runScore', { score: run.scorePercent })} <strong>${behavior(run.behaviorProfile)}</strong></p>
          </div>
        </div>
        <span class="rea-badge ${promoted ? 'is-valid' : ''}" style="font-size:.86rem;padding:.4rem .85rem">
          ${promoted ? assessment('promoted', { before: run.levelBefore, after: run.levelAfter }) : levelLabel(run.levelAfter)}
        </span>
      </div>

      <div class="recommendation" style="margin-top:1.1rem">
        <span class="note-icon">${icon('brain')}</span>
        <div>
          <h3>${assessment('analysis')}</h3>
          <p>${escapeText(runAnalysis(run))}</p>
          ${run.nextStepRecommendation ? `<p style="font-weight:650;margin-top:.45rem">${escapeText(english() ? assessment('nextPractice') : run.nextStepRecommendation)}</p>` : ''}
        </div>
      </div>

      <div class="form-actions" style="margin-top:1.2rem">
        ${isDiagnosticView
          ? `<a class="button button-primary" href="#avaliacoes">${icon('play')} ${assessment('openLevel', { level: run.levelAfter })}</a>`
          : `<button class="button button-primary" type="button" id="btn-generate-next-eval">${icon('bolt')} ${assessment('newRun', { level: run.levelAfter })}</button>`}
        <a class="button button-secondary" href="#estatisticas" data-assessment-statistics>${icon('chart')} ${assessment('openStats')}</a>
      </div>
    </section>
  `;
}

function renderActiveAssessmentQuiz(container, run, { sessionId, onRunUpdated, isDiagnosticView, focusQuestion = false }) {
  let currentIdx = run.questions.findIndex((q) => !q.answered);
  if (currentIdx < 0) currentIdx = run.questions.length - 1;

  let lastFeedback = null;
  let timerInterval = null;

  function mountQuestion(focus = false) {
    clearInterval(timerInterval);
    const q = run.questions[currentIdx];
    const copy = english() && q.english ? q.english : q;
    const contentLanguage = english() && !q.english ? ' lang="pt-BR"' : '';
    const isAnswered = Boolean(q.answered);
    const startPerf = performance.now();
    let optionSwitches = 0;
    let firstChoiceMade = false;

    container.innerHTML = `
      <section class="panel reading-width" style="max-width:860px">
        <div class="question-meta">
          <span>${assessment('question', { current: currentIdx + 1, total: run.totalQuestions, level: q.difficultyLevel })}</span>
          <span>${assessment('topic')} <strong>${conceptLabel(q.conceptId)}</strong> · <span id="live-q-timer">0s</span></span>
        </div>
        <progress class="quiz-progress" aria-label="${assessment('progress')}" max="${run.totalQuestions}" value="${run.answeredCount}"></progress>

        <form id="adaptive-quiz-form">
          <fieldset class="question"${contentLanguage}>
            <legend class="question-legend" tabindex="-1">${escapeText(copy.prompt)}</legend>
            ${copy.options.map((opt, idx) => `
              <label class="option${isAnswered && q.correctIndex === idx ? ' option-correct' : ''}${isAnswered && q.selectedOption === idx && q.correctIndex !== idx ? ' option-incorrect' : ''}">
                <input type="radio" name="answer" value="${idx}" ${q.selectedOption === idx ? 'checked' : ''} ${isAnswered ? 'disabled' : 'required'}>
                <span>${escapeText(opt)}</span>
                ${isAnswered && q.correctIndex === idx ? icon('check') : ''}
              </label>
            `).join('')}
          </fieldset>

          ${!isAnswered ? `
            <div class="confidence-bar" role="group" aria-label="${assessment('confidence')}">
              <span style="font-size:.83rem;font-weight:650;color:var(--muted)">${assessment('confidence')}</span>
              ${Object.entries(assessment('confidenceLevels')).map(([id, label]) => `
                <label class="confidence-chip"><input type="radio" name="confidence" value="${id}" ${id === 'MEDIUM' ? 'checked' : ''}>${label}</label>
              `).join('')}
            </div>
            <div class="form-actions">
              <button class="button button-primary" type="submit">${assessment('submit')}</button>
            </div>
            <p id="assessment-answer-error" role="alert"></p>
          ` : ''}
        </form>

        ${isAnswered ? `
          <div class="feedback ${q.correct ? 'feedback-good' : 'feedback-retry'}">
            <span>${icon(q.correct ? 'check' : 'info')}</span>
            <div>
              <h3 id="assessment-feedback" tabindex="-1">${assessment(q.correct ? 'correct' : 'incorrect')}</h3>
              <p${contentLanguage}>${escapeText(copy.explanation)}</p>
              ${!q.correct && copy.remediationTip ? `<p style="margin-top:.35rem"><strong>${assessment('tip')}</strong> <span${contentLanguage}>${escapeText(copy.remediationTip)}</span></p>` : ''}
              ${lastFeedback ? `
                <p style="margin-top:.55rem;font-size:.82rem;opacity:.92">
                  <strong>${assessment('answerTelemetry')}</strong> ${behavior(lastFeedback.behaviorFlag)}
                  · IRT θ <code>${lastFeedback.thetaBefore} → ${lastFeedback.thetaAfter}</code>
                  · ${assessment('masteryShort')} <strong>${lastFeedback.masteryPercentAfter}%</strong>
                </p>
              ` : ''}
              <div style="margin-top:.55rem">
                <a class="assessment-lab-link" href="#lab-${q.conceptId}">${assessment('openLab', { topic: conceptLabel(q.conceptId) })} →</a>
              </div>
            </div>
          </div>

          <div class="form-actions">
            ${run.status === 'COMPLETED'
              ? `<button class="button button-primary" type="button" id="btn-finish-summary">${icon('brain')} ${assessment('completeSummary')}</button>`
              : `<button class="button button-primary" type="button" id="btn-next-q">${assessment('nextQuestion')} →</button>`}
          </div>
        ` : ''}
      </section>
    `;
    if (focus) container.querySelector(isAnswered ? '#assessment-feedback' : '.question-legend').focus();

    if (!isAnswered) {
      const timerEl = container.querySelector('#live-q-timer');
      timerInterval = setInterval(() => {
        if (!document.body.contains(timerEl)) {
          clearInterval(timerInterval);
          return;
        }
        const secs = Math.floor((performance.now() - startPerf) / 1000);
        timerEl.textContent = `${secs}s`;
      }, 500);

      container.querySelectorAll('input[name="answer"]').forEach((radio) => {
        radio.addEventListener('change', () => {
          if (firstChoiceMade) optionSwitches += 1;
          firstChoiceMade = true;
        });
      });

      container.querySelector('#adaptive-quiz-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const selectedOption = Number(formData.get('answer'));
        const confidenceLevel = String(formData.get('confidence') || 'MEDIUM');
        const responseTimeMs = Math.round(performance.now() - startPerf);

        const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = assessment('processing');
        const error = container.querySelector('#assessment-answer-error');
        error.textContent = '';

        try {
          const res = await apiFetch(`/api/assessments/sessions/${sessionId}/runs/${run.runId}/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: q.id, selectedOption, responseTimeMs, optionSwitches, confidenceLevel }),
          });
          if (!res.ok) throw new Error('Assessment answer could not save');
          const payload = await res.json();
          lastFeedback = payload;
          run = payload.run;
          await onRunUpdated();
          if (container.isConnected) mountQuestion(true);
        } catch {
          submitBtn.disabled = false;
          submitBtn.textContent = assessment('submit');
          error.textContent = assessment('answerError');
        }
      });
    } else {
      container.querySelector('#btn-next-q')?.addEventListener('click', () => {
        lastFeedback = null;
        const nextUnanswered = run.questions.findIndex((item) => !item.answered);
        currentIdx = nextUnanswered >= 0 ? nextUnanswered : Math.min(run.questions.length - 1, currentIdx + 1);
        mountQuestion(true);
      });

      container.querySelector('#btn-finish-summary')?.addEventListener('click', () => {
        container.innerHTML = renderCompletedRunCard(run, { isDiagnosticView });
        const heading = container.querySelector('h2');
        heading.tabIndex = -1;
        heading.focus();
        container.querySelector('#btn-generate-next-eval')?.addEventListener('click', async () => {
          const startRes = await apiFetch(`/api/assessments/sessions/${sessionId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assessmentType: 'LEVEL_PROGRESSION', requestedLevel: run.levelAfter }),
          });
          if (startRes.ok) {
            run = await startRes.json();
            await onRunUpdated();
            currentIdx = 0;
            lastFeedback = null;
            if (container.isConnected) mountQuestion(true);
          }
        });
      });
    }
  }

  mountQuestion(focusQuestion);
}

export async function renderDiagnosticView(container, { sessionId, dashboard, onRefreshDashboard }) {
  const completedDiag = (dashboard?.recentRuns ?? []).find((r) => r.assessmentType === 'DIAGNOSTIC');

  if (dashboard?.activeRun?.assessmentType === 'DIAGNOSTIC') {
    const wrapper = document.createElement('div');
    container.replaceChildren(wrapper);
    renderActiveAssessmentQuiz(wrapper, dashboard.activeRun, {
      sessionId,
      onRunUpdated: onRefreshDashboard,
      isDiagnosticView: true,
    });
    return;
  }

  if (completedDiag) {
    container.innerHTML = `
      ${renderCompletedRunCard(completedDiag, { isDiagnosticView: true })}
      <div style="margin-top:1rem">
        <button class="lab-button" type="button" id="btn-retake-diag">${icon('reset')} ${assessment('retakeDiagnostic')}</button>
      </div>
    `;
    container.querySelector('#btn-retake-diag')?.addEventListener('click', async () => {
      const res = await apiFetch(`/api/assessments/sessions/${sessionId}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentType: 'DIAGNOSTIC' }),
      });
      if (res.ok) {
        const newRun = await res.json();
        await onRefreshDashboard();
        const wrapper = document.createElement('div');
        container.replaceChildren(wrapper);
        renderActiveAssessmentQuiz(wrapper, newRun, {
          sessionId,
          onRunUpdated: onRefreshDashboard,
          isDiagnosticView: true,
          focusQuestion: true,
        });
      }
    });
    return;
  }

  container.innerHTML = `
    <section class="panel reading-width" style="max-width:820px">
      <h2>${assessment('diagnosticTitle')}</h2>
      <p>${assessment('diagnosticIntro')}</p>
      <div class="form-actions">
        <button class="button button-primary" type="button" id="btn-start-diag">${icon('play')} ${assessment('startDiagnostic')}</button>
      </div>
    </section>
  `;

  container.querySelector('#btn-start-diag').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const res = await apiFetch(`/api/assessments/sessions/${sessionId}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assessmentType: 'DIAGNOSTIC' }),
    });
    if (res.ok) {
      const run = await res.json();
      await onRefreshDashboard();
      const wrapper = document.createElement('div');
      container.replaceChildren(wrapper);
      renderActiveAssessmentQuiz(wrapper, run, {
        sessionId,
        onRunUpdated: onRefreshDashboard,
        isDiagnosticView: true,
        focusQuestion: true,
      });
    }
  });
}

function renderAdaptiveProgressionView(container, { sessionId, dashboard, onRefreshDashboard }) {
  const currentLevel = dashboard?.globalLevel ?? 1;

  container.innerHTML = `
    <div id="assessment-level-steps">${renderLevelStepper(currentLevel)}</div>
    <div id="progression-stage"></div>
  `;

  const stage = container.querySelector('#progression-stage');

  if (dashboard?.activeRun?.assessmentType === 'LEVEL_PROGRESSION') {
    renderActiveAssessmentQuiz(stage, dashboard.activeRun, {
      sessionId,
      onRunUpdated: onRefreshDashboard,
      isDiagnosticView: false,
    });
    return;
  }

  const concepts = dashboard?.conceptMastery ?? [];
  const lastLevelRun = (dashboard?.recentRuns ?? []).find((r) => r.assessmentType === 'LEVEL_PROGRESSION');

  stage.innerHTML = `
    <section class="panel" style="margin-bottom:1.15rem">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:1rem">
        <div style="max-width:620px">
          <h2>${assessment('startTitle', { level: currentLevel })}</h2>
          <p>${assessment('startIntro')}</p>
        </div>
        <div class="rea-badge" style="font-size:.86rem;padding:.45rem .85rem">
          ${assessment('globalMastery')} · ${dashboard?.overallMasteryPercent ?? 25}%
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:end;gap:.8rem;margin-top:1.15rem">
        <div>
          <label class="lab-label" for="eval-focus-select">${assessment('focus')}</label>
          <select class="lab-field" id="eval-focus-select">
            <option value="">${assessment('automatic')}</option>
            ${concepts.map((c) => `<option value="${c.conceptId}">${assessment('focusOption',
              { topic: conceptLabel(c.conceptId), mastery: c.masteryPercent, level: c.unlockedLevel })}</option>`).join('')}
          </select>
        </div>
        <button class="button button-primary" type="button" id="btn-start-adaptive">
          ${icon('brain')} ${assessment('start', { level: currentLevel })}
        </button>
      </div>
      <p role="alert" id="progression-error"></p>
    </section>

    ${lastLevelRun ? `
      <div style="margin-top:1rem">
        ${renderCompletedRunCard(lastLevelRun, { isDiagnosticView: false })}
      </div>
    ` : ''}
  `;

  async function launchProgression(button, focusConcept = null) {
    const error = stage.querySelector('#progression-error');
    error.textContent = '';
    button.disabled = true;
    try {
      const res = await apiFetch(`/api/assessments/sessions/${sessionId}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentType: 'LEVEL_PROGRESSION', requestedLevel: currentLevel, focusConcept }),
      });
      if (!res.ok) throw new Error('Assessment could not start');
      const run = await res.json();
      await onRefreshDashboard();
      if (!stage.isConnected) return;
      renderActiveAssessmentQuiz(stage, run, {
        sessionId,
        onRunUpdated: onRefreshDashboard,
        isDiagnosticView: false,
        focusQuestion: true,
      });
    } catch {
      button.disabled = false;
      error.textContent = message('assessmentStartError');
    }
  }

  stage.querySelector('#btn-start-adaptive')?.addEventListener('click', (e) => {
    const focus = stage.querySelector('#eval-focus-select')?.value || null;
    void launchProgression(e.currentTarget, focus);
  });

  stage.querySelector('#btn-generate-next-eval')?.addEventListener('click', (e) => {
    void launchProgression(e.currentTarget);
  });
}

export function renderAdaptiveAssessmentView(container, { sessionId, dashboard, onRefreshDashboard }) {
  container.innerHTML = `
    <section aria-labelledby="class-tests-title">
      <h2 id="class-tests-title" class="assessment-section-title">${message('classTests.title')}</h2>
      <p>${message('classTests.intro')}</p>
      <div id="class-tests"></div>
    </section>
    <section aria-labelledby="adaptive-levels-title">
      <h2 id="adaptive-levels-title" class="assessment-section-title">${message('assessmentLevels')}</h2>
      <div id="adaptive-levels"></div>
    </section>
    <section aria-labelledby="adaptive-statistics-title">
      <h2 id="adaptive-statistics-title" class="assessment-section-title" tabindex="-1">${message('assessmentStatistics')}</h2>
      <div id="adaptive-statistics"></div>
    </section>
  `;
  void renderClassTests(container.querySelector('#class-tests'));
  const levels = container.querySelector('#adaptive-levels');
  const statistics = container.querySelector('#adaptive-statistics');
  const statsTitle = container.querySelector('#adaptive-statistics-title');
  renderAiStatisticsView(statistics, { dashboard });
  renderAdaptiveProgressionView(levels, {
    sessionId,
    dashboard,
    onRefreshDashboard: async () => {
      const updated = await onRefreshDashboard();
      if (!updated || !container.isConnected) return;
      levels.querySelector('#assessment-level-steps').innerHTML = renderLevelStepper(updated.globalLevel);
      renderAiStatisticsView(statistics, { dashboard: updated });
    },
  });
  levels.addEventListener('click', (event) => {
    if (!event.target.closest('[data-assessment-statistics]')) return;
    event.preventDefault();
    statsTitle.focus();
  });
}

function renderAiStatisticsView(container, { dashboard }) {
  if (!dashboard) {
    container.textContent = message('assessmentLoading');
    return;
  }

  const avgSec = ((dashboard.avgResponseTimeMs ?? 0) / 1000).toFixed(1);
  const concepts = dashboard.conceptMastery ?? [];
  const telemetry = dashboard.recentTelemetry ?? [];
  const runs = dashboard.recentRuns ?? [];
  const latestAnalysis = runs.find((run) => run.aiDiagnosis);
  const summary = latestAnalysis ? runAnalysis(latestAnalysis) : english()
    ? (concepts.some((concept) => concept.attemptsCount)
      ? assessment('analysisSummary', {
        level: dashboard.globalLevel, mastery: dashboard.overallMasteryPercent, calibration: dashboard.calibrationScore,
      })
      : assessment('introAnalysis'))
    : dashboard.aiNarrativeSummary;

  container.innerHTML = `
    <div class="lab-layout">
      <div class="recommendation" style="margin-top:0">
        <span class="note-icon">${icon('brain')}</span>
        <div>
          <h3>${assessment('analysis')}</h3>
          <p id="adaptive-analysis">${escapeText(summary)}</p>
        </div>
      </div>

      <div class="stats-kpi-grid">
        <div class="stats-kpi">
          <span>${assessment('globalLevel')}</span>
          <strong>${levelLabel(dashboard.globalLevel)} / 5</strong>
        </div>
        <div class="stats-kpi">
          <span>${assessment('masteryTheta')}</span>
          <strong>${dashboard.overallMasteryPercent}% <small style="font-size:.88rem;color:var(--muted)">(θ ${dashboard.overallTheta})</small></strong>
        </div>
        <div class="stats-kpi">
          <span>${assessment('timeHesitation')}</span>
          <strong>${avgSec}s <small style="font-size:.88rem;color:var(--muted)">(${dashboard.hesitationRate}%)</small></strong>
        </div>
        <div class="stats-kpi">
          <span>${assessment('calibration')}</span>
          <strong>${dashboard.calibrationScore}%</strong>
        </div>
      </div>

      <section class="panel">
        <h3>${assessment('proficiency')}</h3>
        <p>${assessment('proficiencyIntro')}</p>
        <div class="mastery-grid" style="margin-top:1rem">
          ${concepts.map((c) => `
            <article class="mastery-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem">
                <strong style="font-size:.96rem">${conceptLabel(c.conceptId)}</strong>
                <span class="rea-badge ${c.masteryPercent >= 70 ? 'is-valid' : ''}">${levelLabel(c.unlockedLevel)} · ${c.masteryPercent}%</span>
              </div>
              <div class="mastery-bar-track">
                <div class="mastery-bar-fill" style="width:${c.masteryPercent}%"></div>
              </div>
              <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:.35rem;font-size:.78rem;color:var(--muted)">
                <span>IRT θ <code>${c.theta}</code> · ${assessment('correctCount')} ${c.correctCount}/${c.attemptsCount}</span>
                <span>${assessment('activities')} ${c.completedMissions}/${c.totalMissions} · ${assessment('profile')} ${behavior(c.behaviorProfile)}</span>
              </div>
              ${c.dominantErrorDescription ? `
                <div class="assessment-review-topic">
                  ${escapeText(english() ? assessment('reviewTopic') : c.dominantErrorDescription)}
                </div>
              ` : ''}
            </article>
          `).join('')}
        </div>
      </section>

      ${runs.length ? `
        <section class="panel">
          <h3>${assessment('history')}</h3>
          <div class="diagnostic-list">
            ${runs.map((r) => `
              <div class="diagnostic-row" style="align-items:flex-start">
                <div>
                  <h4>${assessment(r.assessmentType === 'DIAGNOSTIC' ? 'diagnosticRun' : 'startTitle', { level: r.targetLevel })} · ${r.scorePercent}% (${r.correctCount}/${r.totalQuestions})</h4>
                  ${r.aiDiagnosis && r !== latestAnalysis ? `<p>${escapeText(runAnalysis(r))}</p>` : ''}
                </div>
                <span class="recommend-tag">${levelLabel(r.levelBefore)} → ${levelLabel(r.levelAfter)}</span>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <section class="panel">
        <h3 id="assessment-telemetry-title">${assessment('telemetry')}</h3>
        ${telemetry.length ? `
          <div class="assessment-telemetry" role="region" aria-labelledby="assessment-telemetry-title" tabindex="0">
            <table class="telemetry-table">
              <thead>
                <tr>
                  ${['topic', 'levelColumn', 'result', 'time', 'switches', 'confidence', 'profile', 'thetaChange']
                    .map((column) => `<th scope="col">${assessment(column)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${telemetry.map((t) => `
                  <tr>
                    <td><strong>${conceptLabel(t.conceptId)}</strong></td>
                    <td>${levelLabel(t.difficultyLevel)}</td>
                    <td><span class="rea-badge ${t.correct ? 'is-valid' : 'is-invalid'}">${assessment(t.correct ? 'correct' : 'incorrect')}</span></td>
                    <td>${(t.responseTimeMs / 1000).toFixed(1)}s</td>
                    <td>${t.optionSwitches}</td>
                    <td>${assessment('confidenceLevels')[t.confidenceLevel] ?? ''}</td>
                    <td>${behavior(t.behaviorFlag)}</td>
                    <td><code>${t.thetaBefore} → ${t.thetaAfter}</code></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<p>${assessment('noTelemetry')}</p>`}
      </section>
    </div>
  `;
}
