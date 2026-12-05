// updateJS/51_event_log.js
// P0.2 & P6.2: Research Event Log, Active-Time Tracker, and Weekly Export Prompt

(function () {
  const STORAGE_KEY = 'mathgic_event_log';
  const EXPORT_TS_KEY = 'mathgic_last_export_ts';
  const MAX_EVENTS = 20000;
  const IDLE_THRESHOLD_MS = 60000; // 60 seconds idle cutoff

  const REQUIRED_PAYLOAD = {
    session_start: ['build', 'preset', 'flags'],
    session_end: ['wall_min', 'active_min'],
    answer: ['tier', 'correct', 'ms', 'hint_used'],
    dungeon_end: ['outcome', 'score', 'minutes'],
    quest_done: ['quest_id', 'reward'],
    shrine_event: ['type', 'outcome'],
    riddle_chest: ['type', 'outcome'],
    kill_streak: ['length'],
    rematch: ['accepted'],
    board_view: ['ghost_rank', 'personal_rank'],
    title_earned: ['title_id'],
    streak_update: ['days', 'grace_used'],
    cutscene_skipped: ['scene_id', 'seconds_watched'],
    clock_jump: ['diff_ms'],
  };

  // Activity & memory cache state
  let sessionStartTs = Date.now();
  let lastActiveTickTs = sessionStartTs;
  let lastInputTs = sessionStartTs;
  let activeTimeMs = 0;
  let eventsCache = null;

  function recordActivity() {
    lastInputTs = Date.now();
  }

  // Hook activity listeners if in browser environment
  if (typeof window !== 'undefined' && window.addEventListener) {
    ['keydown', 'pointerdown', 'mousedown', 'touchstart'].forEach((evt) => {
      window.addEventListener(evt, recordActivity, { passive: true });
    });
  }

  function tickActivity(now) {
    const t = now || Date.now();
    const delta = t - lastActiveTickTs;
    if (delta > 0 && t - lastInputTs <= IDLE_THRESHOLD_MS) {
      activeTimeMs += delta;
    }
    lastActiveTickTs = t;
  }

  function getActiveMinutes() {
    tickActivity();
    return +(activeTimeMs / 60000).toFixed(2);
  }

  function getWallMinutes() {
    return +((Date.now() - sessionStartTs) / 60000).toFixed(2);
  }

  function resetCache() {
    eventsCache = null;
  }

  function getStoredEvents() {
    try {
      if (typeof localStorage === 'undefined') return eventsCache || [];
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        eventsCache = [];
        return eventsCache;
      }
      if (eventsCache !== null) return eventsCache;
      eventsCache = JSON.parse(raw) || [];
      return eventsCache;
    } catch (e) {
      eventsCache = [];
      return eventsCache;
    }
  }

  function saveStoredEvents(events) {
    eventsCache = events;
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
    } catch (e) {}
  }

  function logEvent(type, data) {
    tickActivity();
    const events = getStoredEvents();

    const required = REQUIRED_PAYLOAD[type];
    if (required) {
      for (const field of required) {
        if (!(field in data)) {
          throw new Error(`Event '${type}' missing required payload field: '${field}'`);
        }
      }
    }

    const pid = typeof PID !== 'undefined' && PID ? PID : 'ANON';
    const sid = typeof SID !== 'undefined' && SID ? SID : 'SESSION';

    const evt = Object.assign(
      {
        id: events.length + 1,
        ts: new Date().toISOString(),
        pid: pid,
        session_id: sid,
        type: type,
      },
      data,
    );

    events.push(evt);

    // Enforce 20,000 event cap
    if (events.length > MAX_EVENTS) {
      const overage = events.length - MAX_EVENTS;
      events.splice(0, overage);
    }

    saveStoredEvents(events);
    return evt;
  }

  function exportEventLogJson() {
    const events = getStoredEvents();
    const preset = 'core';
    const flags = {};

    markExported();

    return JSON.stringify(
      {
        build: 'v4.0-core',
        export_ts: new Date().toISOString(),
        preset: preset,
        flags: flags,
        event_count: events.length,
        events: events,
      },
      null,
      2,
    );
  }

  function markExported() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(EXPORT_TS_KEY, String(Date.now()));
      }
    } catch (e) {}
  }

  function isWeeklyExportReminderDue(mockNow) {
    try {
      if (typeof localStorage === 'undefined') return false;
      const val = localStorage.getItem(EXPORT_TS_KEY);
      if (!val) return false; // First week hasn't completed export yet
      const lastTs = parseInt(val, 10);
      const now = mockNow || Date.now();
      return now - lastTs >= 7 * 86400000;
    } catch (e) {
      return false;
    }
  }

  const EventLogger = {
    logEvent,
    recordActivity,
    tickActivity,
    getActiveMinutes,
    getWallMinutes,
    getStoredEvents,
    resetCache,
    exportEventLogJson,
    markExported,
    isWeeklyExportReminderDue,
    MAX_EVENTS,
  };

  if (typeof window !== 'undefined') {
    window.EventLogger = EventLogger;
    window.logEvent = logEvent;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.EventLogger = EventLogger;
    globalThis.logEvent = logEvent;
  }
})();
