import { icon } from './icons.js';
import { apiFetch } from './auth.js';

const LEVEL_NAMES = [
  { level: 1, name: 'Iniciante', desc: 'Fundamentos e leitura' },
  { level: 2, name: 'Explorador', desc: 'Aplicação direta' },
  { level: 3, name: 'Praticante', desc: 'Cascatas e causa-efeito' },
  { level: 4, name: 'Especialista', desc: 'Diagnóstico multi-nó' },
  { level: 5, name: 'Mestre', desc: 'Cenários dinâmicos PoW' },
];

const CONCEPT_LABELS = {
  hash: 'Hash SHA-256',
  block: 'Bloco & Mineração',
  chain: 'Blockchain (Cadeia)',
  distributed: 'Rede Distribuída',
  tokens: 'Tokens',
  coinbase: 'Coinbase & Saldos',
};

const BEHAVIOR_LABELS = {
  MAESTRIA_FLUIDA: 'Maestria fluida',
  ACERTO_ANALITICO: 'Raciocínio analítico',
  ACERTO_INCERTO: 'Acerto com hesitação',
  CHUTE_IMPULSIVO: 'Resposta impulsiva',
  CONCEPCAO_EQUIVOCADA: 'Concepção equivocada confiante',
  SOBRECARGA_COGNITIVA: 'Sobrecarga / indecisão',
  LACUNA_CONCEITUAL: 'Em consolidação',
  EM_DIAGNOSTICO: 'Em diagnóstico',
};

function renderLevelStepper(currentLevel) {
  return `
    <div class="level-stepper" aria-label="Níveis de progressão">
      ${LEVEL_NAMES.map((item) => `
        <div class="level-pill ${item.level === currentLevel ? 'is-current' : item.level < currentLevel ? 'is-unlocked' : ''}">
          <strong>Nv. ${item.level} · ${item.name}</strong>
          <span style="color:var(--muted);font-size:.76rem">${item.desc}</span>
        </div>
      `).join('')}
    </div>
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
            <h2>${run.assessmentType === 'DIAGNOSTIC' ? 'Diagnóstico Comportamental Concluído' : `Avaliação de ${run.targetLevelTitle} Concluída`}</h2>
            <p>${run.scorePercent}% de aproveitamento · Perfil: <strong>${BEHAVIOR_LABELS[run.behaviorProfile] ?? run.behaviorProfile ?? 'Analisado'}</strong></p>
          </div>
        </div>
        <span class="rea-badge ${promoted ? 'is-valid' : ''}" style="font-size:.86rem;padding:.4rem .85rem">
          ${promoted ? `Subiu: Nível ${run.levelBefore} → Nível ${run.levelAfter}!` : `Nível atual: ${run.levelAfter}`}
        </span>
      </div>

      <div class="recommendation" style="margin-top:1.1rem">
        <span class="note-icon">${icon('brain')}</span>
        <div>
          <h3>Parecer da IA &amp; Motor Estatístico (IRT + BKT)</h3>
          <p>${run.aiDiagnosis ?? ''}</p>
          ${run.nextStepRecommendation ? `<p style="font-weight:650;margin-top:.45rem">${run.nextStepRecommendation}</p>` : ''}
        </div>
      </div>

      <div class="form-actions" style="margin-top:1.2rem">
        ${isDiagnosticView
          ? `<a class="button button-primary" href="#avaliacoes">${icon('play')} Ir para Avaliações de Progressão (Nível ${run.levelAfter})</a>`
          : `<button class="button button-primary" type="button" id="btn-generate-next-eval">${icon('bolt')} Gerar Nova Avaliação Adaptativa (Nível ${run.levelAfter})</button>`}
        <a class="button button-secondary" href="#estatisticas">${icon('chart')} Ver Estatísticas &amp; Telemetria</a>
      </div>
    </section>
  `;
}

function renderActiveAssessmentQuiz(container, run, { sessionId, onRunUpdated, isDiagnosticView }) {
  let currentIdx = run.questions.findIndex((q) => !q.answered);
  if (currentIdx < 0) currentIdx = run.questions.length - 1;

  let lastFeedback = null;
  let timerInterval = null;

  function mountQuestion() {
    clearInterval(timerInterval);
    const q = run.questions[currentIdx];
    const isAnswered = Boolean(q.answered);
    const startPerf = performance.now();
    let optionSwitches = 0;
    let firstChoiceMade = false;

    container.innerHTML = `
      <section class="panel reading-width" style="max-width:860px">
        <div class="question-meta">
          <span>Questão ${currentIdx + 1} de ${run.totalQuestions} · Nível ${q.difficultyLevel}</span>
          <span>Módulo: <strong>${CONCEPT_LABELS[q.conceptId] ?? q.conceptId}</strong> · <span id="live-q-timer">0s</span></span>
        </div>
        <progress class="quiz-progress" max="${run.totalQuestions}" value="${run.answeredCount}"></progress>

        <form id="adaptive-quiz-form">
          <fieldset class="question">
            <legend class="question-legend" tabindex="-1">${q.prompt}</legend>
            ${q.options.map((opt, idx) => `
              <label class="option${isAnswered && q.correctIndex === idx ? ' option-correct' : ''}${isAnswered && q.selectedOption === idx && q.correctIndex !== idx ? ' option-incorrect' : ''}">
                <input type="radio" name="answer" value="${idx}" ${q.selectedOption === idx ? 'checked' : ''} ${isAnswered ? 'disabled' : 'required'}>
                <span>${opt}</span>
                ${isAnswered && q.correctIndex === idx ? icon('check') : ''}
              </label>
            `).join('')}
          </fieldset>

          ${!isAnswered ? `
            <div class="confidence-bar" role="group" aria-label="Grau de confiança na resposta">
              <span style="font-size:.83rem;font-weight:650;color:var(--muted)">Grau de segurança na resposta:</span>
              <label class="confidence-chip"><input type="radio" name="confidence" value="LOW">Com dúvida</label>
              <label class="confidence-chip"><input type="radio" name="confidence" value="MEDIUM" checked>Razoável</label>
              <label class="confidence-chip"><input type="radio" name="confidence" value="HIGH">Com certeza</label>
            </div>
            <div class="form-actions">
              <button class="button button-primary" type="submit">Confirmar resposta</button>
            </div>
          ` : ''}
        </form>

        ${isAnswered ? `
          <div class="feedback ${q.correct ? 'feedback-good' : 'feedback-retry'}">
            <span>${icon(q.correct ? 'check' : 'info')}</span>
            <div>
              <h3>${q.correct ? 'Resposta correta!' : 'Oportunidade de calibração conceitual'}</h3>
              <p>${q.explanation ?? ''}</p>
              ${!q.correct && q.remediationTip ? `<p style="margin-top:.35rem"><strong>Dica de bancada:</strong> ${q.remediationTip}</p>` : ''}
              ${lastFeedback ? `
                <p style="margin-top:.55rem;font-size:.82rem;opacity:.92">
                  <strong>Telemetria IA registrada:</strong> ${BEHAVIOR_LABELS[lastFeedback.behaviorFlag] ?? lastFeedback.behaviorFlag}
                  · Proficiência IRT θ: <code>${lastFeedback.thetaBefore} → ${lastFeedback.thetaAfter}</code>
                  · Domínio BKT no módulo: <strong>${lastFeedback.masteryPercentAfter}%</strong>
                </p>
              ` : ''}
              <div style="margin-top:.55rem">
                <a class="quiet-link" href="#lab-${q.conceptId}">Abrir Laboratório de ${CONCEPT_LABELS[q.conceptId] ?? q.conceptId} →</a>
              </div>
            </div>
          </div>

          <div class="form-actions">
            ${run.status === 'COMPLETED'
              ? `<button class="button button-primary" type="button" id="btn-finish-summary">${icon('brain')} Ver Diagnóstico da IA &amp; Progressão de Nível</button>`
              : `<button class="button button-primary" type="button" id="btn-next-q">Próxima questão →</button>`}
          </div>
        ` : ''}
      </section>
    `;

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
        clearInterval(timerInterval);
        const formData = new FormData(e.currentTarget);
        const selectedOption = Number(formData.get('answer'));
        const confidenceLevel = String(formData.get('confidence') || 'MEDIUM');
        const responseTimeMs = Math.round(performance.now() - startPerf);

        const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Processando modelo IRT/BKT…';

        const res = await apiFetch(`/api/assessments/sessions/${sessionId}/runs/${run.runId}/answer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questionId: q.id,
            selectedOption,
            responseTimeMs,
            optionSwitches,
            confidenceLevel,
          }),
        });

        if (res.ok) {
          const payload = await res.json();
          lastFeedback = payload;
          run = payload.run;
          await onRunUpdated();
          mountQuestion();
        }
      });
    } else {
      container.querySelector('#btn-next-q')?.addEventListener('click', () => {
        lastFeedback = null;
        const nextUnanswered = run.questions.findIndex((item) => !item.answered);
        currentIdx = nextUnanswered >= 0 ? nextUnanswered : Math.min(run.questions.length - 1, currentIdx + 1);
        mountQuestion();
      });

      container.querySelector('#btn-finish-summary')?.addEventListener('click', () => {
        container.innerHTML = renderCompletedRunCard(run, { isDiagnosticView });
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
            mountQuestion();
          }
        });
      });
    }
  }

  mountQuestion();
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
        <button class="lab-button" type="button" id="btn-retake-diag">${icon('reset')} Refazer Diagnóstico Inicial</button>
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
        });
      }
    });
    return;
  }

  container.innerHTML = `
    <section class="panel reading-width" style="max-width:820px">
      <h2>Mapeamento Inicial dos 6 Conceitos REA</h2>
      <p>Responda a 6 questões rápidas (uma para cada módulo: Hash, Bloco, Blockchain, Rede Distribuída, Tokens e Coinbase). O sistema registrará tempo de resposta, hesitação e segurança para calibrar seu nível inicial (Níveis 1 a 5).</p>
      <div class="form-actions">
        <button class="button button-primary" type="button" id="btn-start-diag">${icon('play')} Iniciar Diagnóstico Comportamental</button>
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
        isDiagnosticView: false,
      });
    }
  });
}

export function renderAdaptiveProgressionView(container, { sessionId, dashboard, onRefreshDashboard }) {
  const currentLevel = dashboard?.globalLevel ?? 1;

  container.innerHTML = `
    ${renderLevelStepper(currentLevel)}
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
          <h2>Gerador Adaptativo de Avaliação · ${dashboard?.globalLevelTitle ?? 'Nível 1 · Iniciante'}</h2>
          <p>Cada avaliação combina itens psicométricos (IRT 2PL) e cenários dinâmicos gerados em tempo real no backend Java conforme suas estatísticas de tempo, trocas de opção e padrões de erro. Ao atingir consistência (≥ 67% sem impulsividade), seu nível sobe gradativamente.</p>
        </div>
        <div class="rea-badge" style="font-size:.86rem;padding:.45rem .85rem">
          Domínio global BKT: ${dashboard?.overallMasteryPercent ?? 25}%
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:end;gap:.8rem;margin-top:1.15rem">
        <div>
          <label class="lab-label" for="eval-focus-select">Foco da bateria adaptativa</label>
          <select class="lab-field" id="eval-focus-select" style="min-width:250px">
            <option value="">Automático pela IA (Prioriza lacunas)</option>
            ${concepts.map((c) => `<option value="${c.conceptId}">${c.title} (Domínio: ${c.masteryPercent}% · Nv. ${c.unlockedLevel})</option>`).join('')}
          </select>
        </div>
        <button class="button button-primary" type="button" id="btn-start-adaptive">
          ${icon('brain')} Iniciar Avaliação Adaptativa (Nível ${currentLevel})
        </button>
      </div>
    </section>

    ${lastLevelRun ? `
      <div style="margin-top:1rem">
        ${renderCompletedRunCard(lastLevelRun, { isDiagnosticView: false })}
      </div>
    ` : ''}
  `;

  async function launchProgression(focusConcept = null) {
    const res = await apiFetch(`/api/assessments/sessions/${sessionId}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assessmentType: 'LEVEL_PROGRESSION',
        requestedLevel: currentLevel,
        focusConcept: focusConcept || null,
      }),
    });
    if (res.ok) {
      const run = await res.json();
      await onRefreshDashboard();
      renderActiveAssessmentQuiz(stage, run, {
        sessionId,
        onRunUpdated: onRefreshDashboard,
        isDiagnosticView: false,
      });
    }
  }

  stage.querySelector('#btn-start-adaptive')?.addEventListener('click', (e) => {
    e.currentTarget.disabled = true;
    const focus = stage.querySelector('#eval-focus-select')?.value || null;
    launchProgression(focus);
  });

  stage.querySelector('#btn-generate-next-eval')?.addEventListener('click', (e) => {
    e.currentTarget.disabled = true;
    launchProgression(null);
  });
}

export function renderAiStatisticsView(container, { dashboard }) {
  if (!dashboard) {
    container.innerHTML = '<p class="lab-notice">Carregando telemetria estatística do PostgreSQL…</p>';
    return;
  }

  const avgSec = ((dashboard.avgResponseTimeMs ?? 0) / 1000).toFixed(1);
  const concepts = dashboard.conceptMastery ?? [];
  const telemetry = dashboard.recentTelemetry ?? [];
  const runs = dashboard.recentRuns ?? [];

  container.innerHTML = `
    <div class="lab-layout">
      <div class="recommendation" style="margin-top:0">
        <span class="note-icon">${icon('brain')}</span>
        <div>
          <h3>Síntese Comportamental &amp; Estatística da IA</h3>
          <p>${dashboard.aiNarrativeSummary}</p>
        </div>
      </div>

      <div class="stats-kpi-grid">
        <div class="stats-kpi">
          <span>Nível Global Atual</span>
          <strong>Nv. ${dashboard.globalLevel} / 5</strong>
        </div>
        <div class="stats-kpi">
          <span>Domínio BKT / IRT θ</span>
          <strong>${dashboard.overallMasteryPercent}% <small style="font-size:.88rem;color:var(--muted)">(θ ${dashboard.overallTheta})</small></strong>
        </div>
        <div class="stats-kpi">
          <span>Tempo Médio / Hesitação</span>
          <strong>${avgSec}s <small style="font-size:.88rem;color:var(--muted)">(${dashboard.hesitationRate}%)</small></strong>
        </div>
        <div class="stats-kpi">
          <span>Calibração Metacognitiva</span>
          <strong>${dashboard.calibrationScore}%</strong>
        </div>
      </div>

      <section class="panel">
        <h2>Proficiência por Módulo REA (IRT 2PL + BKT + Bancada)</h2>
        <p>Evolução individual em cada tema, nível máximo desbloqueado e eventuais padrões de erro detectados nos distratores.</p>
        <div class="mastery-grid" style="margin-top:1rem">
          ${concepts.map((c) => `
            <article class="mastery-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem">
                <strong style="font-size:.96rem">${c.title}</strong>
                <span class="rea-badge ${c.masteryPercent >= 70 ? 'is-valid' : ''}">Nv. ${c.unlockedLevel} · ${c.masteryPercent}%</span>
              </div>
              <div class="mastery-bar-track">
                <div class="mastery-bar-fill" style="width:${c.masteryPercent}%"></div>
              </div>
              <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:.35rem;font-size:.78rem;color:var(--muted)">
                <span>IRT θ: <code>${c.theta}</code> · Acertos: ${c.correctCount}/${c.attemptsCount}</span>
                <span>Bancada: ${c.completedMissions}/${c.totalMissions} · Perfil: ${BEHAVIOR_LABELS[c.behaviorProfile] ?? c.behaviorProfile}</span>
              </div>
              ${c.dominantErrorDescription ? `
                <div style="margin-top:.5rem;padding:.35rem .55rem;border-radius:.4rem;background:#fff4e6;color:#7a4b0c;font-size:.77rem;font-weight:600">
                  Atenção adaptativa: ${c.dominantErrorDescription}
                </div>
              ` : ''}
            </article>
          `).join('')}
        </div>
      </section>

      ${runs.length ? `
        <section class="panel">
          <h2>Histórico de Avaliações &amp; Progressão de Nível</h2>
          <div class="diagnostic-list">
            ${runs.map((r) => `
              <div class="diagnostic-row" style="align-items:flex-start">
                <div>
                  <h3>${r.assessmentType === 'DIAGNOSTIC' ? 'Diagnóstico Inicial' : `Avaliação Adaptativa (Alvo Nível ${r.targetLevel})`} · ${r.scorePercent}% (${r.correctCount}/${r.totalQuestions})</h3>
                  <p>${r.aiDiagnosis ?? ''}</p>
                </div>
                <span class="recommend-tag">Nv. ${r.levelBefore} → Nv. ${r.levelAfter}</span>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <section class="panel">
        <h2>Telemetria Fina por Questão (PostgreSQL)</h2>
        ${telemetry.length ? `
          <div style="overflow-x:auto;margin-top:.8rem">
            <table class="telemetry-table">
              <thead>
                <tr>
                  <th>Módulo</th>
                  <th>Nível</th>
                  <th>Resultado</th>
                  <th>Tempo</th>
                  <th>Trocas</th>
                  <th>Confiança</th>
                  <th>Classificação IA</th>
                  <th>Evolução θ</th>
                </tr>
              </thead>
              <tbody>
                ${telemetry.map((t) => `
                  <tr>
                    <td><strong>${CONCEPT_LABELS[t.conceptId] ?? t.conceptId}</strong></td>
                    <td>Nv. ${t.difficultyLevel}</td>
                    <td><span class="rea-badge ${t.correct ? 'is-valid' : 'is-invalid'}">${t.correct ? 'Correta' : 'Incorreta'}</span></td>
                    <td>${(t.responseTimeMs / 1000).toFixed(1)}s</td>
                    <td>${t.optionSwitches}</td>
                    <td>${t.confidenceLevel}</td>
                    <td>${BEHAVIOR_LABELS[t.behaviorFlag] ?? t.behaviorFlag}</td>
                    <td><code>${t.thetaBefore} → ${t.thetaAfter}</code></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p>Responda ao Diagnóstico ou a uma Avaliação de Nível para visualizar os registros individuais de telemetria.</p>'}
      </section>
    </div>
  `;
}
