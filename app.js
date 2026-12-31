(() => {
  const DATA = window.MOMENTUM_DATA;
  const STORAGE_KEY = 'momentum_fitness_state_v1';

  // ---------- Date Utilities ----------
  function toIsoDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function parseIsoDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(iso, delta) {
    const d = parseIsoDate(iso);
    d.setDate(d.getDate() + delta);
    return toIsoDate(d);
  }

  // Monday = 0 .. Sunday = 6
  function getDayIndex(iso) {
    const jsDay = parseIsoDate(iso).getDay();
    return (jsDay + 6) % 7;
  }

  function getMondayOfWeek(iso) {
    return addDays(iso, -getDayIndex(iso));
  }

  function formatPrettyDate(iso) {
    const d = parseIsoDate(iso);
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function daysBetween(isoA, isoB) {
    const a = parseIsoDate(isoA);
    const b = parseIsoDate(isoB);
    return Math.floor((b - a) / 86400000);
  }

  // ---------- State Management ----------
  const todayIso = toIsoDate(new Date());

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          profile: { ...DATA.DEFAULT_PROFILE, ...(parsed.profile || {}) },
          logs: parsed.logs || {},
          variantPrefs: parsed.variantPrefs || {},
          dayOverrides: parsed.dayOverrides || {},
          weights: Array.isArray(parsed.weights) && parsed.weights.length
            ? parsed.weights
            : [{ date: todayIso, kg: (parsed.profile && parsed.profile.weightKg) || 97.1 }],
          lipids: Array.isArray(parsed.lipids) ? parsed.lipids : []
        };
      }
    } catch (e) {
      console.warn('Could not load saved state:', e);
    }
    return {
      profile: { ...DATA.DEFAULT_PROFILE, startDate: todayIso },
      logs: {},
      variantPrefs: {},
      dayOverrides: {},
      weights: [{ date: todayIso, kg: DATA.DEFAULT_PROFILE.weightKg }],
      lipids: []
    };
  }

  let state = loadState();
  let activeTab = 'today';
  let selectedDate = todayIso;
  let calendarMonth = new Date(parseIsoDate(todayIso).getFullYear(), parseIsoDate(todayIso).getMonth(), 1);

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Could not save state:', e);
    }
  }

  // Program week number (1..4 cycling smoothly)
  function getProgramWeekForDate(iso) {
    const diff = daysBetween(state.profile.startDate || todayIso, iso);
    if (diff < 0) return 1;
    return (Math.floor(diff / 7) % 4) + 1;
  }

  function getTemplateIndexForDate(iso) {
    if (typeof state.dayOverrides[iso] === 'number') {
      return state.dayOverrides[iso];
    }
    return getDayIndex(iso);
  }

  function getWorkoutForDate(iso) {
    const tplIdx = getTemplateIndexForDate(iso);
    const tpl = DATA.WEEKLY_TEMPLATE[tplIdx];
    const log = state.logs[iso] || {};
    const weekNum = getProgramWeekForDate(iso);
    const preferredVariant = log.variantKey || state.variantPrefs[tplIdx] || Object.keys(tpl.variants)[0];
    return DATA.resolveWorkout(tpl, preferredVariant, weekNum, state.profile.poolLengthM || 27);
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  // ---------- Rest / Session Timer ----------
  const timerState = {
    active: false,
    mode: 'countdown', // 'countdown' | 'stopwatch'
    seconds: 0,
    running: false,
    label: 'Rest Timer',
    intervalId: null
  };

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } catch (_) {}
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function renderTimerBar() {
    const bar = document.getElementById('timer-bar');
    if (!timerState.active) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    document.getElementById('timer-label').textContent = timerState.label;
    document.getElementById('timer-display').textContent = formatTime(timerState.seconds);
    document.getElementById('timer-toggle').textContent = timerState.running ? 'Pause' : 'Resume';
    document.getElementById('timer-add').style.display = timerState.mode === 'countdown' ? 'inline-block' : 'none';
  }

  function startCountdown(seconds, label = 'Rest Timer') {
    clearInterval(timerState.intervalId);
    timerState.active = true;
    timerState.mode = 'countdown';
    timerState.seconds = seconds;
    timerState.running = true;
    timerState.label = label;
    renderTimerBar();
    timerState.intervalId = setInterval(() => {
      if (!timerState.running) return;
      timerState.seconds -= 1;
      if (timerState.seconds <= 0) {
        timerState.seconds = 0;
        timerState.running = false;
        clearInterval(timerState.intervalId);
        beep();
        showToast(`${timerState.label} finished!`);
      }
      renderTimerBar();
    }, 1000);
  }

  function startStopwatch(label = 'Workout Timer') {
    clearInterval(timerState.intervalId);
    timerState.active = true;
    timerState.mode = 'stopwatch';
    timerState.seconds = 0;
    timerState.running = true;
    timerState.label = label;
    renderTimerBar();
    timerState.intervalId = setInterval(() => {
      if (!timerState.running) return;
      timerState.seconds += 1;
      renderTimerBar();
    }, 1000);
  }

  document.getElementById('timer-toggle').addEventListener('click', () => {
    timerState.running = !timerState.running;
    if (timerState.running && !timerState.intervalId) {
      if (timerState.mode === 'countdown') startCountdown(timerState.seconds, timerState.label);
      else startStopwatch(timerState.label);
    }
    renderTimerBar();
  });

  document.getElementById('timer-add').addEventListener('click', () => {
    timerState.seconds += 15;
    renderTimerBar();
  });

  document.getElementById('timer-close').addEventListener('click', () => {
    clearInterval(timerState.intervalId);
    timerState.intervalId = null;
    timerState.active = false;
    timerState.running = false;
    renderTimerBar();
  });

  // ---------- Modal Helpers ----------
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalSheet = document.getElementById('modal-sheet');

  function openModal(html) {
    modalSheet.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
    modalSheet.innerHTML = '';
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  // ---------- Header Update ----------
  function updateHeader() {
    const currentWeek = getProgramWeekForDate(todayIso);
    const phase = DATA.WEEK_PHASES[currentWeek - 1];
    document.getElementById('phase-pill').textContent = `Week ${currentWeek} of 4`;
    document.getElementById('header-subtitle').textContent = phase.tagline;
  }

  // ---------- TAB 1: TODAY ----------
  function renderToday() {
    const container = document.getElementById('today-container');
    const workout = getWorkoutForDate(selectedDate);
    const log = state.logs[selectedDate] || { checked: [] };
    const checkedSet = new Set(log.checked || []);
    const zones = DATA.calculateHrZones(state.profile);
    const isToday = selectedDate === todayIso;

    let hrRangeText = `${zones.z2[0]}–${zones.z2[1]} bpm (Zone 2)`;
    if (workout.targetZone === 'z1') hrRangeText = `Under ${zones.z1[1]} bpm (Easy)`;
    if (workout.targetZone === 'z1-z2') hrRangeText = `${zones.z1[0]}–${zones.z2[1]} bpm (Moderate)`;

    const variantKeys = Object.keys(workout.variants);
    const chipsHtml = variantKeys.map((k) => {
      const v = workout.variants[k];
      const active = k === workout.variantKey ? 'active' : '';
      const minClass = k === 'minimal' ? 'chip-minimal' : '';
      return `<button class="chip ${active} ${minClass}" data-variant="${k}">${v.label}</button>`;
    }).join('');

    const exercisesHtml = workout.exercises.map((ex, idx) => {
      const isDone = checkedSet.has(idx);
      const restBtn = ex.restSec > 0
        ? `<button class="rest-btn" data-rest="${ex.restSec}" data-ex="${ex.name}">⏱ Rest ${ex.restSec}s</button>`
        : '';
      return `
        <div class="exercise-item ${isDone ? 'done' : ''}">
          <button class="exercise-check" data-check="${idx}" aria-label="Mark ${ex.name} done">${isDone ? '✓' : ''}</button>
          <div class="exercise-body">
            <div class="exercise-title">${ex.name}</div>
            <div class="exercise-meta">
              <span class="pill pill-slate">${ex.sets > 1 ? `${ex.sets} sets × ` : ''}${ex.reps}</span>
              ${restBtn}
            </div>
            <p class="exercise-cue">${ex.cue}</p>
          </div>
        </div>
      `;
    }).join('');

    const poolLen = state.profile.poolLengthM || 27;
    const swimLaps = typeof log.swimLaps === 'number' ? log.swimLaps : workout.totalSwimLaps;
    const swimHtml = workout.isSwim ? `
      <div class="swim-box">
        <div class="section-title" style="margin-bottom:4px;">
          <span>🏊 ${poolLen}m Pool Lap Counter</span>
          <span class="pill pill-sky">${swimLaps * poolLen} m total</span>
        </div>
        <p class="muted small" style="margin:0;">On Garmin Venu 2: Pool Swim → Settings → Pool Size → Custom → <strong>${poolLen}m</strong>.</p>
        <div class="swim-controls">
          <span class="small muted">Laps completed:</span>
          <div class="stepper">
            <button id="swim-minus" aria-label="Decrease laps">−</button>
            <span>${swimLaps} laps</span>
            <button id="swim-plus" aria-label="Increase laps">+</button>
          </div>
        </div>
      </div>
    ` : '';

    const completedBanner = log.completed ? `
      <div class="card" style="border-color: rgba(16,185,129,0.5); background: rgba(16,185,129,0.1);">
        <div class="section-title" style="margin-bottom:4px;">
          <span>✅ Session Completed</span>
          <span class="pill pill-emerald">${log.durationMin || workout.estMinutes} min</span>
        </div>
        <p class="muted small" style="margin:0 0 8px;">
          Mood: <strong>${log.mood || '—'}/5</strong> · Energy: <strong>${log.energy || '—'}/5</strong>
          ${log.avgHr ? ` · Avg HR: <strong>${log.avgHr} bpm</strong>` : ''}
          ${log.shoulder ? ` · Shoulder: <strong>${log.shoulder}</strong>` : ''}
        </p>
        <div class="btn-row" style="margin-top:6px;">
          <button id="btn-edit-log" class="btn btn-secondary" style="padding:10px;">Edit Check-In</button>
          <button id="btn-undo-log" class="btn btn-secondary" style="padding:10px;">Undo</button>
        </div>
      </div>
    ` : `
      <div class="btn-row">
        <button id="btn-start-stopwatch" class="btn btn-secondary" style="flex:0.85;">⏱ Timer</button>
        <button id="btn-complete-workout" class="btn btn-primary" style="flex:1.4;">Complete & Check-In</button>
      </div>
    `;

    container.innerHTML = `
      <div class="date-strip">
        <button class="date-nav-btn" id="day-prev" aria-label="Previous day">‹</button>
        <div class="date-label">
          <strong>${isToday ? 'Today' : formatPrettyDate(selectedDate)}</strong>
          <span>${isToday ? formatPrettyDate(selectedDate) : selectedDate} · ${workout.phase.name}</span>
        </div>
        <button class="date-nav-btn" id="day-next" aria-label="Next day">›</button>
      </div>

      ${!isToday ? `<button id="btn-jump-today" class="chip" style="margin-bottom:10px;">↩ Back to Today</button>` : ''}

      <div class="card card-highlight">
        <div class="section-title" style="margin-bottom:6px;">
          <span>${workout.title}</span>
          <span class="pill pill-emerald">~${workout.estMinutes} min</span>
        </div>
        <p class="muted small" style="margin:0;">${workout.benefit}</p>

        <div class="garmin-banner">
          <div>
            <strong>⌚ Garmin Venu 2: ${workout.garminProfile}</strong>
            <span>Glance at wrist — no manual file syncing needed</span>
          </div>
          <div class="hr-badge">
            <strong>${hrRangeText}</strong>
            <span>Target HR</span>
          </div>
        </div>

        <div class="small muted" style="margin-top:8px;">Switch location or energy level:</div>
        <div class="chip-row">${chipsHtml}</div>

        ${swimHtml}

        <div class="exercise-list">${exercisesHtml}</div>

        <div class="safety-callout">
          <strong>Shoulder rule:</strong> Zero overhead pressing. If any move feels pinchy in your shoulder, shorten the range or skip it — pain-free reps only.
        </div>

        ${completedBanner}
      </div>
    `;

    // Wire events
    document.getElementById('day-prev').addEventListener('click', () => {
      selectedDate = addDays(selectedDate, -1);
      renderToday();
    });
    document.getElementById('day-next').addEventListener('click', () => {
      selectedDate = addDays(selectedDate, 1);
      renderToday();
    });
    const jumpBtn = document.getElementById('btn-jump-today');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        selectedDate = todayIso;
        renderToday();
      });
    }

    container.querySelectorAll('[data-variant]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vKey = btn.getAttribute('data-variant');
        const tplIdx = getTemplateIndexForDate(selectedDate);
        if (vKey !== 'minimal') state.variantPrefs[tplIdx] = vKey;
        state.logs[selectedDate] = { ...(state.logs[selectedDate] || {}), variantKey: vKey, checked: [] };
        saveState();
        renderToday();
      });
    });

    container.querySelectorAll('[data-check]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-check'));
        const entry = state.logs[selectedDate] || { checked: [] };
        const set = new Set(entry.checked || []);
        if (set.has(idx)) set.delete(idx);
        else set.add(idx);
        state.logs[selectedDate] = { ...entry, variantKey: workout.variantKey, checked: Array.from(set) };
        saveState();
        renderToday();
      });
    });

    container.querySelectorAll('[data-rest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = Number(btn.getAttribute('data-rest'));
        startCountdown(sec, `Rest (${sec}s)`);
      });
    });

    if (workout.isSwim) {
      document.getElementById('swim-minus').addEventListener('click', () => {
        const next = Math.max(2, swimLaps - 2);
        state.logs[selectedDate] = { ...(state.logs[selectedDate] || {}), variantKey: workout.variantKey, swimLaps: next };
        saveState();
        renderToday();
      });
      document.getElementById('swim-plus').addEventListener('click', () => {
        const next = swimLaps + 2;
        state.logs[selectedDate] = { ...(state.logs[selectedDate] || {}), variantKey: workout.variantKey, swimLaps: next };
        saveState();
        renderToday();
      });
    }

    const swBtn = document.getElementById('btn-start-stopwatch');
    if (swBtn) {
      swBtn.addEventListener('click', () => startStopwatch(workout.shortTitle));
    }
    const compBtn = document.getElementById('btn-complete-workout');
    if (compBtn) {
      compBtn.addEventListener('click', () => openCheckInModal(selectedDate, workout));
    }
    const editBtn = document.getElementById('btn-edit-log');
    if (editBtn) {
      editBtn.addEventListener('click', () => openCheckInModal(selectedDate, workout));
    }
    const undoBtn = document.getElementById('btn-undo-log');
    if (undoBtn) {
      undoBtn.addEventListener('click', () => {
        if (state.logs[selectedDate]) {
          state.logs[selectedDate].completed = false;
          saveState();
          renderAll();
          showToast('Completion undone.');
        }
      });
    }
  }

  // ---------- Check-In Modal ----------
  function openCheckInModal(iso, workout) {
    const existing = state.logs[iso] || {};
    let mood = existing.mood || 4;
    let energy = existing.energy || 4;
    let shoulder = existing.shoulder || 'Pain-free';
    const defaultMin = existing.durationMin || (timerState.mode === 'stopwatch' && timerState.seconds >= 60 ? Math.round(timerState.seconds / 60) : workout.estMinutes);

    const renderModal = () => {
      openModal(`
        <div class="modal-header">
          <h2>Quick Post-Workout Check-In</h2>
          <button class="close-btn" id="m-close">✕</button>
        </div>
        <p class="muted small" style="margin-top:0;">${formatPrettyDate(iso)} · ${workout.title} (${workout.variantLabel})</p>

        <div class="field">
          <label>Mood after moving (1 = Low, 5 = Great)</label>
          <div class="rating-row" data-group="mood">
            ${[1,2,3,4,5].map((n) => `<button type="button" class="rating-btn ${mood===n?'selected':''}" data-val="${n}">${n}</button>`).join('')}
          </div>
        </div>

        <div class="field">
          <label>Energy level (1 = Drained, 5 = Energized)</label>
          <div class="rating-row" data-group="energy">
            ${[1,2,3,4,5].map((n) => `<button type="button" class="rating-btn ${energy===n?'selected':''}" data-val="${n}">${n}</button>`).join('')}
          </div>
        </div>

        <div class="field">
          <label>Shoulder feel today</label>
          <div class="chip-row" style="margin-top:2px;" data-group="shoulder">
            ${['Pain-free', 'Mild stiffness', 'Tweaky'].map((s) => `<button type="button" class="chip ${shoulder===s?'active':''}" data-val="${s}">${s}</button>`).join('')}
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label>Duration (min)</label>
            <input type="number" id="m-duration" value="${defaultMin}" min="1" max="240" />
          </div>
          <div class="field">
            <label>Garmin Avg HR (optional)</label>
            <input type="number" id="m-hr" value="${existing.avgHr || ''}" placeholder="e.g. 132" min="60" max="210" />
          </div>
        </div>

        <div class="field">
          <label>Quick note (optional)</label>
          <input type="text" id="m-note" value="${(existing.note || '').replace(/"/g, '&quot;')}" placeholder="e.g. Listened to podcast, felt easy" />
        </div>

        <button id="m-save" class="btn btn-primary">Save Workout</button>
      `);

      document.getElementById('m-close').addEventListener('click', closeModal);
      modalSheet.querySelectorAll('[data-group="mood"] button').forEach((b) => {
        b.addEventListener('click', () => { mood = Number(b.dataset.val); renderModal(); });
      });
      modalSheet.querySelectorAll('[data-group="energy"] button').forEach((b) => {
        b.addEventListener('click', () => { energy = Number(b.dataset.val); renderModal(); });
      });
      modalSheet.querySelectorAll('[data-group="shoulder"] button').forEach((b) => {
        b.addEventListener('click', () => { shoulder = b.dataset.val; renderModal(); });
      });

      document.getElementById('m-save').addEventListener('click', () => {
        const dur = Number(document.getElementById('m-duration').value) || workout.estMinutes;
        const avgHrVal = document.getElementById('m-hr').value.trim();
        const note = document.getElementById('m-note').value.trim();
        state.logs[iso] = {
          ...(state.logs[iso] || {}),
          completed: true,
          variantKey: workout.variantKey,
          type: workout.type,
          durationMin: dur,
          mood,
          energy,
          shoulder,
          avgHr: avgHrVal ? Number(avgHrVal) : null,
          note
        };
        saveState();
        closeModal();
        renderAll();
        showToast('Nice work! Session logged.');
      });
    };

    renderModal();
  }

  // ---------- 5-Min Shoulder Prehab Modal ----------
  document.getElementById('btn-prehab-quick').addEventListener('click', () => {
    const p = DATA.SHOULDER_PREHAB;
    openModal(`
      <div class="modal-header">
        <h2>🩹 ${p.title}</h2>
        <button class="close-btn" id="p-close">✕</button>
      </div>
      <p class="muted small" style="margin-top:0;">${p.subtitle} · Equipment: ${p.equipment.join(', ')}</p>
      <div class="safety-callout" style="margin-bottom:12px;">${p.safetyNote}</div>
      <div class="exercise-list">
        ${p.exercises.map((ex) => `
          <div class="exercise-item">
            <div class="exercise-body">
              <div class="exercise-title">${ex.name}</div>
              <div class="exercise-meta">
                <span class="pill pill-amber">${ex.sets} × ${ex.reps}</span>
                <button class="rest-btn" data-prest="${ex.restSec}">⏱ Rest ${ex.restSec}s</button>
              </div>
              <p class="exercise-cue">${ex.cue}</p>
            </div>
          </div>
        `).join('')}
      </div>
      <p class="muted small" style="margin-top:12px;">Tip: Do this 3–4×/week with a light resistance band. Because the injury is 6 years old, consider a 1-time physical therapy check if overhead movement stays pinchy.</p>
    `);
    document.getElementById('p-close').addEventListener('click', closeModal);
    modalSheet.querySelectorAll('[data-prest]').forEach((b) => {
      b.addEventListener('click', () => {
        closeModal();
        startCountdown(Number(b.dataset.prest), 'Shoulder Prehab Rest');
      });
    });
  });

  // ---------- TAB 2: WEEK ----------
  function renderWeek() {
    const container = document.getElementById('week-container');
    const mondayIso = getMondayOfWeek(selectedDate);
    const weekNum = getProgramWeekForDate(mondayIso);
    const phase = DATA.WEEK_PHASES[weekNum - 1];

    const days = Array.from({ length: 7 }, (_, i) => {
      const iso = addDays(mondayIso, i);
      const w = getWorkoutForDate(iso);
      const log = state.logs[iso] || {};
      return { iso, w, log };
    });

    const activeDays = days.filter((d) => d.w.type !== 'recovery');
    const activeDone = activeDays.filter((d) => d.log.completed).length;
    const pct = Math.round((activeDone / Math.max(1, activeDays.length)) * 100);

    const rowsHtml = days.map(({ iso, w, log }) => {
      const isToday = iso === todayIso;
      const dObj = parseIsoDate(iso);
      const pillClass = w.type === 'strength' ? 'pill-emerald'
        : w.type === 'cardio' ? 'pill-sky'
        : w.type === 'outdoor' ? 'pill-amber' : 'pill-slate';

      return `
        <div class="week-row ${isToday ? 'is-today' : ''} ${log.completed ? 'is-done' : ''}" data-open-date="${iso}">
          <div class="week-day-badge">
            <span>${dObj.toLocaleDateString(undefined, { weekday: 'short' })}</span>
            <strong>${dObj.getDate()}</strong>
          </div>
          <div class="week-info">
            <strong>${w.shortTitle} ${log.completed ? '✓' : ''}</strong>
            <span class="muted small">${w.variantLabel} · ~${w.estMinutes} min</span>
          </div>
          <span class="pill ${pillClass}">${w.type}</span>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="card card-highlight">
        <div class="section-title">
          <span>${phase.name}</span>
          <span class="pill pill-emerald">${activeDone}/${activeDays.length} active</span>
        </div>
        <p class="muted small" style="margin:0;">${phase.intensityNote}</p>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="btn-row" style="margin-top:12px;">
          <button id="wk-prev" class="btn btn-secondary" style="padding:9px;">‹ Prev Week</button>
          <button id="wk-this" class="btn btn-secondary" style="padding:9px;">This Week</button>
          <button id="wk-next" class="btn btn-secondary" style="padding:9px;">Next Week ›</button>
        </div>
      </div>

      <div class="card">
        <div class="section-title">
          <span>Weekly Schedule</span>
          <button id="btn-swap-day" class="rest-btn">⇄ Swap a Day</button>
        </div>
        <p class="muted small" style="margin:0 0 10px;">Tap any day to open or log that workout.</p>
        ${rowsHtml}
      </div>
    `;

    document.getElementById('wk-prev').addEventListener('click', () => {
      selectedDate = addDays(mondayIso, -7);
      renderWeek();
    });
    document.getElementById('wk-this').addEventListener('click', () => {
      selectedDate = todayIso;
      renderWeek();
    });
    document.getElementById('wk-next').addEventListener('click', () => {
      selectedDate = addDays(mondayIso, 7);
      renderWeek();
    });

    container.querySelectorAll('[data-open-date]').forEach((row) => {
      row.addEventListener('click', () => {
        selectedDate = row.getAttribute('data-open-date');
        switchTab('today');
      });
    });

    document.getElementById('btn-swap-day').addEventListener('click', () => {
      openSwapModal(days);
    });
  }

  function openSwapModal(days) {
    openModal(`
      <div class="modal-header">
        <h2>⇄ Swap Two Days This Week</h2>
        <button class="close-btn" id="s-close">✕</button>
      </div>
      <p class="muted small" style="margin-top:0;">Busy on Monday or rainy on Saturday? Swap any two days without losing your schedule.</p>
      <div class="field">
        <label>First Day</label>
        <select id="swap-a">
          ${days.map((d) => `<option value="${d.iso}">${formatPrettyDate(d.iso)} — ${d.w.shortTitle}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Swap With</label>
        <select id="swap-b">
          ${days.map((d, idx) => `<option value="${d.iso}" ${idx===2?'selected':''}>${formatPrettyDate(d.iso)} — ${d.w.shortTitle}</option>`).join('')}
        </select>
      </div>
      <button id="swap-apply" class="btn btn-primary">Swap Workouts</button>
    `);
    document.getElementById('s-close').addEventListener('click', closeModal);
    document.getElementById('swap-apply').addEventListener('click', () => {
      const a = document.getElementById('swap-a').value;
      const b = document.getElementById('swap-b').value;
      if (a === b) { closeModal(); return; }
      const tplA = getTemplateIndexForDate(a);
      const tplB = getTemplateIndexForDate(b);
      state.dayOverrides[a] = tplB;
      state.dayOverrides[b] = tplA;
      saveState();
      closeModal();
      renderAll();
      showToast('Days swapped!');
    });
  }

  // ---------- TAB 3: MONTH ----------
  function renderMonth() {
    const container = document.getElementById('month-container');
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const monthLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    let cellsHtml = ['M','T','W','T','F','S','S'].map((d) => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < startOffset; i++) {
      cellsHtml += `<div class="cal-cell empty"></div>`;
    }

    let monthDone = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(new Date(year, month, day));
      const w = getWorkoutForDate(iso);
      const log = state.logs[iso] || {};
      if (log.completed) monthDone++;
      const cls = [
        'cal-cell',
        iso === todayIso ? 'today' : '',
        log.completed ? 'completed' : ''
      ].join(' ');
      cellsHtml += `
        <button class="${cls}" data-cal-date="${iso}">
          <span class="cal-num">${day}</span>
          <span class="cal-dot dot-${w.type}"></span>
        </button>
      `;
    }

    const currentWeek = getProgramWeekForDate(todayIso);
    const roadmapHtml = DATA.WEEK_PHASES.map((p) => `
      <div class="phase-card ${p.week === currentWeek ? 'current' : ''}">
        <div class="section-title" style="margin-bottom:3px;">
          <span>${p.name}</span>
          <span class="pill ${p.week === currentWeek ? 'pill-emerald' : 'pill-slate'}">${p.cardioMinutes}m cardio · ${p.strengthSets} sets</span>
        </div>
        <p class="muted small" style="margin:0;">${p.tagline}</p>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="card">
        <div class="month-header">
          <button class="date-nav-btn" id="m-prev">‹</button>
          <div style="text-align:center;">
            <strong>${monthLabel}</strong>
            <div class="small muted">${monthDone} sessions logged this month</div>
          </div>
          <button class="date-nav-btn" id="m-next">›</button>
        </div>

        <div class="cal-grid">${cellsHtml}</div>

        <div class="chip-row" style="margin-top:12px; justify-content:center;">
          <span class="small muted">🟢 Strength</span>
          <span class="small muted">🔵 Zone 2 Cardio</span>
          <span class="small muted">🟡 Outdoor/Hike</span>
          <span class="small muted">⚪ Rest</span>
        </div>
      </div>

      <div class="card">
        <div class="section-title">
          <span>4-Week Monthly Ramp-Up</span>
          <span class="pill pill-sky">Auto-scales</span>
        </div>
        ${roadmapHtml}
      </div>
    `;

    document.getElementById('m-prev').addEventListener('click', () => {
      calendarMonth = new Date(year, month - 1, 1);
      renderMonth();
    });
    document.getElementById('m-next').addEventListener('click', () => {
      calendarMonth = new Date(year, month + 1, 1);
      renderMonth();
    });
    container.querySelectorAll('[data-cal-date]').forEach((cell) => {
      cell.addEventListener('click', () => {
        selectedDate = cell.getAttribute('data-cal-date');
        switchTab('today');
      });
    });
  }

  // ---------- TAB 4: PROGRESS ----------
  function buildLineChartSvg(points, color, unit) {
    if (!points.length) return `<p class="muted small">Log at least 1 entry to see your trend.</p>`;
    const w = 320, h = 110, padX = 22, padY = 16;
    const vals = points.map((p) => p.value);
    const min = Math.min(...vals) - 0.5;
    const max = Math.max(...vals) + 0.5;
    const span = Math.max(0.5, max - min);

    const coords = points.map((p, i) => {
      const x = points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * (w - padX * 2);
      const y = h - padY - ((p.value - min) / span) * (h - padY * 2);
      return { x, y, ...p };
    });

    const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const dots = coords.map((c) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="${color}" />
      <text x="${c.x.toFixed(1)}" y="${(c.y - 8).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="9">${c.value}${unit}</text>
    `).join('');

    return `
      <div class="chart-wrap">
        <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Trend chart">
          <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="rgba(148,163,184,0.2)" />
          ${points.length > 1 ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${dots}
        </svg>
      </div>
    `;
  }

  function computeStreak() {
    let streak = 0;
    let cursor = todayIso;
    // Allow today to not yet be logged without breaking yesterday's streak
    if (!(state.logs[cursor] && state.logs[cursor].completed)) {
      cursor = addDays(cursor, -1);
    }
    while (state.logs[cursor] && state.logs[cursor].completed) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function renderProgress() {
    const container = document.getElementById('progress-container');
    const completedEntries = Object.entries(state.logs)
      .filter(([, v]) => v && v.completed)
      .sort(([a], [b]) => a.localeCompare(b));

    const totalSessions = completedEntries.length;
    const totalMinutes = completedEntries.reduce((s, [, v]) => s + (Number(v.durationMin) || 0), 0);
    const streak = computeStreak();

    const moodVals = completedEntries.map(([, v]) => v.mood).filter(Boolean);
    const energyVals = completedEntries.map(([, v]) => v.energy).filter(Boolean);
    const avgMood = moodVals.length ? (moodVals.reduce((a, b) => a + b, 0) / moodVals.length).toFixed(1) : '—';
    const avgEnergy = energyVals.length ? (energyVals.reduce((a, b) => a + b, 0) / energyVals.length).toFixed(1) : '—';

    const weightsSorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
    const latestWeight = weightsSorted.length ? weightsSorted[weightsSorted.length - 1].kg : state.profile.weightKg;
    const startWeight = weightsSorted.length ? weightsSorted[0].kg : state.profile.weightKg;
    const weightDelta = (latestWeight - startWeight).toFixed(1);

    const weightChart = buildLineChartSvg(
      weightsSorted.slice(-8).map((w) => ({ label: w.date, value: Number(w.kg) })),
      '#10b981',
      ''
    );

    const moodChart = buildLineChartSvg(
      completedEntries.slice(-8).filter(([, v]) => v.mood).map(([d, v]) => ({ label: d, value: v.mood })),
      '#38bdf8',
      ''
    );

    const tweakyCount = completedEntries.filter(([, v]) => v.shoulder === 'Tweaky').length;
    const lipidsHtml = state.lipids.length
      ? state.lipids.slice(-3).reverse().map((l) => `
          <div class="phase-card">
            <div class="section-title" style="margin-bottom:2px;">
              <span>${l.date}</span>
              <span class="pill pill-sky">Total ${l.total || '—'}</span>
            </div>
            <div class="small muted">LDL: <strong>${l.ldl || '—'}</strong> · HDL: <strong>${l.hdl || '—'}</strong> · Triglycerides: <strong>${l.trig || '—'}</strong></div>
          </div>
        `).join('')
      : `<p class="muted small">Record your baseline cholesterol numbers here so you can compare after 1–3 months of consistent Zone 2 + strength training.</p>`;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Sessions Logged</div>
          <div class="stat-value">${totalSessions}</div>
          <div class="small muted">${totalMinutes} total min</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Current Streak</div>
          <div class="stat-value">${streak}d</div>
          <div class="small muted">Keep it gentle</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Avg Mood / Energy</div>
          <div class="stat-value">${avgMood} / ${avgEnergy}</div>
          <div class="small muted">Post-session (out of 5)</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Weight Trend</div>
          <div class="stat-value">${latestWeight} kg</div>
          <div class="small muted">${Number(weightDelta) <= 0 ? weightDelta : '+' + weightDelta} kg vs start</div>
        </div>
      </div>

      <div class="card">
        <div class="section-title">
          <span>Weight Log (kg)</span>
          <span class="pill pill-emerald">Target: gradual steady drop</span>
        </div>
        ${weightChart}
        <div class="btn-row" style="align-items:center;">
          <input type="number" step="0.1" id="input-weight" value="${latestWeight}" style="flex:1; padding:11px; border-radius:10px; border:1px solid var(--border); background:var(--surface); color:var(--text); font-size:0.95rem;" />
          <button id="btn-log-weight" class="btn btn-primary" style="flex:1; padding:11px;">Log Weight</button>
        </div>
      </div>

      <div class="card">
        <div class="section-title">
          <span>Mood After Exercise (1–5)</span>
          <span class="pill pill-sky">${tweakyCount === 0 ? 'Shoulder happy' : `${tweakyCount} tweaky`}</span>
        </div>
        ${moodChart}
      </div>

      <div class="card">
        <div class="section-title">
          <span>Cholesterol / Lipid Panel</span>
          <button id="btn-add-lipid" class="rest-btn">+ Add Lab</button>
        </div>
        ${lipidsHtml}
      </div>
    `;

    document.getElementById('btn-log-weight').addEventListener('click', () => {
      const val = parseFloat(document.getElementById('input-weight').value);
      if (!val || val < 30 || val > 250) return;
      const idx = state.weights.findIndex((w) => w.date === todayIso);
      if (idx >= 0) state.weights[idx].kg = val;
      else state.weights.push({ date: todayIso, kg: val });
      state.profile.weightKg = val;
      saveState();
      renderProgress();
      showToast(`Logged ${val} kg`);
    });

    document.getElementById('btn-add-lipid').addEventListener('click', () => {
      openModal(`
        <div class="modal-header">
          <h2>Add Cholesterol Lab Result</h2>
          <button class="close-btn" id="l-close">✕</button>
        </div>
        <div class="field"><label>Date</label><input type="date" id="l-date" value="${todayIso}" /></div>
        <div class="form-grid">
          <div class="field"><label>Total Cholesterol</label><input type="number" step="0.1" id="l-total" placeholder="mg/dL or mmol/L" /></div>
          <div class="field"><label>LDL (Bad)</label><input type="number" step="0.1" id="l-ldl" placeholder="e.g. 160" /></div>
          <div class="field"><label>HDL (Good)</label><input type="number" step="0.1" id="l-hdl" placeholder="e.g. 42" /></div>
          <div class="field"><label>Triglycerides</label><input type="number" step="0.1" id="l-trig" placeholder="e.g. 180" /></div>
        </div>
        <button id="l-save" class="btn btn-primary">Save Lab Entry</button>
      `);
      document.getElementById('l-close').addEventListener('click', closeModal);
      document.getElementById('l-save').addEventListener('click', () => {
        state.lipids.push({
          date: document.getElementById('l-date').value || todayIso,
          total: document.getElementById('l-total').value,
          ldl: document.getElementById('l-ldl').value,
          hdl: document.getElementById('l-hdl').value,
          trig: document.getElementById('l-trig').value
        });
        saveState();
        closeModal();
        renderProgress();
        showToast('Lab result saved.');
      });
    });
  }

  // ---------- TAB 5: PROFILE ----------
  function renderProfile() {
    const container = document.getElementById('profile-container');
    const p = state.profile;
    const z = DATA.calculateHrZones(p);
    const bmi = (p.weightKg / Math.pow(p.heightCm / 100, 2)).toFixed(1);

    container.innerHTML = `
      <div class="card card-highlight">
        <div class="section-title">
          <span>⌚ Garmin Venu 2 Heart-Rate Zones</span>
          <span class="pill pill-sky">Max ~${z.maxHr} bpm</span>
        </div>
        <p class="muted small" style="margin:0 0 10px;">Calculated from Age ${p.age} & Resting HR ${p.restingHr} bpm (${p.hrMethod === 'hrr' ? 'Karvonen HRR' : '% Max HR'}). Zone 2 is your sweet spot for cholesterol & fat burning.</p>
        <div class="phase-card"><div class="section-title" style="margin:0;"><span>Zone 1 · Easy Recovery</span><strong>${z.z1[0]}–${z.z1[1]} bpm</strong></div></div>
        <div class="phase-card current"><div class="section-title" style="margin:0;"><span>Zone 2 · Fat Burn & HDL Boost ⭐</span><strong>${z.z2[0]}–${z.z2[1]} bpm</strong></div></div>
        <div class="phase-card"><div class="section-title" style="margin:0;"><span>Zone 3 · Brisk Aerobic</span><strong>${z.z3[0]}–${z.z3[1]} bpm</strong></div></div>
        <div class="phase-card"><div class="section-title" style="margin:0;"><span>Zone 4 · Hard Effort (Optional)</span><strong>${z.z4[0]}–${z.z4[1]} bpm</strong></div></div>
      </div>

      <div class="card">
        <div class="section-title">
          <span>Your Biometrics & Setup</span>
          <span class="pill pill-slate">BMI ${bmi}</span>
        </div>
        <div class="form-grid">
          <div class="field"><label>Age</label><input type="number" id="p-age" value="${p.age}" /></div>
          <div class="field"><label>Height (cm)</label><input type="number" id="p-height" value="${p.heightCm}" /></div>
          <div class="field"><label>Weight (kg)</label><input type="number" step="0.1" id="p-weight" value="${p.weightKg}" /></div>
          <div class="field"><label>Resting HR (bpm)</label><input type="number" id="p-rhr" value="${p.restingHr}" /></div>
          <div class="field"><label>Pool Length (m)</label><input type="number" id="p-pool" value="${p.poolLengthM || 27}" /></div>
          <div class="field"><label>Plan Start Date</label><input type="date" id="p-start" value="${p.startDate}" /></div>
        </div>
        <div class="field">
          <label>HR Zone Formula</label>
          <select id="p-hrmethod">
            <option value="hrr" ${p.hrMethod === 'hrr' ? 'selected' : ''}>Karvonen HR Reserve (Recommended for RHR in 50s)</option>
            <option value="max" ${p.hrMethod === 'max' ? 'selected' : ''}>Standard % of Max HR (Garmin Default)</option>
          </select>
        </div>
        <button id="btn-save-profile" class="btn btn-primary">Save Settings</button>
      </div>

      <div class="card">
        <div class="section-title"><span>Data Backup (100% Local & Private)</span></div>
        <p class="muted small" style="margin-top:0;">Everything stays on your device. Export a backup anytime.</p>
        <div class="btn-row">
          <button id="btn-export" class="btn btn-secondary">Export JSON</button>
          <button id="btn-import" class="btn btn-secondary">Import JSON</button>
          <input type="file" id="import-file" accept=".json" class="hidden" />
        </div>
      </div>
    `;

    document.getElementById('btn-save-profile').addEventListener('click', () => {
      state.profile.age = Number(document.getElementById('p-age').value) || 42;
      state.profile.heightCm = Number(document.getElementById('p-height').value) || 179;
      state.profile.weightKg = Number(document.getElementById('p-weight').value) || 97.1;
      state.profile.restingHr = Number(document.getElementById('p-rhr').value) || 55;
      state.profile.poolLengthM = Number(document.getElementById('p-pool').value) || 27;
      state.profile.startDate = document.getElementById('p-start').value || todayIso;
      state.profile.hrMethod = document.getElementById('p-hrmethod').value;
      saveState();
      renderAll();
      showToast('Profile & HR zones updated.');
    });

    document.getElementById('btn-export').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `momentum-backup-${todayIso}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup downloaded.');
    });

    const fileInput = document.getElementById('import-file');
    document.getElementById('btn-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(reader.result);
          state = { ...state, ...imported };
          saveState();
          renderAll();
          showToast('Backup restored!');
        } catch {
          showToast('Invalid backup file.');
        }
      };
      reader.readAsText(file);
    });
  }

  // ---------- Navigation ----------
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab-view').forEach((s) => s.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.add('active');
    document.querySelectorAll('.nav-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    renderAll();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  function renderAll() {
    updateHeader();
    if (activeTab === 'today') renderToday();
    if (activeTab === 'week') renderWeek();
    if (activeTab === 'month') renderMonth();
    if (activeTab === 'progress') renderProgress();
    if (activeTab === 'profile') renderProfile();
  }

  // Register Service Worker for offline PWA support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  renderAll();
})();
