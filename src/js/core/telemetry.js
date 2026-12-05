// src/js/core/telemetry.js
// Offline-resilient, event-based research telemetry & unified active-learning-time tracker
// Shared by Mathgic (experimental group, index.html) and plain study site (control group, study.html).
// Preserves top-level Apps Script envelope: { secret, sessionId, playerId, eventTrigger, timeOnPageSec, kills, extraData }.

const TELEMETRY_URL =
  'https://script.google.com/macros/s/AKfycby0ETDmf-1cv6X2uKbkK-FBG0vZMP-Qal0rmqvg_k1ROIVEygdZ07XpCUIcmTYKjTkj/exec';
const TELEMETRY_SECRET = 'TUGAS_AKHIR_MATHGIC';

(function (root) {
  const CONFIG = {
    url: TELEMETRY_URL,
    secret: TELEMETRY_SECRET,
    playerIdKey: 'mathgic_telemetry_pid',
    gamePidKey: 'mathgic3pid',
    queueKey: 'mathgic_telemetry_queue',
    exitBackupKey: 'mathgic_telemetry_exit_backup',
    eventBufKey: 'mathgic_telemetry_event_buf',
    syncStatsKey: 'mathgic_telemetry_sync_stats',
    runCounterKey: 'mathgic_telemetry_run_idx',
    lastLogIdKey: 'mathgic_telemetry_last_log_id',
    seqKey: 'mathgic_telemetry_seq',
    maxQueueSize: 120,
    maxBufferedEvents: 500,
    maxEventsPerPayload: 50,
    maxNewLogsPerPayload: 35,
    maxPayloadBytes: 40000, // safe UTF-8 byte ceiling under browser 64 KiB keepalive/beacon quota
    minHiddenGapMs: 350, // short guard only when no new data exists; prefer keeping rows over dropping
    periodicFlushMs: 45000,
    autoFlushDelayMs: 1500,
    idleThresholdMs: 60000, // 60s inactivity threshold (identical for game & control web)
    activityTickMs: 1000,
    autoFlushThreshold: 12,
    noCorsFallback: true,
    gameVersion: 'v4.1',
    buildVersion: 'v4.1',
    telemetryVersion: '2.0',
    researchGroup: 'experimental',
    platform: 'mathgic_game',
  };

  function _detectGroupFromUrl() {
    try {
      if (typeof location !== 'undefined' && location.search) {
        const m = /[?&]group=(experimental|control)\b/i.exec(location.search);
        if (m) return m[1].toLowerCase();
      }
    } catch (_e) {}
    return null;
  }

  function _lsGet(key) {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch (_e) {
      return null;
    }
  }

  function _lsSet(key, val) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, val);
        return true;
      }
    } catch (_e) {
      // If storage is full, drop oldest offline queued payloads (except when writing queue itself) and retry once
      if (key !== CONFIG.queueKey && typeof localStorage !== 'undefined') {
        try {
          const rawQ = localStorage.getItem(CONFIG.queueKey);
          if (rawQ) {
            const q = JSON.parse(rawQ);
            if (Array.isArray(q) && q.length > 5) {
              localStorage.setItem(CONFIG.queueKey, JSON.stringify(q.slice(Math.ceil(q.length / 2))));
              localStorage.setItem(key, val);
              return true;
            }
          }
        } catch (_e2) {}
      }
    }
    return false;
  }

  function _utf8Bytes(str) {
    const s = String(str || '');
    try {
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    } catch (_e) {}
    try {
      if (typeof Blob !== 'undefined') return new Blob([s]).size;
    } catch (_e) {}
    let bytes = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }

  function _flushLocalGameSave() {
    try {
      if (typeof save === 'function') save();
    } catch (_e) {}
    try {
      if (typeof saveLog === 'function') saveLog();
    } catch (_e) {}
  }

  function _lsRemove(key) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch (_e) {}
  }

  function _nowIso(ms) {
    return new Date(ms != null ? ms : Date.now()).toISOString();
  }

  function randomToken() {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
    } catch (_e) {}
    return 'e_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function _detectOS(ua) {
    if (!ua) return 'unknown';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
    if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'other';
  }

  function _detectDeviceType(ua) {
    if (!ua) return 'desktop';
    if (/iPad|Tablet/i.test(ua)) return 'tablet';
    if (/Mobile|Android|iPhone/i.test(ua)) return 'mobile';
    return 'desktop';
  }

  function getEnvironmentSnapshot() {
    const ua = typeof navigator !== 'undefined' && navigator.userAgent ? String(navigator.userAgent) : '';
    let tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (_e) {}
    const sr =
      typeof screen !== 'undefined' && screen.width && screen.height
        ? screen.width + 'x' + screen.height
        : '';
    const vp =
      typeof innerWidth !== 'undefined' && typeof innerHeight !== 'undefined'
        ? innerWidth + 'x' + innerHeight
        : '';
    return {
      gameVersion: CONFIG.gameVersion,
      telemetryVersion: CONFIG.telemetryVersion,
      generatorVersion:
        typeof MathgicEngine !== 'undefined' && MathgicEngine.CONFIG
          ? MathgicEngine.CONFIG.GENERATOR_VERSION
          : '1.0',
      browserVersion: ua.slice(0, 180),
      operatingSystem: _detectOS(ua),
      deviceType: _detectDeviceType(ua),
      screenResolution: sr,
      viewport: vp,
      timezone: tz,
      initTs: sessionStartIso,
    };
  }

  /* ---------- Session, Run & Counter State ---------- */
  const pageStartTs = Date.now();
  const sessionStartIso = _nowIso(pageStartTs);
  let fallbackSessionId = '';
  let overrideParticipantId = '';
  let sessionKills = 0;
  let lastSentLogId = readLastLogId();
  let lastHiddenSendTs = 0;
  let lastSuccessfulActiveSec = 0;
  let autoFlushTimer = null;
  let isFlushing = false;
  let sessionStartedSent = false;
  let payloadSeq = (function () {
    const n = parseInt(_lsGet(CONFIG.seqKey) || '0', 10);
    return isFinite(n) && n >= 0 ? n : 0;
  })();

  function _nextSeq() {
    payloadSeq++;
    _lsSet(CONFIG.seqKey, String(payloadSeq));
    return payloadSeq;
  }

  let currentRunId = null;
  let currentRunIndex = readRunIndex();
  let currentRunStartTs = null;

  // Question tracking maps (per questionId) to preserve firstAttemptCorrect & attemptNumber
  const questionStateMap = Object.create(null);

  // Sync stats persisted across reloads
  let syncStats = readSyncStats();
  // Event buffer persisted across reloads so events are never silently dropped
  let eventBuffer = readEventBuffer();

  /* ---------- Unified Active Learning Time Tracker (RQ1 Core) ---------- */
  let currentActivity = 'navigation';
  let lastTickTs = pageStartTs;
  let lastInputTs = pageStartTs;
  let isIdle = false;
  let isHidden =
    typeof document !== 'undefined' && document.visibilityState === 'hidden';
  let activeTimeMs = 0;
  let idleTimeMs = 0;
  let hiddenTimeMs = 0;
  const activityMsMap = Object.create(null);
  let activeIntervalStartMs = isHidden ? null : pageStartTs;
  let idleIntervalStartMs = null;
  const activeIntervals = [];
  const idleIntervals = [];

  function readLastLogId() {
    const n = parseInt(_lsGet(CONFIG.lastLogIdKey) || '0', 10);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function writeLastLogId(id) {
    lastSentLogId = id;
    _lsSet(CONFIG.lastLogIdKey, String(id));
  }

  function readRunIndex() {
    const n = parseInt(_lsGet(CONFIG.runCounterKey) || '0', 10);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  function writeRunIndex(n) {
    currentRunIndex = n;
    _lsSet(CONFIG.runCounterKey, String(n));
  }

  function readSyncStats() {
    try {
      const raw = _lsGet(CONFIG.syncStatsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            totalSentCount: Number(parsed.totalSentCount) || 0,
            failedSubmissionCount: Number(parsed.failedSubmissionCount) || 0,
            retryCount: Number(parsed.retryCount) || 0,
            lastSuccessTs: parsed.lastSuccessTs || null,
            lastFailureTs: parsed.lastFailureTs || null,
            lastAttemptTs: parsed.lastAttemptTs || null,
            lastTransport: parsed.lastTransport || null,
            lastTrigger: parsed.lastTrigger || null,
            lastError: parsed.lastError || null,
            recentAttempts: Array.isArray(parsed.recentAttempts) ? parsed.recentAttempts.slice(-8) : [],
          };
        }
      }
    } catch (_e) {}
    return {
      totalSentCount: 0,
      failedSubmissionCount: 0,
      retryCount: 0,
      lastSuccessTs: null,
      lastFailureTs: null,
      lastAttemptTs: null,
      lastTransport: null,
      lastTrigger: null,
      lastError: null,
      recentAttempts: [],
    };
  }

  function _recordAttempt(ok, trigger, transport, errorMsg, bytes) {
    const now = _nowIso();
    syncStats.lastAttemptTs = now;
    syncStats.lastTrigger = trigger || null;
    syncStats.lastTransport = transport || null;
    if (ok) {
      syncStats.totalSentCount = (syncStats.totalSentCount || 0) + 1;
      syncStats.lastSuccessTs = now;
      syncStats.lastError = null;
      lastSuccessfulActiveSec = activeTimeMs / 1000;
    } else {
      syncStats.failedSubmissionCount = (syncStats.failedSubmissionCount || 0) + 1;
      syncStats.lastFailureTs = now;
      syncStats.lastError = errorMsg ? String(errorMsg).slice(0, 140) : 'unknown_error';
    }
    if (!Array.isArray(syncStats.recentAttempts)) syncStats.recentAttempts = [];
    syncStats.recentAttempts.push({
      ts: now,
      ok: !!ok,
      trigger: trigger || '',
      transport: transport || '',
      bytes: bytes || 0,
      err: ok ? null : syncStats.lastError,
    });
    if (syncStats.recentAttempts.length > 8) {
      syncStats.recentAttempts = syncStats.recentAttempts.slice(-8);
    }
    writeSyncStats();
  }

  function writeSyncStats() {
    _lsSet(CONFIG.syncStatsKey, JSON.stringify(syncStats));
  }

  function readEventBuffer() {
    try {
      const raw = _lsGet(CONFIG.eventBufKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function writeEventBuffer() {
    if (eventBuffer.length > CONFIG.maxBufferedEvents) {
      eventBuffer = eventBuffer.slice(eventBuffer.length - CONFIG.maxBufferedEvents);
    }
    if (eventBuffer.length === 0) {
      _lsRemove(CONFIG.eventBufKey);
    } else {
      _lsSet(CONFIG.eventBufKey, JSON.stringify(eventBuffer));
    }
  }

  function getSessionId() {
    if (typeof SID !== 'undefined' && SID) return String(SID);
    if (!fallbackSessionId) fallbackSessionId = randomToken();
    return fallbackSessionId;
  }

  function getPlayerId() {
    if (overrideParticipantId) return overrideParticipantId;
    if (typeof PID !== 'undefined' && PID) return String(PID);
    const gamePid = _lsGet(CONFIG.gamePidKey);
    if (gamePid) return gamePid;
    let anonId = _lsGet(CONFIG.playerIdKey);
    if (!anonId) {
      anonId =
        'anon_' +
        randomToken()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 16);
      _lsSet(CONFIG.playerIdKey, anonId);
    }
    return anonId;
  }

  function setParticipantId(pid) {
    const clean = String(pid || '').trim();
    if (!clean) return;
    overrideParticipantId = clean;
    _lsSet(CONFIG.gamePidKey, clean);
  }

  function getTimeOnPageSec() {
    return Math.max(0, Math.round((Date.now() - pageStartTs) / 1000));
  }

  /* ---------- Event Emission Core ---------- */
  function emit(eventType, fields) {
    const ts = Date.now();
    const ev = Object.assign(
      {
        eventId: randomToken(),
        eventType: String(eventType || 'unknown'),
        participantId: getPlayerId(),
        sessionId: getSessionId(),
        timestamp: _nowIso(ts),
        gameVersion: CONFIG.gameVersion,
        telemetryVersion: CONFIG.telemetryVersion,
        researchGroup: CONFIG.researchGroup,
        platform: CONFIG.platform,
      },
      fields || {},
    );
    if (currentRunId && !('runId' in ev)) {
      ev.runId = currentRunId;
    }
    eventBuffer.push(ev);
    writeEventBuffer();
    if (
      eventType !== 'telemetry_sync_failed' &&
      eventType !== 'session_ended' &&
      eventBuffer.length >= CONFIG.autoFlushThreshold &&
      !autoFlushTimer &&
      typeof fetch === 'function' &&
      typeof setTimeout === 'function' &&
      isOnline()
    ) {
      autoFlushTimer = setTimeout(function () {
        autoFlushTimer = null;
        if (eventBuffer.length >= Math.max(1, Math.floor(CONFIG.autoFlushThreshold / 2)) && isOnline()) {
          send('auto_batch');
        }
      }, CONFIG.autoFlushDelayMs);
    }
    return ev;
  }

  /* ---------- Active-Time State Machine ---------- */
  function _closeActiveInterval(nowMs, reason) {
    if (activeIntervalStartMs != null && nowMs > activeIntervalStartMs) {
      const dur = nowMs - activeIntervalStartMs;
      activeIntervals.push({
        startTs: _nowIso(activeIntervalStartMs),
        endTs: _nowIso(nowMs),
        activityType: currentActivity,
        durationMs: dur,
      });
      if (activeIntervals.length > 60) activeIntervals.shift();
      emit('activity_ended', {
        activityType: currentActivity,
        activeIntervalStart: _nowIso(activeIntervalStartMs),
        activeIntervalEnd: _nowIso(nowMs),
        durationMs: dur,
        reason: reason || 'transition',
      });
    }
    activeIntervalStartMs = null;
  }

  function _openActiveInterval(nowMs) {
    if (activeIntervalStartMs == null && !isHidden && !isIdle) {
      activeIntervalStartMs = nowMs;
      emit('activity_started', {
        activityType: currentActivity,
        activeIntervalStart: _nowIso(nowMs),
      });
    }
  }

  function tickActivity(nowOverride) {
    const now = nowOverride != null ? nowOverride : Date.now();
    const delta = Math.max(0, now - lastTickTs);
    lastTickTs = now;
    if (delta <= 0) return;

    if (isHidden) {
      hiddenTimeMs += delta;
      return;
    }

    const sinceInput = now - lastInputTs;
    if (sinceInput > CONFIG.idleThresholdMs) {
      if (!isIdle) {
        const idleEdge = Math.min(now, lastInputTs + CONFIG.idleThresholdMs);
        const activePortion = Math.max(0, idleEdge - (now - delta));
        if (activePortion > 0) {
          activeTimeMs += activePortion;
          activityMsMap[currentActivity] = (activityMsMap[currentActivity] || 0) + activePortion;
        }
        _closeActiveInterval(idleEdge, 'idle_threshold');
        isIdle = true;
        idleIntervalStartMs = idleEdge;
        idleTimeMs += Math.max(0, now - idleEdge);
        emit('idle_started', {
          idleStartTs: _nowIso(idleEdge),
          idleThresholdMs: CONFIG.idleThresholdMs,
        });
      } else {
        idleTimeMs += delta;
      }
      return;
    }

    if (isIdle) {
      const idleEnd = now;
      const idleDur = idleIntervalStartMs != null ? Math.max(0, idleEnd - idleIntervalStartMs) : 0;
      if (idleIntervalStartMs != null) {
        idleIntervals.push({
          startTs: _nowIso(idleIntervalStartMs),
          endTs: _nowIso(idleEnd),
          durationMs: idleDur,
        });
        if (idleIntervals.length > 40) idleIntervals.shift();
      }
      isIdle = false;
      emit('idle_ended', {
        idleStartTs: idleIntervalStartMs != null ? _nowIso(idleIntervalStartMs) : null,
        idleEndTs: _nowIso(idleEnd),
        idleDurationMs: idleDur,
      });
      idleIntervalStartMs = null;
      _openActiveInterval(now);
    }

    activeTimeMs += delta;
    activityMsMap[currentActivity] = (activityMsMap[currentActivity] || 0) + delta;
  }

  function recordActivity(nowOverride) {
    const now = nowOverride != null ? nowOverride : Date.now();
    tickActivity(now);
    lastInputTs = now;
    if (isIdle && !isHidden) {
      tickActivity(now);
    }
  }

  function setActivity(activityType, nowOverride) {
    const next = String(activityType || 'navigation');
    const now = nowOverride != null ? nowOverride : Date.now();
    tickActivity(now);
    if (next === currentActivity) return;
    _closeActiveInterval(now, 'activity_change');
    currentActivity = next;
    _openActiveInterval(now);
  }

  function handleVisibilityChange(hiddenState, nowOverride) {
    const now = nowOverride != null ? nowOverride : Date.now();
    tickActivity(now);
    const nextHidden =
      typeof hiddenState === 'boolean'
        ? hiddenState
        : typeof document !== 'undefined' && document.visibilityState === 'hidden';
    if (nextHidden === isHidden) return;
    isHidden = nextHidden;
    emit('page_visibility_change', {
      visibilityState: isHidden ? 'hidden' : 'visible',
      timestampMs: now,
    });
    if (isHidden) {
      _closeActiveInterval(now, 'page_hidden');
    } else {
      lastInputTs = now;
      if (isIdle) {
        isIdle = false;
        idleIntervalStartMs = null;
      }
      _openActiveInterval(now);
    }
  }

  function getActiveTimeSec() {
    tickActivity();
    return Math.max(0, Math.round(activeTimeMs / 1000));
  }

  function getActiveTimeSnapshot() {
    tickActivity();
    const byActivitySec = {};
    Object.keys(activityMsMap).forEach((k) => {
      byActivitySec[k] = +(activityMsMap[k] / 1000).toFixed(2);
    });
    return {
      sessionStartTs: sessionStartIso,
      totalWallSec: getTimeOnPageSec(),
      totalActiveSec: +(activeTimeMs / 1000).toFixed(2),
      totalIdleSec: +(idleTimeMs / 1000).toFixed(2),
      hiddenSec: +(hiddenTimeMs / 1000).toFixed(2),
      idleThresholdMs: CONFIG.idleThresholdMs,
      currentActivity: currentActivity,
      isIdle: isIdle,
      isHidden: isHidden,
      activeIntervalCount: activeIntervals.length,
      idleIntervalCount: idleIntervals.length,
      byActivitySec: byActivitySec,
      recentActiveIntervals: activeIntervals.slice(-10),
    };
  }

  /* ---------- Domain Event Helpers (Knowledge Pack Section 5 & 6) ---------- */
  function startRun(meta) {
    const now = Date.now();
    writeRunIndex(currentRunIndex + 1);
    currentRunId = 'run_' + currentRunIndex + '_' + randomToken().slice(0, 8);
    currentRunStartTs = now;
    setActivity('gameplay_explore', now);
    emit('run_started', Object.assign({
      runId: currentRunId,
      runIndex: currentRunIndex,
      runStartTs: _nowIso(now),
    }, meta || {}));
    return currentRunId;
  }

  function endRun(runSummary) {
    const now = Date.now();
    const durationSec =
      currentRunStartTs != null ? Math.max(0, Math.round((now - currentRunStartTs) / 1000)) : 0;
    const summary = Object.assign(
      {
        runId: currentRunId,
        runIndex: currentRunIndex,
        runStartTs: currentRunStartTs != null ? _nowIso(currentRunStartTs) : null,
        runEndTs: _nowIso(now),
        runDurationSec: durationSec,
      },
      runSummary || {},
    );
    emit('run_ended', summary);
    const res = send('run_end', summary);
    currentRunId = null;
    currentRunStartTs = null;
    setActivity('navigation', now);
    return res;
  }

  function recordQuestionPresented(prob, context) {
    if (!prob) return null;
    const now = Date.now();
    const qid = prob.questionId || 'q_' + randomToken().slice(0, 10);
    prob.questionId = qid;
    const presentedIso = _nowIso(now);
    const prev = questionStateMap[qid];
    const presentationCount = prev ? prev.presentations + 1 : 1;
    questionStateMap[qid] = {
      questionId: qid,
      presentedMs: now,
      presentedIso: presentedIso,
      presentations: presentationCount,
      attempts: prev ? prev.attempts : 0,
      firstAttemptCorrect: prev ? prev.firstAttemptCorrect : null,
      hintUsed: prev ? prev.hintUsed : false,
      explanationViewed: prev ? prev.explanationViewed : false,
      completed: false,
    };
    setActivity('question', now);
    return emit('question_presented', Object.assign({
      questionId: qid,
      questionPresentedTs: presentedIso,
      questionTopic: prob.questionTopic || prob.y || 'unknown',
      questionSubtopic: prob.questionSubtopic || prob.y || 'unknown',
      questionGradeLevel: prob.questionGradeLevel || 'unknown',
      questionDifficulty: prob.questionDifficulty || null,
      generatorName: prob.generatorName || prob.y || 'unknown',
      generatorVersion: prob.generatorVersion || '1.0',
      generationSeed: prob.generationSeed != null ? prob.generationSeed : null,
      questionParameters: prob.questionParameters || null,
      questionSnapshot: prob.q || '',
      expectedAnswer: prob.expectedAnswer != null ? String(prob.expectedAnswer) : String(prob.ans),
      targetMisconception: prob.targetMisconception || null,
      presentationCount: presentationCount,
    }, context || {}));
  }

  function recordQuestionAnswered(prob, info) {
    const now = Date.now();
    const qid = (prob && prob.questionId) || (info && info.questionId) || 'q_' + randomToken().slice(0, 10);
    const st = questionStateMap[qid] || {
      questionId: qid,
      presentedMs: now,
      presentedIso: _nowIso(now),
      presentations: 1,
      attempts: 0,
      firstAttemptCorrect: null,
      hintUsed: false,
      explanationViewed: false,
      completed: false,
    };
    st.attempts = (info && typeof info.attemptNumber === 'number' && info.attemptNumber > 0)
      ? info.attemptNumber
      : st.attempts + 1;
    const isCorrect = !!(info && info.correct);
    if (st.firstAttemptCorrect === null) st.firstAttemptCorrect = isCorrect;
    if (info && info.hintUsed) st.hintUsed = true;
    if (info && info.explanationViewed) st.explanationViewed = true;
    const completed = info && typeof info.questionCompleted === 'boolean' ? info.questionCompleted : isCorrect;
    st.completed = completed;
    questionStateMap[qid] = st;

    const submitted = info && info.submittedAnswer != null ? String(info.submittedAnswer) : '';
    const errCat =
      isCorrect
        ? null
        : (info && info.errorCategory) ||
          (typeof MathgicEngine !== 'undefined' && prob
            ? MathgicEngine.classifyError(submitted, prob)
            : 'unclassified_error');

    const responseMs =
      info && typeof info.responseMs === 'number' && isFinite(info.responseMs)
        ? Math.max(0, Math.round(info.responseMs))
        : Math.max(0, now - st.presentedMs);

    return emit('question_answered', {
      questionId: qid,
      questionPresentedTs: st.presentedIso,
      answerSubmittedTs: _nowIso(now),
      questionTopic: (prob && prob.questionTopic) || (info && info.questionTopic) || 'unknown',
      questionSubtopic: (prob && prob.questionSubtopic) || (info && info.questionSubtopic) || 'unknown',
      questionGradeLevel: (prob && prob.questionGradeLevel) || (info && info.questionGradeLevel) || 'unknown',
      questionDifficulty: (prob && prob.questionDifficulty) || (info && info.questionDifficulty) || null,
      generatorName: (prob && prob.generatorName) || (info && info.generatorName) || 'unknown',
      generationSeed: prob && prob.generationSeed != null ? prob.generationSeed : null,
      submittedAnswer: submitted,
      expectedAnswer:
        prob && prob.expectedAnswer != null
          ? String(prob.expectedAnswer)
          : info && info.expectedAnswer != null
            ? String(info.expectedAnswer)
            : '',
      correct: isCorrect,
      attemptNumber: st.attempts,
      firstAttemptCorrect: st.firstAttemptCorrect,
      finalAttemptCorrect: isCorrect,
      responseMs: responseMs,
      hintUsed: !!(st.hintUsed || (info && info.hintUsed)),
      explanationViewed: !!(st.explanationViewed || (info && info.explanationViewed)),
      questionCompleted: completed,
      targetMisconception: (prob && prob.targetMisconception) || (info && info.targetMisconception) || null,
      errorCategory: errCat,
      continent: info && info.continent != null ? info.continent : null,
      tier: info && info.tier != null ? info.tier : null,
      enemyType: info && info.enemyType ? info.enemyType : null,
    });
  }

  function recordQuestionTimedOut(prob, extra) {
    const qid = (prob && prob.questionId) || (extra && extra.questionId) || null;
    const st = qid ? questionStateMap[qid] : null;
    return emit('question_timed_out', Object.assign({
      questionId: qid,
      questionTopic: (prob && prob.questionTopic) || 'unknown',
      questionDifficulty: (prob && prob.questionDifficulty) || null,
      elapsedMs: st ? Math.max(0, Date.now() - st.presentedMs) : null,
      questionTimedOut: true,
    }, extra || {}));
  }

  function recordQuestionAbandoned(prob, reason, extra) {
    const qid = (prob && prob.questionId) || (extra && extra.questionId) || null;
    const st = qid ? questionStateMap[qid] : null;
    return emit('question_abandoned', Object.assign({
      questionId: qid,
      questionTopic: (prob && prob.questionTopic) || 'unknown',
      questionDifficulty: (prob && prob.questionDifficulty) || null,
      reason: reason || 'abandoned',
      elapsedMs: st ? Math.max(0, Date.now() - st.presentedMs) : null,
      questionAbandoned: true,
    }, extra || {}));
  }

  function recordHintUsed(prob, hintType, extra) {
    const qid = (prob && prob.questionId) || (extra && extra.questionId) || null;
    if (qid && questionStateMap[qid]) questionStateMap[qid].hintUsed = true;
    return emit('hint_used', Object.assign({
      questionId: qid,
      hintType: hintType || 'hint',
      questionTopic: (prob && prob.questionTopic) || 'unknown',
    }, extra || {}));
  }

  function recordExplanationOpened(prob, source, extra) {
    const now = Date.now();
    const qid = (prob && prob.questionId) || (extra && extra.questionId) || null;
    if (qid && questionStateMap[qid]) questionStateMap[qid].explanationViewed = true;
    setActivity('explanation', now);
    return emit('explanation_opened', Object.assign({
      questionId: qid,
      source: source || 'explanation',
      questionTopic: (prob && prob.questionTopic) || 'unknown',
    }, extra || {}));
  }

  function recordReviewOpened(itemCount) {
    setActivity('mistake_review');
    return emit('review_opened', { itemCount: Number(itemCount) || 0 });
  }

  function recordReviewItemViewed(item) {
    return emit('review_item_viewed', {
      questionTopic: (item && (item.questionTopic || item.y)) || 'unknown',
      errorCategory: (item && (item.errorCategory || item.badge)) || null,
      questionId: (item && item.questionId) || null,
    });
  }

  function recordReviewClosed(prevActivity) {
    setActivity(prevActivity || 'navigation');
    return emit('review_closed', {});
  }

  function recordEncounterStarted(info) {
    return emit('encounter_started', info || {});
  }

  function recordEncounterCompleted(info) {
    return emit('encounter_completed', info || {});
  }

  function recordEncounterFled(info) {
    return emit('encounter_fled', info || {});
  }

  function recordPlayerDied(info) {
    return emit('player_died', info || {});
  }

  function recordItemCollected(info) {
    return emit('item_collected', info || {});
  }

  function recordUpgradeAcquired(info) {
    return emit('upgrade_acquired', info || {});
  }

  function recordExtractionCompleted(info) {
    return emit('extraction_completed', info || {});
  }

  function recordError(errorKind, detail) {
    return emit('application_error', {
      errorKind: String(errorKind || 'runtime_error'),
      message: detail && detail.message ? String(detail.message).slice(0, 300) : String(detail || '').slice(0, 300),
      source: detail && detail.source ? String(detail.source).slice(0, 120) : '',
    });
  }

  function recordKill() {
    sessionKills++;
  }

  function getCurrentKills() {
    const activeRunKills =
      typeof DG !== 'undefined' && DG && !DG.over && typeof DG.kills === 'number' ? DG.kills : 0;
    return Math.max(sessionKills, activeRunKills);
  }

  /* ---------- Legacy Game State Snapshots (Preserved for Back-Compat) ---------- */
  function readSaveSummary() {
    if (typeof S === 'undefined' || !S || !Array.isArray(S.c)) return null;
    const continents = S.c.map((c, idx) => ({
      continent: idx + 1,
      activated: c.act ? 1 : 0,
      treeEnergy: Math.round(c.cnt || 0),
      tiersCleared: Array.isArray(c.cl) ? c.cl.filter(Boolean).length : 0,
      puzzlesSolved: Array.isArray(c.pz) ? c.pz.length : 0,
      artifactsFound: Array.isArray(c.art) ? c.art.length : 0,
    }));
    return {
      currentContinent: (S.cur || 0) + 1,
      treesActivated: continents.filter((c) => c.activated).length,
      shards: S.mat || 0,
      mcoin: S.mcoin || 0,
      mcoinTotal: S.mcoinTotal || 0,
      achievementsUnlocked: S.ach ? Object.keys(S.ach).filter((k) => S.ach[k]).length : 0,
      reviewMistakesCount: Array.isArray(S.review) ? S.review.length : 0,
      seenIntro: S.seenIntro ? 1 : 0,
      worldRestored: S.worldRestored ? 1 : 0,
      logCount: typeof LOG !== 'undefined' && Array.isArray(LOG) ? LOG.length : 0,
      continents,
    };
  }

  function readSessionMathStats(sid) {
    if (typeof LOG === 'undefined' || !Array.isArray(LOG)) return null;
    const sessionAnswers = LOG.filter((r) => r && r.mode !== 'run' && (!sid || r.sid === sid));
    let correct = 0;
    let hintUsed = 0;
    let totalMs = 0;
    let msCount = 0;
    const byGenerator = {};

    for (let i = 0; i < sessionAnswers.length; i++) {
      const r = sessionAnswers[i];
      const ok = r.correct ? 1 : 0;
      correct += ok;
      if (r.hintUsed) hintUsed++;
      if (typeof r.responseMs === 'number' && isFinite(r.responseMs)) {
        totalMs += r.responseMs;
        msCount++;
      }
      const gen = r.generator || 'unknown';
      if (!byGenerator[gen]) byGenerator[gen] = { total: 0, correct: 0, msSum: 0, msN: 0 };
      byGenerator[gen].total++;
      byGenerator[gen].correct += ok;
      if (typeof r.responseMs === 'number' && isFinite(r.responseMs)) {
        byGenerator[gen].msSum += r.responseMs;
        byGenerator[gen].msN++;
      }
    }

    const genSummary = {};
    Object.keys(byGenerator).forEach((k) => {
      const g = byGenerator[k];
      genSummary[k] = {
        total: g.total,
        correct: g.correct,
        avgMs: g.msN ? Math.round(g.msSum / g.msN) : 0,
      };
    });

    return {
      answersTotal: sessionAnswers.length,
      answersCorrect: correct,
      accuracyPct: sessionAnswers.length ? Math.round((100 * correct) / sessionAnswers.length) : 0,
      avgResponseMs: msCount ? Math.round(totalMs / msCount) : 0,
      hintUsedCount: hintUsed,
      byGenerator: genSummary,
    };
  }

  function collectUnsentLogs() {
    if (typeof LOG === 'undefined' || !Array.isArray(LOG) || !LOG.length) {
      return { entries: [], nextCursor: lastSentLogId, truncated: 0 };
    }
    const maxId =
      LOG[LOG.length - 1] && typeof LOG[LOG.length - 1].id === 'number'
        ? LOG[LOG.length - 1].id
        : 0;
    const cursor = maxId < lastSentLogId ? 0 : lastSentLogId;
    const unsent = LOG.filter((r) => r && typeof r.id === 'number' && r.id > cursor);
    if (!unsent.length) {
      return { entries: [], nextCursor: cursor, truncated: 0 };
    }
    const nextCursor = unsent[unsent.length - 1].id;
    const truncated = Math.max(0, unsent.length - CONFIG.maxNewLogsPerPayload);
    const slice =
      truncated > 0 ? unsent.slice(unsent.length - CONFIG.maxNewLogsPerPayload) : unsent;
    return { entries: slice, nextCursor, truncated };
  }

  function readActiveDungeonSnapshot() {
    if (typeof DG === 'undefined' || !DG || DG.over) return null;
    return {
      inProgress: true,
      runId: currentRunId,
      runIndex: currentRunIndex,
      continent: (DG.c || 0) + 1,
      tier: (DG.t || 0) + 1,
      tempo: (typeof CD !== 'undefined' && CD.tn && CD.tn[DG.tempo]) || String(DG.tempo || 0),
      hintUsed: DG.hint ? 1 : 0,
      stayTimeSec: Math.round(DG.tm || 0),
      hpLeft: Math.ceil(DG.hp || 0),
      carriedPts: DG.pts || 0,
      kills: DG.kills || 0,
      ok: DG.ok || 0,
      tot: DG.tot || 0,
      fled: DG.fled || 0,
    };
  }

  function _takeEventBatch() {
    if (!eventBuffer.length) return [];
    const batch = eventBuffer.slice(0, CONFIG.maxEventsPerPayload);
    eventBuffer = eventBuffer.slice(batch.length);
    writeEventBuffer();
    return batch;
  }

  function _restoreEventBatch(events) {
    if (!Array.isArray(events) || !events.length) return;
    eventBuffer = events.concat(eventBuffer);
    writeEventBuffer();
  }

  function buildPayload(eventTrigger, runSummary, extraOverrides) {
    const sid = getSessionId();
    const pid = getPlayerId();
    const logBatch = collectUnsentLogs();
    const eventsBatch = _takeEventBatch();
    const activeSnap = getActiveTimeSnapshot();
    const batchEventId = randomToken();
    const seq = _nextSeq();
    const submissionTs = _nowIso();
    const isExitTrigger =
      eventTrigger === 'tab_hidden' ||
      eventTrigger === 'pagehide' ||
      eventTrigger === 'beforeunload' ||
      eventTrigger === 'session_ended';

    const extraData = {
      eventId: batchEventId,
      seq: seq,
      dedupeKey: pid + ':' + sid + ':' + seq + ':' + batchEventId.slice(0, 8),
      submissionTimestamp: submissionTs,
      build: CONFIG.buildVersion,
      gameVersion: CONFIG.gameVersion,
      telemetryVersion: CONFIG.telemetryVersion,
      generatorVersion:
        typeof MathgicEngine !== 'undefined' && MathgicEngine.CONFIG
          ? MathgicEngine.CONFIG.GENERATOR_VERSION
          : '1.0',
      researchGroup: CONFIG.researchGroup,
      platform: CONFIG.platform,
      participantId: pid,
      sessionStartTs: sessionStartIso,
      sessionEndTs: isExitTrigger ? submissionTs : null,
      sessionTerminationReason: isExitTrigger ? eventTrigger : null,
      clientTs: submissionTs,
      screen: typeof scr !== 'undefined' ? String(scr) : CONFIG.platform,
      pid: typeof PID !== 'undefined' && PID ? String(PID) : pid,
      researchMode: typeof RESEARCH_MODE !== 'undefined' ? !!RESEARCH_MODE : CONFIG.researchGroup === 'control',
      activeTimeSec: Math.round(activeSnap.totalActiveSec),
      activeTime: activeSnap,
      environment: getEnvironmentSnapshot(),
      sync: {
        queuedEventCount: readQueue().length + eventBuffer.length,
        failedSubmissionCount: syncStats.failedSubmissionCount,
        retryCount: syncStats.retryCount,
      },
      viewport:
        typeof innerWidth !== 'undefined' && typeof innerHeight !== 'undefined'
          ? innerWidth + 'x' + innerHeight
          : '',
      sessionKills,
      progress: readSaveSummary(),
      mathStats: readSessionMathStats(sid),
      run: runSummary || readActiveDungeonSnapshot(),
      events: eventsBatch,
      newLogs: logBatch.entries,
    };

    if (logBatch.truncated > 0) {
      extraData.truncatedLogsCount = logBatch.truncated;
    }
    if (extraOverrides && typeof extraOverrides === 'object') {
      Object.assign(extraData, extraOverrides);
    }

    const payload = {
      secret: CONFIG.secret,
      sessionId: sid,
      playerId: pid,
      eventTrigger: eventTrigger,
      timeOnPageSec: getTimeOnPageSec(),
      kills: getCurrentKills(),
      extraData: extraData,
    };

    // Keep serialized payload strictly under safe UTF-8 byte ceiling (64 KiB browser beacon/keepalive quota)
    // without silently dropping events: excess events go back into persistent eventBuffer.
    const overflowEvents = [];
    let serialized = JSON.stringify(payload);
    while (_utf8Bytes(serialized) > CONFIG.maxPayloadBytes && payload.extraData.newLogs.length > 0) {
      payload.extraData.newLogs.shift();
      payload.extraData.truncatedLogsCount = (payload.extraData.truncatedLogsCount || 0) + 1;
      serialized = JSON.stringify(payload);
    }
    while (_utf8Bytes(serialized) > CONFIG.maxPayloadBytes && payload.extraData.events.length > 1) {
      overflowEvents.unshift(payload.extraData.events.pop());
      serialized = JSON.stringify(payload);
    }
    if (overflowEvents.length) {
      _restoreEventBatch(overflowEvents);
      payload.extraData.sync.queuedEventCount = readQueue().length + eventBuffer.length;
      serialized = JSON.stringify(payload);
    }

    writeLastLogId(logBatch.nextCursor);
    return { payload, serialized, bytes: _utf8Bytes(serialized) };
  }

  /* ---------- Persistent Offline Queue & Transport ---------- */
  function readQueue() {
    try {
      const raw = _lsGet(CONFIG.queueKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function writeQueue(queue) {
    const trimmed =
      queue.length > CONFIG.maxQueueSize
        ? queue.slice(queue.length - CONFIG.maxQueueSize)
        : queue;
    if (trimmed.length === 0) {
      _lsRemove(CONFIG.queueKey);
    } else {
      _lsSet(CONFIG.queueKey, JSON.stringify(trimmed));
    }
  }

  function readExitBackup() {
    try {
      const raw = _lsGet(CONFIG.exitBackupKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_e) {
      return null;
    }
  }

  function writeExitBackup(payload) {
    if (!payload) {
      _lsRemove(CONFIG.exitBackupKey);
      return;
    }
    try {
      const copy = JSON.parse(JSON.stringify(payload));
      if (!copy.extraData || typeof copy.extraData !== 'object') copy.extraData = {};
      copy.extraData.originalTrigger = copy.extraData.originalTrigger || copy.eventTrigger || 'tab_hidden';
      copy.extraData.exitBackupSavedAt = _nowIso();
      _lsSet(CONFIG.exitBackupKey, JSON.stringify(copy));
    } catch (_e) {}
  }

  function enqueuePayload(payload, failureReason) {
    const queue = readQueue();
    const copy = JSON.parse(JSON.stringify(payload));
    if (!copy.extraData || typeof copy.extraData !== 'object') copy.extraData = {};
    if (!copy.extraData.originalTrigger) copy.extraData.originalTrigger = copy.eventTrigger;
    if (!copy.extraData.queuedAt) copy.extraData.queuedAt = _nowIso();
    queue.push(copy);
    writeQueue(queue);
    if (failureReason) {
      _recordAttempt(false, copy.eventTrigger, 'offline_queue', failureReason, _utf8Bytes(JSON.stringify(copy)));
      emit('telemetry_sync_failed', {
        reason: String(failureReason).slice(0, 160),
        queuedEventCount: queue.length + eventBuffer.length,
        failedSubmissionCount: syncStats.failedSubmissionCount,
      });
    }
    return queue.length;
  }

  function isOnline() {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  }

  function postViaFetch(serialized, opts) {
    if (typeof fetch !== 'function') {
      return Promise.reject(new Error('fetch unavailable'));
    }
    const o = opts || {};
    const bytes = _utf8Bytes(serialized);
    const useKeepalive = o.keepalive !== false && bytes <= 58000;
    const reqInit = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: serialized,
    };
    if (useKeepalive) reqInit.keepalive = true;
    if (o.mode) reqInit.mode = o.mode;

    return fetch(CONFIG.url, reqInit)
      .then((res) => {
        if (res && res.type !== 'opaque' && res.ok === false) {
          throw new Error('HTTP ' + res.status);
        }
        const transport = o.mode === 'no-cors' || (res && res.type === 'opaque') ? 'fetch_no_cors' : 'fetch';
        _recordAttempt(true, o.trigger || 'fetch', transport, null, bytes);
        return { res, transport };
      })
      .catch((err) => {
        // Google Apps Script 302 redirects can fail CORS read in some browsers while online; retry once with no-cors.
        if (
          !o.mode &&
          CONFIG.noCorsFallback &&
          isOnline() &&
          err &&
          err.name === 'TypeError'
        ) {
          const fallbackInit = {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: serialized,
          };
          if (useKeepalive) fallbackInit.keepalive = true;
          return fetch(CONFIG.url, fallbackInit).then((res) => {
            _recordAttempt(true, o.trigger || 'fetch', 'fetch_no_cors', null, bytes);
            return { res, transport: 'fetch_no_cors' };
          });
        }
        throw err;
      });
  }

  function _tryBeacon(serialized) {
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return false;
    try {
      const body =
        typeof Blob !== 'undefined'
          ? new Blob([serialized], { type: 'text/plain' })
          : serialized;
      return !!navigator.sendBeacon(CONFIG.url, body);
    } catch (_e) {
      return false;
    }
  }

  function sendBeaconOrFetch(payload, serialized, trigger) {
    const bytes = _utf8Bytes(serialized);
    // Persist an unconfirmed recovery copy FIRST so even abrupt OS tab-kill / dropped beacon is recovered on next visit
    writeExitBackup(payload);
    if (!isOnline()) {
      enqueuePayload(payload, 'offline');
      return Promise.resolve({ queued: true, transport: 'offline_queue', bytes });
    }
    const beaconOk = _tryBeacon(serialized);
    if (beaconOk) {
      _recordAttempt(true, trigger || 'tab_hidden', 'beacon', null, bytes);
      // Also opportunistically beacon the oldest offline queued item if under combined 64 KiB budget
      try {
        const q = readQueue();
        if (q.length > 0) {
          const itemStr = JSON.stringify(
            Object.assign({}, q[0], { secret: CONFIG.secret, eventTrigger: 'offline_flush' }),
          );
          if (bytes + _utf8Bytes(itemStr) <= 58000 && _tryBeacon(itemStr)) {
            q.shift();
            writeQueue(q);
          }
        }
      } catch (_e) {}
      return Promise.resolve({ queued: false, transport: 'beacon', bytes });
    }
    // Beacon rejected/unavailable: fire keepalive no-cors fetch so cross-origin Apps Script 302 survives tab close
    return postViaFetch(serialized, { keepalive: true, mode: 'no-cors', trigger: trigger || 'tab_hidden' })
      .then((info) => ({ queued: false, transport: info.transport, bytes }))
      .catch((err) => {
        enqueuePayload(payload, (err && err.message) || 'exit_fetch_failed');
        return { queued: true, transport: 'offline_queue', bytes };
      });
  }

  function send(eventTrigger, runSummary, extraOverrides) {
    const isExit =
      eventTrigger === 'tab_hidden' ||
      eventTrigger === 'pagehide' ||
      eventTrigger === 'beforeunload';
    if (isExit) {
      _flushLocalGameSave();
      const now = Date.now();
      const hasPending =
        eventBuffer.length > 0 ||
        readQueue().length > 0 ||
        (typeof LOG !== 'undefined' &&
          Array.isArray(LOG) &&
          LOG.length > 0 &&
          (LOG[LOG.length - 1].id || 0) > lastSentLogId);
      // Only debounce rapid back-to-back unload events (e.g. visibilitychange + pagehide in same tick) if ZERO new data arrived
      if (!hasPending && now - lastHiddenSendTs < CONFIG.minHiddenGapMs) {
        return Promise.resolve({ skipped: true, reason: 'debounced_no_new_data' });
      }
      lastHiddenSendTs = now;
      emit('session_ended', {
        sessionStartTs: sessionStartIso,
        sessionEndTs: _nowIso(now),
        sessionTerminationReason: eventTrigger,
        activeTime: getActiveTimeSnapshot(),
      });
    }

    const { payload, serialized, bytes } = buildPayload(eventTrigger, runSummary, extraOverrides);

    if (isExit) {
      return sendBeaconOrFetch(payload, serialized, eventTrigger);
    }

    if (!isOnline()) {
      enqueuePayload(payload, 'offline');
      return Promise.resolve({ queued: true, transport: 'offline_queue', bytes });
    }

    return postViaFetch(serialized, { trigger: eventTrigger })
      .then((info) => {
        // Fresh confirmed HTTP push succeeded; clear older exit backup to keep localStorage tidy
        writeExitBackup(null);
        return { queued: false, transport: info.transport, eventId: payload.extraData.eventId, bytes };
      })
      .catch((err) => {
        enqueuePayload(payload, (err && err.message) || 'fetch_failed');
        return { queued: true, transport: 'offline_queue', eventId: payload.extraData.eventId, bytes };
      });
  }

  function sendRunEnd(runSummary) {
    return endRun(runSummary);
  }

  async function flushOfflineQueue() {
    const exitBak = readExitBackup();
    const existingQ = readQueue();
    if (isFlushing || !isOnline()) {
      return { flushed: 0, remaining: existingQ.length + (exitBak ? 1 : 0) };
    }
    if (!existingQ.length && !exitBak) return { flushed: 0, remaining: 0 };

    isFlushing = true;
    let flushed = 0;
    const queue = existingQ.slice();
    try {
      // Flush any unconfirmed exit snapshot from a closed/crashed prior session first (duplicates are OK by design!)
      if (exitBak && isOnline()) {
        syncStats.retryCount++;
        writeSyncStats();
        const recoveryPayload = Object.assign({}, exitBak, {
          secret: CONFIG.secret,
          eventTrigger: 'offline_flush',
          extraData: Object.assign({}, exitBak.extraData || {}, {
            originalTrigger: (exitBak.extraData && exitBak.extraData.originalTrigger) || 'tab_hidden_recovery',
            recoveredExitBackup: true,
            flushedAt: _nowIso(),
            retryCount: syncStats.retryCount,
          }),
        });
        await postViaFetch(JSON.stringify(recoveryPayload), { trigger: 'exit_recovery_flush' });
        writeExitBackup(null);
        flushed++;
      }
      while (queue.length > 0 && isOnline()) {
        const item = queue[0];
        syncStats.retryCount++;
        writeSyncStats();
        const flushPayload = Object.assign({}, item, {
          secret: CONFIG.secret,
          eventTrigger: 'offline_flush',
          extraData: Object.assign({}, item.extraData || {}, {
            flushedAt: _nowIso(),
            retryCount: syncStats.retryCount,
          }),
        });
        await postViaFetch(JSON.stringify(flushPayload), { trigger: 'offline_flush' });
        queue.shift();
        flushed++;
        writeQueue(queue);
      }
    } catch (err) {
      _recordAttempt(false, 'offline_flush', 'fetch', (err && err.message) || 'flush_failed', 0);
      writeQueue(queue);
    } finally {
      isFlushing = false;
    }
    return { flushed, remaining: queue.length + (readExitBackup() ? 1 : 0) };
  }

  async function forceSyncNow(reason) {
    _flushLocalGameSave();
    const fl = await flushOfflineQueue();
    const res = await send(reason || 'manual_sync');
    return {
      ok: !!(res && !res.queued && !res.skipped),
      queued: !!(res && res.queued),
      transport: (res && res.transport) || 'none',
      bytes: (res && res.bytes) || 0,
      flushed: fl.flushed,
      remaining: readQueue().length + (readExitBackup() ? 1 : 0),
      error: syncStats.lastError || null,
    };
  }

  function clearLocalTelemetry() {
    eventBuffer = [];
    lastSentLogId = 0;
    payloadSeq = 0;
    if (autoFlushTimer) {
      clearTimeout(autoFlushTimer);
      autoFlushTimer = null;
    }
    syncStats = {
      totalSentCount: 0,
      failedSubmissionCount: 0,
      retryCount: 0,
      lastSuccessTs: null,
      lastFailureTs: null,
      lastAttemptTs: null,
      lastTransport: null,
      lastTrigger: null,
      lastError: null,
      recentAttempts: [],
    };
    [
      CONFIG.queueKey,
      CONFIG.exitBackupKey,
      CONFIG.eventBufKey,
      CONFIG.syncStatsKey,
      CONFIG.runCounterKey,
      CONFIG.lastLogIdKey,
      CONFIG.seqKey,
      CONFIG.playerIdKey,
    ].forEach(_lsRemove);
  }

  function configure(opts) {
    if (!opts || typeof opts !== 'object') return CONFIG;
    Object.keys(opts).forEach((k) => {
      if (opts[k] !== undefined) CONFIG[k] = opts[k];
    });
    const urlGroup = _detectGroupFromUrl();
    if (urlGroup) CONFIG.researchGroup = urlGroup;
    return CONFIG;
  }

  function markSessionStarted(extra) {
    if (sessionStartedSent) return;
    sessionStartedSent = true;
    emit('session_started', Object.assign({
      sessionStartTs: sessionStartIso,
      environment: getEnvironmentSnapshot(),
    }, extra || {}));
  }

  function bindLifecycleListeners() {
    const urlGroup = _detectGroupFromUrl();
    if (urlGroup) CONFIG.researchGroup = urlGroup;

    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        const hiddenNow = document.visibilityState === 'hidden';
        handleVisibilityChange(hiddenNow);
        if (hiddenNow) {
          send('tab_hidden');
        } else {
          // Returned to tab: clear/confirm any queued or unconfirmed exit backup over confirmed fetch
          flushOfflineQueue();
        }
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'input', 'change', 'scroll'].forEach(
        (evt) => {
          window.addEventListener(evt, function () { recordActivity(); }, { passive: true });
        },
      );
      window.addEventListener('pagehide', function () {
        handleVisibilityChange(true);
        send('pagehide');
      });
      window.addEventListener('beforeunload', function () {
        handleVisibilityChange(true);
        send('beforeunload');
      });
      window.addEventListener('online', function () {
        flushOfflineQueue();
      });
      window.addEventListener('load', function () {
        markSessionStarted();
        flushOfflineQueue();
      });
      window.addEventListener('error', function (ev) {
        recordError('runtime_error', {
          message: ev && ev.message ? ev.message : 'window_error',
          source: ev && ev.filename ? ev.filename + ':' + ev.lineno : '',
        });
      });
      window.addEventListener('unhandledrejection', function (ev) {
        const r = ev && ev.reason;
        recordError('unhandled_rejection', {
          message: (r && r.message) || String(r || 'promise_rejection'),
        });
      });
      if (typeof window.setInterval === 'function') {
        window.setInterval(function () {
          tickActivity();
        }, CONFIG.activityTickMs);
        window.setInterval(function () {
          if (!isOnline() || isHidden) return;
          const unsentLogs =
            typeof LOG !== 'undefined' &&
            Array.isArray(LOG) &&
            LOG.length > 0 &&
            (LOG[LOG.length - 1].id || 0) > lastSentLogId;
          const activeDelta = activeTimeMs / 1000 - lastSuccessfulActiveSec;
          if (readQueue().length > 0 || readExitBackup()) {
            flushOfflineQueue();
          }
          if (eventBuffer.length > 0 || unsentLogs || activeDelta >= 30) {
            _flushLocalGameSave();
            send('periodic_checkpoint');
          }
        }, CONFIG.periodicFlushMs);
      }
      if (typeof document !== 'undefined' && document.readyState === 'complete') {
        markSessionStarted();
        flushOfflineQueue();
      }
    }
  }

  bindLifecycleListeners();

  const Telemetry = {
    CONFIG,
    TELEMETRY_URL,
    TELEMETRY_SECRET,
    configure,
    markSessionStarted,
    getSessionId,
    getPlayerId,
    setParticipantId,
    getTimeOnPageSec,
    getActiveTimeSec,
    getActiveTimeSnapshot,
    getEnvironmentSnapshot,
    recordActivity,
    tickActivity,
    setActivity,
    handleVisibilityChange,
    emit,
    startRun,
    endRun,
    recordKill,
    recordQuestionPresented,
    recordQuestionAnswered,
    recordQuestionTimedOut,
    recordQuestionAbandoned,
    recordHintUsed,
    recordExplanationOpened,
    recordReviewOpened,
    recordReviewItemViewed,
    recordReviewClosed,
    recordEncounterStarted,
    recordEncounterCompleted,
    recordEncounterFled,
    recordPlayerDied,
    recordItemCollected,
    recordUpgradeAcquired,
    recordExtractionCompleted,
    recordError,
    buildPayload,
    send,
    sendRunEnd,
    flushOfflineQueue,
    forceSyncNow,
    clearLocalTelemetry,
    getQueue: readQueue,
    getExitBackup: readExitBackup,
    getBufferedEvents: function () { return eventBuffer.slice(); },
    getSyncStats: function () {
      return Object.assign({}, syncStats, {
        online: isOnline(),
        queuedPayloads: readQueue().length,
        hasExitBackup: !!readExitBackup(),
        bufferedEvents: eventBuffer.length,
        seq: payloadSeq,
      });
    },
    getDiagnostics: function () {
      return Object.assign({}, this.getSyncStats(), {
        playerId: getPlayerId(),
        sessionId: getSessionId(),
        endpointHost: String(CONFIG.url || '').split('/')[2] || '',
        maxPayloadBytes: CONFIG.maxPayloadBytes,
      });
    },
  };

  if (typeof window !== 'undefined') window.Telemetry = Telemetry;
  if (typeof globalThis !== 'undefined') globalThis.Telemetry = Telemetry;
  if (typeof module !== 'undefined' && module.exports) module.exports = Telemetry;
})(typeof globalThis !== 'undefined' ? globalThis : window);
