// src/js/ui/study_app.js
// Plain, non-gamified trigonometry study application for the control group.
// Uses the exact same MathgicEngine syllabus, question generation, answer validation,
// and Telemetry active-learning-time/event pipeline as index.html.

(function (root) {
  const CONFIG = {
    reviewStorageKey: 'mathgic_study_review_v1',
    maxReviewItems: 50,
    checkpointEveryAnswers: 5,
    unitCircleSize: 196,
  };

  const state = {
    moduleIdx: 0,
    tab: 'material',
    tierIdx: 0,
    topicFilter: 'all',
    conceptIdx: 0,
    conceptQIdx: 0,
    conceptTheta: 30,
    conceptOptions: null,
    conceptAttempts: 0,
    conceptFeedback: '',
    conceptCorrect: false,
    conceptPresentedId: null,
    currentProblem: null,
    currentAttempt: 0,
    currentAnswered: false,
    currentCorrect: false,
    currentFeedback: '',
    hintVisible: false,
    explanationVisible: false,
    sessionAnsweredCount: 0,
    answersSinceCheckpoint: 0,
    mistakes: loadMistakes(),
  };

  function $(sel) {
    return document.querySelector(sel);
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadMistakes() {
    try {
      const raw = localStorage.getItem(CONFIG.reviewStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function saveMistakes() {
    try {
      localStorage.setItem(CONFIG.reviewStorageKey, JSON.stringify(state.mistakes));
    } catch (_e) {}
  }

  function initPidAndSeed() {
    const search = (typeof location !== 'undefined' && location.search) || '';
    const pidMatch = /[?&]pid=([\w-]{3,16})/.exec(search);
    if (pidMatch && typeof Telemetry !== 'undefined' && Telemetry.setParticipantId) {
      Telemetry.setParticipantId(pidMatch[1]);
    }
    const seedMatch = /[?&]seed=([^&]+)/.exec(search);
    if (seedMatch && typeof MathgicPRNG !== 'undefined' && MathgicPRNG.hash && MathgicPRNG.game) {
      MathgicPRNG.game().setState(MathgicPRNG.hash(decodeURIComponent(seedMatch[1])));
    }
    const tabMatch = /[?&]tab=(material|concept|practice|mistakes)\b/.exec(search);
    if (tabMatch) state.tab = tabMatch[1];
  }

  function initTelemetry() {
    if (typeof Telemetry === 'undefined') return;
    Telemetry.configure({
      researchGroup: 'control',
      platform: 'plain_study_web',
    });
    initPidAndSeed();
    Telemetry.markSessionStarted({ build: Telemetry.CONFIG.gameVersion, mode: 'control_study' });
    Telemetry.setActivity('reading_material');
  }

  function updateStatusBar(syncMsg) {
    const pid = typeof Telemetry !== 'undefined' ? Telemetry.getPlayerId() : '-';
    const pidEl = $('#status-pid');
    const cntEl = $('#status-count');
    const syncEl = $('#status-sync');
    const pidInput = $('#pid-input');
    const mCountEl = $('#mistake-count');

    if (pidEl) pidEl.textContent = 'Peserta: ' + pid;
    if (pidInput && !pidInput.value && pid && !pid.startsWith('anon_')) pidInput.value = pid;
    if (cntEl) cntEl.textContent = 'Soal dikerjakan sesi ini: ' + state.sessionAnsweredCount;
    if (mCountEl) mCountEl.textContent = String(state.mistakes.length);
    if (syncEl && syncMsg) syncEl.textContent = 'Status log: ' + syncMsg;
  }

  function syncCheckpoint(triggerName) {
    if (typeof Telemetry === 'undefined' || !Telemetry.send) return Promise.resolve();
    updateStatusBar('Mengirim...');
    return Telemetry.send(triggerName || 'study_checkpoint', null, {
      studyModule: MathgicEngine.MODULES[state.moduleIdx].id,
      studyTab: state.tab,
      studyTier: state.tierIdx + 1,
      exercisesAttemptedSession: state.sessionAnsweredCount,
    }).then((res) => {
      if (res && res.queued) {
        updateStatusBar('Disimpan offline (antrean: ' + Telemetry.getQueue().length + ')');
      } else {
        updateStatusBar('Terkirim (' + new Date().toLocaleTimeString('id-ID') + ')');
      }
      return res;
    });
  }

  /* ---------- Sidebar & Header ---------- */
  function renderSidebar() {
    const list = $('#module-list');
    if (!list) return;
    list.innerHTML = MathgicEngine.MODULES.map(
      (mod) => `
      <button type="button" class="module-btn ${mod.index === state.moduleIdx ? 'active' : ''}" data-mod="${mod.index}">
        ${escHtml(mod.shortTitle)}
        <small>Tingkat ${mod.gradeLevel}</small>
      </button>`,
    ).join('');
    list.querySelectorAll('.module-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIdx = Number(btn.dataset.mod);
        if (nextIdx === state.moduleIdx) return;
        abandonActiveProblemIfUnanswered('module_changed');
        state.moduleIdx = nextIdx;
        state.topicFilter = 'all';
        state.conceptIdx = 0;
        state.conceptQIdx = 0;
        state.conceptOptions = null;
        state.conceptPresentedId = null;
        state.currentProblem = null;
        renderAll();
      });
    });
  }

  function renderModuleHeader() {
    const mod = MathgicEngine.MODULES[state.moduleIdx];
    const el = $('#module-header');
    if (!el || !mod) return;
    el.innerHTML = `<h2>${escHtml(mod.title)}</h2><p>${escHtml(mod.summary)}</p>`;
  }

  /* ---------- Tab 1: Materi & Rumus ---------- */
  function renderUnitCircleCard() {
    const sz = CONFIG.unitCircleSize;
    return `<div class="card">
      <h3>Referensi Lingkaran Satuan &amp; Tanda Kuadran</h3>
      <p style="margin-top:0;color:var(--ink-muted);font-size:0.9rem">
        Koordinat titik pada lingkaran satuan: <b>x = cos θ</b>, <b>y = sin θ</b>, <b>tan θ = y/x</b>.
        Tanda positif: <b>Kuadran I (Semua +)</b>, <b>Kuadran II (Sin +)</b>, <b>Kuadran III (Tan +)</b>, <b>Kuadran IV (Cos +)</b>.
      </p>
      <svg width="${sz}" height="${sz}" viewBox="-115 -115 230 230" style="display:block;margin:8px auto;background:#f8fafc;border-radius:50%;border:1.5px solid #94a3b8">
        <line x1="-100" y1="0" x2="100" y2="0" stroke="#94a3b8" stroke-width="1.2" />
        <line x1="0" y1="-100" x2="0" y2="100" stroke="#94a3b8" stroke-width="1.2" />
        <circle cx="0" cy="0" r="80" fill="none" stroke="#0f172a" stroke-width="1.8" />
        <line x1="0" y1="0" x2="69.28" y2="-40" stroke="#1d4ed8" stroke-width="1.4" stroke-dasharray="2 2" />
        <circle cx="69.28" cy="-40" r="3" fill="#1d4ed8" />
        <text x="74" y="-42" fill="#1d4ed8" font-size="9">30°</text>
        <line x1="0" y1="0" x2="56.57" y2="-56.57" stroke="#1d4ed8" stroke-width="1.4" stroke-dasharray="2 2" />
        <circle cx="56.57" cy="-56.57" r="3" fill="#1d4ed8" />
        <text x="60" y="-60" fill="#1d4ed8" font-size="9">45°</text>
        <line x1="0" y1="0" x2="40" y2="-69.28" stroke="#1d4ed8" stroke-width="1.4" stroke-dasharray="2 2" />
        <circle cx="40" cy="-69.28" r="3" fill="#1d4ed8" />
        <text x="42" y="-74" fill="#1d4ed8" font-size="9">60°</text>
        <text x="26" y="-18" fill="#15803d" font-size="10" font-weight="bold">KI (Semua+)</text>
        <text x="-84" y="-18" fill="#1d4ed8" font-size="10" font-weight="bold">KII (Sin+)</text>
        <text x="-84" y="34" fill="#b45309" font-size="10" font-weight="bold">KIII (Tan+)</text>
        <text x="22" y="34" fill="#b91c1c" font-size="10" font-weight="bold">KIV (Cos+)</text>
      </svg>
    </div>`;
  }

  function renderMaterialPanel() {
    const panel = $('#panel-material');
    if (!panel) return;
    const csCards = MathgicEngine.CS[state.moduleIdx] || [];
    const notes = MathgicEngine.SYLLABUS_NOTES[state.moduleIdx] || [];

    const formulasHtml = csCards
      .map(
        (c) => `<div class="formula-box">
          <strong>${escHtml(c.t)}</strong>
          <div>${escHtml(c.b)}</div>
        </div>`,
      )
      .join('');

    const notesHtml = notes
      .map(
        (n) => `<div class="card">
          <h3>${escHtml(n.heading)}</h3>
          ${n.formula ? `<div class="formula-inline">${escHtml(n.formula)}</div>` : ''}
          <ul class="note-list">
            ${n.points.map((pt) => `<li>${escHtml(pt)}</li>`).join('')}
          </ul>
        </div>`,
      )
      .join('');

    panel.innerHTML = `
      <div class="card">
        <h3>Ringkasan Rumus Inti</h3>
        <div class="formula-grid">${formulasHtml}</div>
      </div>
      ${notesHtml}
      ${state.moduleIdx <= 1 ? renderUnitCircleCard() : ''}
    `;
  }

  /* ---------- Tab 2: Uji Konsep Dasar (Exact PZ parity, zero game lore) ---------- */
  function renderConceptPanel() {
    const panel = $('#panel-concept');
    if (!panel) return;
    const units = MathgicEngine.PZ[state.moduleIdx];
    if (!units || !units.length) {
      panel.innerHTML = `<div class="card">
        <h3>Evaluasi Campuran</h3>
        <p>Modul Evaluasi Campuran tidak memiliki teori baru. Gunakan tab <b>3. Latihan Soal</b> untuk mengerjakan soal campuran lintas Kelas X sampai XII.</p>
        <button type="button" class="btn btn-primary" id="jump-practice-btn">Buka Latihan Soal</button>
      </div>`;
      const btn = $('#jump-practice-btn');
      if (btn) btn.addEventListener('click', () => switchTab('practice'));
      return;
    }

    const unit = units[state.conceptIdx] || units[0];
    const qItem = unit.q[state.conceptQIdx] || unit.q[0];
    const isTri = unit.k === 'tri';
    const minTh = isTri ? 5 : 0;
    const maxTh = isTri ? 90 : 360;
    state.conceptTheta = Math.max(minTh, Math.min(maxTh, state.conceptTheta));

    if (!state.conceptOptions) {
      state.conceptOptions =
        typeof MathgicPRNG !== 'undefined' && MathgicPRNG.game
          ? MathgicPRNG.game().shuffle([qItem[1], ...qItem[2]])
          : [qItem[1], ...qItem[2]];
      state.conceptAttempts = 0;
      state.conceptFeedback = '';
      state.conceptCorrect = false;
    }

    const qid = `study_pz_c${state.moduleIdx}_i${state.conceptIdx}_q${state.conceptQIdx}`;
    if (state.tab === 'concept' && state.conceptPresentedId !== qid && typeof Telemetry !== 'undefined') {
      state.conceptPresentedId = qid;
      Telemetry.recordQuestionPresented(
        {
          questionId: qid,
          questionTopic: unit.plainTitle || unit.n,
          questionSubtopic: 'concept_check',
          questionGradeLevel: MathgicEngine.MODULES[state.moduleIdx].gradeLevel,
          questionDifficulty: 1,
          generatorName: 'puzzle',
          q: qItem[0],
          expectedAnswer: qItem[1],
          targetMisconception: 'concept_check_error',
        },
        { continent: state.moduleIdx + 1, tier: 0 },
      );
    }

    const unitSelector = units
      .map(
        (u, idx) =>
          `<button type="button" class="btn concept-unit-btn ${idx === state.conceptIdx ? 'btn-primary' : 'btn-secondary'}" data-cunit="${idx}">${escHtml(u.plainTitle || u.n)}</button>`,
      )
      .join('');

    const choicesHtml = state.conceptOptions
      .map((opt, idx) => {
        let cls = 'choice-btn';
        if (state.conceptCorrect && opt === qItem[1]) cls += ' is-correct';
        return `<button type="button" class="${cls}" data-copt="${idx}" ${state.conceptCorrect ? 'disabled' : ''}>${escHtml(opt)}</button>`;
      })
      .join('');

    panel.innerHTML = `
      <div class="card">
        <div class="concept-unit-row">${unitSelector}</div>
        <div class="explorer-wrap">
          <div>
            <div id="concept-svg">${MathgicEngine.renderInteractiveSvg(unit.k, state.conceptTheta)}</div>
            <div class="explorer-controls">
              <button type="button" class="btn btn-secondary" id="th-minus">-1°</button>
              <input type="range" id="th-range" min="${minTh}" max="${maxTh}" value="${state.conceptTheta}" aria-label="Sudut theta" />
              <button type="button" class="btn btn-secondary" id="th-plus">+1°</button>
              <input type="number" id="th-num" min="${minTh}" max="${maxTh}" value="${state.conceptTheta}" aria-label="Nilai sudut derajat" />
              <span>°</span>
            </div>
            <p class="format-guide">${escHtml(unit.t)}</p>
          </div>
          <div>
            <div class="question-meta">
              <span class="meta-tag">${escHtml(unit.plainTitle || unit.n)}</span>
              <span class="meta-tag">Pertanyaan ${state.conceptQIdx + 1} dari ${unit.q.length}</span>
            </div>
            <div class="question-prompt">${escHtml(qItem[0])}</div>
            <div class="choice-grid">${choicesHtml}</div>
            ${
              state.conceptFeedback
                ? `<div class="feedback-box ${state.conceptCorrect ? 'ok' : 'err'}">${escHtml(state.conceptFeedback)}</div>`
                : ''
            }
            <div class="action-row">
              ${
                state.conceptCorrect
                  ? `<button type="button" class="btn btn-primary" id="concept-next-btn">${
                      state.conceptQIdx + 1 < unit.q.length ? 'Pertanyaan Berikutnya' : 'Lanjut ke Topik Konsep Berikutnya'
                    }</button>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>
    `;

    panel.querySelectorAll('[data-cunit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.conceptIdx = Number(btn.dataset.cunit);
        state.conceptQIdx = 0;
        state.conceptOptions = null;
        state.conceptPresentedId = null;
        renderConceptPanel();
      });
    });

    const updateAngle = (val) => {
      const clamped = Math.max(minTh, Math.min(maxTh, Math.round(Number(val) || 0)));
      state.conceptTheta = clamped;
      const svgBox = $('#concept-svg');
      const rngEl = $('#th-range');
      const numEl = $('#th-num');
      if (svgBox) svgBox.innerHTML = MathgicEngine.renderInteractiveSvg(unit.k, clamped);
      if (rngEl && Number(rngEl.value) !== clamped) rngEl.value = String(clamped);
      if (numEl && Number(numEl.value) !== clamped) numEl.value = String(clamped);
    };

    const thMinus = $('#th-minus');
    const thPlus = $('#th-plus');
    const thRange = $('#th-range');
    const thNum = $('#th-num');
    if (thMinus) thMinus.addEventListener('click', () => updateAngle(state.conceptTheta - 1));
    if (thPlus) thPlus.addEventListener('click', () => updateAngle(state.conceptTheta + 1));
    if (thRange) thRange.addEventListener('input', (e) => updateAngle(e.target.value));
    if (thNum) thNum.addEventListener('input', (e) => updateAngle(e.target.value));

    panel.querySelectorAll('[data-copt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = state.conceptOptions[Number(btn.dataset.copt)];
        const ok = chosen === qItem[1];
        state.conceptAttempts++;
        state.sessionAnsweredCount++;
        state.answersSinceCheckpoint++;

        if (typeof Telemetry !== 'undefined' && Telemetry.recordQuestionAnswered) {
          Telemetry.recordQuestionAnswered(
            {
              questionId: qid,
              questionTopic: unit.plainTitle || unit.n,
              questionSubtopic: 'concept_check',
              questionGradeLevel: MathgicEngine.MODULES[state.moduleIdx].gradeLevel,
              questionDifficulty: 1,
              generatorName: 'puzzle',
              expectedAnswer: qItem[1],
              targetMisconception: 'concept_check_error',
            },
            {
              submittedAnswer: chosen,
              correct: ok,
              attemptNumber: state.conceptAttempts,
              questionCompleted: ok,
              continent: state.moduleIdx + 1,
              tier: 0,
            },
          );
        }

        if (ok) {
          state.conceptCorrect = true;
          state.conceptFeedback = 'Benar.';
        } else {
          state.conceptCorrect = false;
          state.conceptFeedback =
            'Belum tepat. Gunakan penggeser sudut di sebelah kiri untuk mengamati nilainya, lalu coba lagi.';
        }
        updateStatusBar();
        if (state.answersSinceCheckpoint >= CONFIG.checkpointEveryAnswers) {
          state.answersSinceCheckpoint = 0;
          syncCheckpoint('study_checkpoint');
        }
        renderConceptPanel();
      });
    });

    const nextBtn = $('#concept-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (state.conceptQIdx + 1 < unit.q.length) {
          state.conceptQIdx++;
        } else {
          state.conceptIdx = (state.conceptIdx + 1) % units.length;
          state.conceptQIdx = 0;
        }
        state.conceptOptions = null;
        state.conceptPresentedId = null;
        renderConceptPanel();
      });
    }
  }

  /* ---------- Tab 3: Latihan Soal Prosedural (Exact mk() parity) ---------- */
  function abandonActiveProblemIfUnanswered(reason) {
    if (
      state.currentProblem &&
      !state.currentAnswered &&
      typeof Telemetry !== 'undefined' &&
      Telemetry.recordQuestionAbandoned
    ) {
      Telemetry.recordQuestionAbandoned(state.currentProblem, reason || 'skipped', {
        continent: state.moduleIdx + 1,
        tier: state.tierIdx + 1,
      });
    }
  }

  function generateNextProblem(opts) {
    const genOpts = opts && typeof opts === 'object' ? Object.assign({}, opts) : {};
    if (state.topicFilter !== 'all') genOpts.generator = state.topicFilter;
    try {
      const prob = MathgicEngine.mk(state.moduleIdx, state.tierIdx, genOpts);
      state.currentProblem = prob;
      state.currentAttempt = 0;
      state.currentAnswered = false;
      state.currentCorrect = false;
      state.currentFeedback = '';
      state.hintVisible = false;
      state.explanationVisible = false;

      if (typeof Telemetry !== 'undefined' && Telemetry.recordQuestionPresented) {
        Telemetry.recordQuestionPresented(prob, {
          continent: state.moduleIdx + 1,
          tier: state.tierIdx + 1,
        });
      }
      return prob;
    } catch (err) {
      if (typeof Telemetry !== 'undefined' && Telemetry.recordError) {
        Telemetry.recordError('failedQuestionGeneration', { message: err && err.message });
      }
      throw err;
    }
  }

  function submitPracticeAnswer(rawVal) {
    const p = state.currentProblem;
    if (!p) return;
    const val = String(rawVal == null ? '' : rawVal).trim();
    if (!val) return;

    let ok = false;
    try {
      ok = MathgicEngine.chk(val, p);
    } catch (err) {
      if (typeof Telemetry !== 'undefined' && Telemetry.recordError) {
        Telemetry.recordError('failedAnswerSubmission', { message: err && err.message });
      }
      return;
    }

    state.currentAttempt++;
    state.currentAnswered = true;
    state.currentCorrect = ok;
    state.sessionAnsweredCount++;
    state.answersSinceCheckpoint++;

    const errCategory = ok ? null : MathgicEngine.classifyError(val, p);

    if (typeof Telemetry !== 'undefined' && Telemetry.recordQuestionAnswered) {
      Telemetry.recordQuestionAnswered(p, {
        submittedAnswer: val,
        correct: ok,
        attemptNumber: state.currentAttempt,
        hintUsed: state.hintVisible,
        explanationViewed: state.explanationVisible,
        questionCompleted: ok,
        errorCategory: errCategory,
        continent: state.moduleIdx + 1,
        tier: state.tierIdx + 1,
      });
    }

    if (ok) {
      state.currentFeedback = 'Benar.';
    } else {
      state.currentFeedback =
        'Belum tepat. Anda dapat mencoba lagi, melihat petunjuk, atau membuka pembahasan langkah demi langkah.';
      state.mistakes.unshift({
        questionId: p.questionId,
        moduleTitle: MathgicEngine.MODULES[state.moduleIdx].shortTitle,
        tier: state.tierIdx + 1,
        topic: p.questionTopic,
        q: p.q,
        submitted: val,
        expected: p.expectedAnswer,
        explanation: p.x,
        errorCategory: errCategory,
        ts: new Date().toISOString(),
      });
      if (state.mistakes.length > CONFIG.maxReviewItems) {
        state.mistakes.length = CONFIG.maxReviewItems;
      }
      saveMistakes();
    }

    updateStatusBar();
    if (state.answersSinceCheckpoint >= CONFIG.checkpointEveryAnswers) {
      state.answersSinceCheckpoint = 0;
      syncCheckpoint('study_checkpoint');
    }
    renderPracticePanel();
  }

  function renderPracticePanel() {
    const panel = $('#panel-practice');
    if (!panel) return;
    if (!state.currentProblem) generateNextProblem();
    const p = state.currentProblem;
    const mod = MathgicEngine.MODULES[state.moduleIdx];

    const topicOptions =
      `<option value="all" ${state.topicFilter === 'all' ? 'selected' : ''}>Semua topik pada ${escHtml(mod.shortTitle)} (acak sesuai tingkat)</option>` +
      mod.generators
        .map((gKey) => {
          const label = (MathgicEngine.TOPIC_META[gKey] && MathgicEngine.TOPIC_META[gKey].label) || gKey;
          return `<option value="${gKey}" ${state.topicFilter === gKey ? 'selected' : ''}>${escHtml(label)}</option>`;
        })
        .join('');

    const tierOptions = [0, 1, 2, 3, 4]
      .map(
        (ti) =>
          `<option value="${ti}" ${ti === state.tierIdx ? 'selected' : ''}>Tingkat ${ti + 1}</option>`,
      )
      .join('');

    let answerUi = '';
    if (p.k === 'ch') {
      answerUi = `<div class="choice-grid">
        ${p.o
          .map((opt) => {
            let cls = 'choice-btn';
            if (state.currentCorrect && opt === p.ans) cls += ' is-correct';
            return `<button type="button" class="${cls}" data-popt="${escHtml(opt)}" ${state.currentCorrect ? 'disabled' : ''}>${escHtml(opt)}</button>`;
          })
          .join('')}
      </div>`;
    } else {
      const placeholder =
        p.k === 'set' ? 'Contoh: 30, 150' : p.y === 'rad' ? 'Contoh: π/2 atau 1/2 atau 1.57' : 'Tulis jawaban (mis. 0.75 atau 3/4)';
      answerUi = `
        <form id="practice-form" autocomplete="off">
          <div class="answer-row">
            <input
              type="text"
              id="practice-input"
              class="answer-input"
              placeholder="${placeholder}"
              aria-label="Kolom jawaban"
              ${state.currentCorrect ? 'disabled' : ''}
            />
            <button type="submit" class="btn btn-primary" ${state.currentCorrect ? 'disabled' : ''}>Periksa Jawaban</button>
          </div>
          <div class="symbol-row">
            <span>Sisipkan simbol:</span>
            <button type="button" class="sym-btn" data-sym="√">√</button>
            <button type="button" class="sym-btn" data-sym="π">π</button>
            <button type="button" class="sym-btn" data-sym="/">/</button>
            <button type="button" class="sym-btn" data-sym="-">-</button>
            <button type="button" class="sym-btn" data-sym=",">,</button>
          </div>
        </form>
        <div class="format-guide">
          Format yang diterima: desimal (2 angka di belakang koma), pecahan (mis. <code>3/4</code>), akar (<code>√3/2</code>), atau kelipatan π (<code>π/2</code>). Untuk himpunan sudut, pisahkan dengan koma.
        </div>`;
    }

    panel.innerHTML = `
      <div class="card">
        <div class="practice-controls">
          <div class="field-group">
            <label for="tier-select">Tingkat Kesulitan</label>
            <select id="tier-select">${tierOptions}</select>
          </div>
          <div class="field-group" style="flex:1 1 240px">
            <label for="topic-select">Cakupan Topik</label>
            <select id="topic-select">${topicOptions}</select>
          </div>
          <button type="button" class="btn btn-secondary" id="new-q-btn">Soal Baru</button>
        </div>

        <div class="question-meta">
          <span class="meta-tag">Topik: ${escHtml(p.questionTopic)}</span>
          <span class="meta-tag">Kelas ${escHtml(p.questionGradeLevel)}</span>
          <span class="meta-tag">Tingkat ${p.questionDifficulty}</span>
        </div>

        ${p.svg ? `<div class="question-figure">${p.svg}</div>` : ''}
        <div class="question-prompt">${escHtml(p.q)}</div>

        ${answerUi}

        ${
          state.currentFeedback
            ? `<div class="feedback-box ${state.currentCorrect ? 'ok' : 'err'}">${escHtml(state.currentFeedback)}</div>`
            : ''
        }

        <div class="action-row">
          <button type="button" class="btn btn-secondary" id="hint-btn">
            ${state.hintVisible ? 'Sembunyikan Petunjuk' : 'Tampilkan Petunjuk'}
          </button>
          <button type="button" class="btn btn-secondary" id="exp-btn">
            ${state.explanationVisible ? 'Sembunyikan Pembahasan' : 'Lihat Pembahasan'}
          </button>
          <button type="button" class="btn btn-primary" id="next-q-btn">Soal Berikutnya</button>
        </div>

        ${state.hintVisible ? `<div class="hint-box">${escHtml(MathgicEngine.getStepHint(p))}</div>` : ''}
        ${
          state.explanationVisible
            ? `<div class="explanation-box"><strong>Pembahasan:</strong>\n${escHtml(p.x)}\n\n<strong>Kunci jawaban:</strong> ${escHtml(p.expectedAnswer)}</div>`
            : ''
        }
      </div>
    `;

    const tierSel = $('#tier-select');
    if (tierSel) {
      tierSel.addEventListener('change', () => {
        abandonActiveProblemIfUnanswered('tier_changed');
        state.tierIdx = Number(tierSel.value);
        generateNextProblem();
        renderPracticePanel();
      });
    }

    const topicSel = $('#topic-select');
    if (topicSel) {
      topicSel.addEventListener('change', () => {
        abandonActiveProblemIfUnanswered('topic_changed');
        state.topicFilter = topicSel.value;
        generateNextProblem();
        renderPracticePanel();
      });
    }

    const nextHandler = (reason) => {
      abandonActiveProblemIfUnanswered(reason);
      generateNextProblem();
      renderPracticePanel();
    };
    const newBtn = $('#new-q-btn');
    const nextBtn = $('#next-q-btn');
    if (newBtn) newBtn.addEventListener('click', () => nextHandler('new_question_clicked'));
    if (nextBtn) nextBtn.addEventListener('click', () => nextHandler(state.currentAnswered ? 'next_after_answer' : 'skipped'));

    const hintBtn = $('#hint-btn');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => {
        state.hintVisible = !state.hintVisible;
        if (state.hintVisible && typeof Telemetry !== 'undefined' && Telemetry.recordHintUsed) {
          Telemetry.recordHintUsed(p, 'step_hint');
        }
        renderPracticePanel();
      });
    }

    const expBtn = $('#exp-btn');
    if (expBtn) {
      expBtn.addEventListener('click', () => {
        state.explanationVisible = !state.explanationVisible;
        if (state.explanationVisible && typeof Telemetry !== 'undefined' && Telemetry.recordExplanationOpened) {
          Telemetry.recordExplanationOpened(p, 'manual_toggle');
        } else if (typeof Telemetry !== 'undefined' && Telemetry.setActivity) {
          Telemetry.setActivity('question');
        }
        renderPracticePanel();
      });
    }

    if (p.k === 'ch') {
      panel.querySelectorAll('[data-popt]').forEach((btn) => {
        btn.addEventListener('click', () => submitPracticeAnswer(btn.dataset.popt));
      });
    } else {
      const form = $('#practice-form');
      const inp = $('#practice-input');
      if (form && inp) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          submitPracticeAnswer(inp.value);
        });
      }
      panel.querySelectorAll('[data-sym]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!inp || inp.disabled) return;
          inp.value += btn.dataset.sym;
          inp.focus();
        });
      });
    }
  }

  /* ---------- Tab 4: Catatan Kesalahan ---------- */
  function renderMistakesPanel() {
    const panel = $('#panel-mistakes');
    if (!panel) return;
    if (!state.mistakes.length) {
      panel.innerHTML = `<div class="card">
        <h3>Catatan Kesalahan</h3>
        <p style="color:var(--ink-muted)">Belum ada catatan kesalahan. Soal latihan yang dijawab kurang tepat akan muncul di sini beserta langkah pembahasannya.</p>
      </div>`;
      return;
    }

    const itemsHtml = state.mistakes
      .map(
        (m, idx) => `<details class="mistake-item" data-midx="${idx}">
          <summary>${escHtml(m.moduleTitle)} · Tingkat ${m.tier} · ${escHtml(m.topic)} — ${escHtml(m.q)}</summary>
          <div class="mistake-body">
            <div><strong>Jawaban Anda:</strong> <code>${escHtml(m.submitted)}</code></div>
            <div><strong>Kunci Jawaban:</strong> <code>${escHtml(m.expected)}</code></div>
            <div class="explanation-box">${escHtml(m.explanation)}</div>
          </div>
        </details>`,
      )
      .join('');

    panel.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px">
          <h3 style="margin:0">Catatan Kesalahan (${state.mistakes.length})</h3>
          <button type="button" class="btn btn-ghost" id="clear-mistakes-btn">Bersihkan Catatan</button>
        </div>
        ${itemsHtml}
      </div>
    `;

    panel.querySelectorAll('details.mistake-item').forEach((det) => {
      det.addEventListener('toggle', () => {
        if (det.open && typeof Telemetry !== 'undefined' && Telemetry.recordReviewItemViewed) {
          const item = state.mistakes[Number(det.dataset.midx)];
          Telemetry.recordReviewItemViewed({
            questionId: item && item.questionId,
            questionTopic: item && item.topic,
            errorCategory: item && item.errorCategory,
          });
        }
      });
    });

    const clearBtn = $('#clear-mistakes-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.mistakes = [];
        saveMistakes();
        updateStatusBar();
        renderMistakesPanel();
      });
    }
  }

  /* ---------- Tab Switching ---------- */
  function switchTab(nextTab) {
    const prevTab = state.tab;
    if (prevTab === 'mistakes' && nextTab !== 'mistakes' && typeof Telemetry !== 'undefined' && Telemetry.recordReviewClosed) {
      Telemetry.recordReviewClosed();
    }
    state.tab = nextTab;

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isAct = btn.dataset.tab === nextTab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    ['material', 'concept', 'practice', 'mistakes'].forEach((t) => {
      const panel = $('#panel-' + t);
      if (panel) {
        panel.hidden = t !== nextTab;
        panel.classList.toggle('active', t === nextTab);
      }
    });

    if (typeof Telemetry !== 'undefined') {
      if (nextTab === 'material') Telemetry.setActivity('reading_material');
      else if (nextTab === 'concept') Telemetry.setActivity('puzzle');
      else if (nextTab === 'practice') Telemetry.setActivity('question');
      else if (nextTab === 'mistakes') Telemetry.recordReviewOpened(state.mistakes.length);
    }

    if (nextTab === 'material') renderMaterialPanel();
    else if (nextTab === 'concept') renderConceptPanel();
    else if (nextTab === 'practice') renderPracticePanel();
    else if (nextTab === 'mistakes') renderMistakesPanel();
  }

  function renderAll() {
    renderSidebar();
    renderModuleHeader();
    updateStatusBar();
    switchTab(state.tab);
  }

  function bindGlobalUi() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    const pidForm = $('#pid-form');
    const pidInput = $('#pid-input');
    if (pidForm && pidInput) {
      pidForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = pidInput.value.trim();
        if (!/^[\w-]{3,16}$/.test(val)) {
          updateStatusBar('Kode peserta harus 3–16 karakter huruf/angka');
          return;
        }
        if (typeof Telemetry !== 'undefined' && Telemetry.setParticipantId) {
          Telemetry.setParticipantId(val);
        }
        updateStatusBar('Kode peserta disimpan');
      });
    }

    const syncBtn = $('#sync-btn');
    if (syncBtn) {
      syncBtn.addEventListener('click', () => syncCheckpoint('manual_sync'));
    }
  }

  function boot() {
    initTelemetry();
    bindGlobalUi();
    renderAll();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }

  const StudyApp = {
    CONFIG,
    state,
    switchTab,
    generateNextProblem,
    submitPracticeAnswer,
    syncCheckpoint,
    renderAll,
  };

  if (typeof window !== 'undefined') window.StudyApp = StudyApp;
  if (typeof globalThis !== 'undefined') globalThis.StudyApp = StudyApp;
})(typeof globalThis !== 'undefined' ? globalThis : window);
