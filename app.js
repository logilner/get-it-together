'use strict';

/* =========================================================
   Get It Together — v2
   Everything is saved in this browser (localStorage) for now.
   ========================================================= */

const STORE_KEY = 'get-it-together-v1';

const CATEGORIES = [
  'Health & Wellness',
  'Hobbies',
  'Community & Relationships',
  'School & Education',
  'Financial',
  'Personal Growth',
];

const SWATCHES = ['#8B72BE', '#B7A9D4', '#E8A0BF', '#F4A261', '#E9C46A', '#8AB17D', '#6FB7B7', '#7FA7D9', '#C97B84', '#A68A64'];

const CHEERS = [
  'Nice! One less thing.',
  'Look at you go 💜',
  'Done and done.',
  'That counts. Seriously.',
  'Getting it together ✨',
  'Checked off. Proud of you.',
  'Another one down!',
];

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CHECK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ---------- small helpers ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const todayISO = () => iso(new Date());
const dowIndex = s => (parseISO(s).getDay() + 6) % 7;
const mondayOf = s => addDays(s, -dowIndex(s));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

function fmtTime(t) {
  if (!t) return '';
  let [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${pad(m)}${ap}`;
}
function dayLabel(s) {
  const d = parseISO(s);
  return { num: `${d.getDate()} ${MON[d.getMonth()]}`, dow: DOW[dowIndex(s)] };
}
const shortDay = s => { const d = parseISO(s); return `${DOW[dowIndex(s)]} ${MON[d.getMonth()]} ${d.getDate()}`; };
const longDay = s => { const d = parseISO(s); return `${DOW_LONG[dowIndex(s)]}, ${MON[d.getMonth()]} ${d.getDate()}`; };
function rangeLabel(a, b) {
  const A = parseISO(a), B = parseISO(b);
  return A.getMonth() === B.getMonth()
    ? `${MON[A.getMonth()]} ${A.getDate()} – ${B.getDate()}`
    : `${MON[A.getMonth()]} ${A.getDate()} – ${MON[B.getMonth()]} ${B.getDate()}`;
}
function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
function darken(hex, amt) { // mix toward the ink color so text stays readable
  const [r, g, b] = hexToRgb(hex), ink = [47, 39, 66];
  const m = (x, y) => Math.round(x + (y - x) * amt);
  return `rgb(${m(r, ink[0])},${m(g, ink[1])},${m(b, ink[2])})`;
}

/* ---------- state ---------- */
function defaultState() {
  return {
    version: 1,
    tasks: [
      { id: uid(), title: '👋 Drag me onto a day with the ⋮⋮ handle', date: null, time: null, order: 0, done: false, goalId: null, subtasks: [], missedFrom: null },
      { id: uid(), title: 'Tap a task to add steps, a time, or a goal', date: null, time: null, order: 1, done: false, goalId: null, subtasks: [], missedFrom: null },
    ],
    goals: [],
    routines: {
      morning: { items: [], defaultTime: '' },
      night: { items: [], defaultTime: '' },
    },
    routineTimes: {}, // { '2026-12-12': { morning: '10:30' } }  per-day overrides
    routineLog: {},   // { '2026-12-12': { morning: { checked: {itemId:true}, done: true } } }
  };
}
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return migrate(Object.assign(defaultState(), JSON.parse(raw)));
  } catch (e) { /* storage unavailable */ }
  return defaultState();
}
function migrate(s) {
  s.goals.forEach(g => {
    if (!g.type) g.type = 'project';
    if (!g.createdAt) g.createdAt = todayISO();
    if (g.type === 'habit') setupHabit(g, false);
  });
  return s;
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

let state = load();

const task = id => state.tasks.find(t => t.id === id);
const goal = id => state.goals.find(g => g.id === id);

function tasksForDay(date) {
  const list = state.tasks.filter(t => t.date === date);
  const timed = list.filter(t => t.time).sort((a, b) => a.time.localeCompare(b.time) || a.order - b.order);
  const untimed = list.filter(t => !t.time).sort((a, b) => a.order - b.order);
  return [...timed, ...untimed];
}
function dumpTasks() {
  return state.tasks.filter(t => !t.date && !t.archived).sort((a, b) =>
    (a.done - b.done) ||
    ((b.missedFrom ? 1 : 0) - (a.missedFrom ? 1 : 0)) ||
    (a.order - b.order));
}
function nextOrder(date) {
  return Math.max(-1, ...state.tasks.filter(t => t.date === date).map(t => t.order || 0)) + 1;
}
function addTask(title, date, extra = {}) {
  const t = { id: uid(), title, date, time: null, order: nextOrder(date), done: false, goalId: null, subtasks: [], missedFrom: null, ...extra };
  state.tasks.push(t);
  save();
  return t;
}
function moveTask(id, date, orderedIds) {
  const t = task(id);
  if (!t) return;
  if (t.date !== date) t.time = null;      // changing days clears the time
  t.date = date;
  t.archived = false;
  if (date) t.missedFrom = null;
  if (orderedIds && orderedIds.includes(id)) {
    orderedIds.forEach((x, i) => { const k = task(x); if (k) k.order = i; });
  } else {
    t.order = nextOrder(date);
  }
  save();
}
function goalProgress(g) {
  const ts = state.tasks.filter(t => t.goalId === g.id);
  const done = ts.filter(t => t.done).length;
  return { total: ts.length, done, pct: ts.length ? done / ts.length : 0 };
}

/* habits: a goal you repeat. Progress is check-ins this month toward a monthly target. */
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthKey = s => s.slice(0, 7);
const daysIn = mk => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const monthName = mk => MONTH_LONG[Number(mk.slice(5, 7)) - 1];
const nextMonth = mk => { let [y, m] = mk.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return `${y}-${pad(m)}`; };
const PLACES = { planner: 'Weekly planner', morning: 'Morning routine', night: 'Night routine', none: 'Only on the Goals page' };

function setupHabit(g, fresh) {
  if (fresh || !g.target) g.target = daysIn(monthKey(todayISO()));
  if (!Array.isArray(g.days)) g.days = [0, 1, 2, 3, 4, 5, 6];
  if (!g.place) g.place = 'planner';
  g.checkins = g.checkins || {};
  g.celebrated = g.celebrated || {};
}
const isHabit = g => g && g.type === 'habit';
const activeHabit = g => isHabit(g) && !g.paused && !g.achieved;
function monthCount(g, mk) {
  return Object.keys(g.checkins || {}).filter(d => d.startsWith(mk) && g.checkins[d]).length;
}
function habitHistory(g) {
  const cur = monthKey(todayISO());
  let mk = monthKey(g.createdAt || todayISO()), total = 0, streak = 0;
  while (mk < cur) {
    if (monthCount(g, mk) >= g.target) { total++; streak++; } else streak = 0;
    mk = nextMonth(mk);
  }
  if (monthCount(g, cur) >= g.target) { total++; streak++; }
  return { total, streak };
}
// habits that show up on a given day in a given place (planner / morning / night)
function habitsFor(place, date) {
  return state.goals.filter(g => activeHabit(g) && g.place === place && g.days.includes(dowIndex(date)) && date >= (g.createdAt || ''));
}
// one check-in per day, max. Returns 'celebrate' when this check-in hits the monthly target.
function toggleCheckin(gid, date) {
  const g = goal(gid);
  if (!g) return false;
  setupHabit(g, false);
  if (g.checkins[date]) delete g.checkins[date]; else g.checkins[date] = true;
  syncRoutines(date);
  save();
  if (!g.checkins[date]) return false;
  const mk = monthKey(date);
  if (monthCount(g, mk) >= g.target && !g.celebrated[mk]) { g.celebrated[mk] = true; save(); return 'celebrate'; }
  toast(`🔁 ${g.title}: ${monthCount(g, mk)}/${g.target} this month`);
  return true;
}
function goalMeta(g, p) {
  if (isHabit(g)) {
    const h = habitHistory(g);
    return h.total ? `🔥 ${h.total} month${h.total > 1 ? 's' : ''} completed` : 'Habit';
  }
  return `${p.done}/${p.total} tasks`;
}

/* routines */
const routineName = k => (k === 'morning' ? 'Morning routine' : 'Night routine');
const routineIcon = k => (k === 'morning' ? '☀️' : '🌙');
const routineTime = (k, date) => (state.routineTimes[date] && state.routineTimes[date][k]) || state.routines[k].defaultTime || '';
const getLog = (k, date) => (state.routineLog[date] && state.routineLog[date][k]) || { checked: {}, done: false };
function editLog(k, date) {
  state.routineLog[date] = state.routineLog[date] || {};
  state.routineLog[date][k] = state.routineLog[date][k] || { checked: {}, done: false };
  return state.routineLog[date][k];
}
// every step for a routine on a day: your saved steps + any habits placed in this routine
function routineSteps(k, date) {
  const log = getLog(k, date);
  const items = state.routines[k].items.map(i => ({ key: i.id, title: i.title, done: !!log.checked[i.id] }));
  const habits = habitsFor(k, date).map(g => ({ key: 'h:' + g.id, title: g.title, habit: g, done: !!g.checkins[date] }));
  return [...items, ...habits];
}
function syncRoutines(date) {
  ['morning', 'night'].forEach(k => {
    const steps = routineSteps(k, date);
    if (!steps.length) return;
    const all = steps.every(x => x.done);
    const log = getLog(k, date);
    if (all !== log.done) editLog(k, date).done = all;
  });
}
function routineStreak(k) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (getLog(k, addDays(todayISO(), -i)).done) n++;
  return n;
}

/* unfinished tasks from past days go back to the master list with a ❗ */
function rollover() {
  const t = todayISO();
  let n = 0;
  state.tasks.forEach(x => {
    if (x.date && x.date < t && !x.done) {
      x.missedFrom = x.date; x.date = null; x.time = null; n++;
    }
  });
  if (n) save();
  return n;
}

/* ---------- UI state ---------- */
const mq = window.matchMedia('(max-width: 760px)');
const ui = {
  view: 'week',
  weekStart: mondayOf(todayISO()),
  selDay: todayISO(),
  sheet: false,
  modal: null,   // {type:'task'|'routine'|'goal'|'timer'|'celebrate', ...}
  lastToday: todayISO(),
};

/* ---------- rendering ---------- */
function render() {
  const mobile = mq.matches;
  const app = document.getElementById('app');
  app.className = mobile ? 'is-mobile' : 'is-desktop';
  let body;
  if (ui.view === 'goals') body = goalsView();
  else body = mobile ? weekMobile() : weekDesktop();
  app.innerHTML = header(mobile) + body;
}

function header() {
  const ws = ui.weekStart, thisWeek = mondayOf(todayISO());
  const nav = ui.view === 'week' ? `
    <div class="weeknav">
      <button class="arrow" data-week="-1" aria-label="Previous week">‹</button>
      <span class="range">${rangeLabel(ws, addDays(ws, 6))}</span>
      <button class="arrow" data-week="1" aria-label="Next week">›</button>
      ${ws !== thisWeek ? '<button class="today-btn" data-week="0">This week</button>' : ''}
    </div>` : '';
  return `
  <header class="top">
    <div class="brand"><span class="logo">✓</span><h1>Get It <em>Together</em></h1></div>
    <nav class="views">
      <button class="${ui.view === 'week' ? 'on' : ''}" data-view="week">Week</button>
      <button class="${ui.view === 'goals' ? 'on' : ''}" data-view="goals">Goals</button>
    </nav>
    ${nav}
  </header>`;
}

function taskRow(t) {
  const g = t.goalId && goal(t.goalId);
  const style = g ? ` style="--pill:${rgba(g.color, 0.32)}"` : '';
  const steps = t.subtasks.length
    ? `<span class="meta">${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}</span>` : '';
  const missed = t.missedFrom && !t.done;
  return `
  <li class="task ${t.done ? 'done' : ''} ${g ? 'has-goal' : ''}" data-id="${t.id}"${style}>
    <span class="grip" data-grip aria-hidden="true">⋮⋮</span>
    <button class="task-main" data-open="${t.id}">
      ${missed ? '<span class="missed" aria-label="Not finished on its day">❗</span>' : ''}
      <span class="label">${t.time ? `<span class="time">${fmtTime(t.time)}</span> ` : ''}${esc(t.title)}</span>
      ${steps}
      ${missed ? `<span class="from">from ${shortDay(t.missedFrom).slice(0, 3)}</span>` : ''}
    </button>
    <button class="check" data-toggle="${t.id}" aria-label="${t.done ? 'Mark not done' : 'Mark done'}">${CHECK_SVG}</button>
  </li>`;
}

function routineRow(k, date) {
  const log = getLog(k, date), time = routineTime(k, date);
  const steps = routineSteps(k, date), n = steps.length, c = steps.filter(x => x.done).length;
  return `
  <li class="task routine ${k} ${log.done ? 'done' : ''}">
    <span class="grip r-icon" aria-hidden="true">${routineIcon(k)}</span>
    <button class="task-main" data-routine="${k}" data-date="${date}">
      <span class="label">${time ? `<span class="time">${fmtTime(time)}</span> ` : ''}${routineName(k)}</span>
      ${n ? `<span class="meta">${c}/${n}</span>` : ''}
    </button>
    <button class="check" data-rtoggle="${k}" data-date="${date}" aria-label="Mark routine done">${CHECK_SVG}</button>
  </li>`;
}

function habitRow(g, date) {
  const done = !!g.checkins[date];
  return `
  <li class="task habit has-goal ${done ? 'done' : ''}" style="--pill:${rgba(g.color, 0.32)}">
    <span class="grip r-icon" aria-hidden="true">🔁</span>
    <button class="task-main" data-goal="${g.id}">
      <span class="label">${esc(g.title)}</span>
      <span class="meta">${monthCount(g, monthKey(date))}/${g.target}</span>
    </button>
    <button class="check" data-checkin="${g.id}" data-date="${date}" aria-label="Check in ${esc(g.title)}">${CHECK_SVG}</button>
  </li>`;
}

function dayColumn(date) {
  const { num, dow } = dayLabel(date), t = todayISO();
  return `
  <section class="day ${date === t ? 'today' : ''} ${date < t ? 'past' : ''}">
    <header class="day-head" data-drop-day="${date}"><span class="num">${num}</span><span class="dow">${dow}</span></header>
    <ul class="list routines">${routineRow('morning', date)}</ul>
    ${habitsFor('planner', date).length ? `<ul class="list habits">${habitsFor('planner', date).map(g => habitRow(g, date)).join('')}</ul>` : ''}
    <ul class="list" data-drop="${date}">${tasksForDay(date).map(taskRow).join('')}</ul>
    <ul class="list routines">${routineRow('night', date)}</ul>
    <form class="quick-add" data-form="add" data-key="${date}">
      <input name="t" placeholder="+ Add task" autocomplete="off" enterkeyhint="done" aria-label="Add a task to ${dow}">
    </form>
  </section>`;
}

function dumpPanel(mobile) {
  const list = dumpTasks();
  const doneCount = list.filter(t => t.done).length;
  return `
  <aside class="dump">
    <div class="dump-head">
      <h2>Master list</h2>
      ${mobile ? '<button class="x" data-sheet aria-label="Close master list">✕</button>' : ''}
    </div>
    <p class="hint">Everything you need to do. Drag tasks onto a day when you're ready.</p>
    <form class="quick-add big" data-form="add" data-key="dump">
      <input name="t" placeholder="+ Add a task" autocomplete="off" enterkeyhint="done" aria-label="Add a task to the master list">
    </form>
    <ul class="list" data-drop="dump">${list.map(taskRow).join('')}</ul>
    ${!list.length ? '<p class="empty-small">All clear! 🎉</p>' : ''}
    ${doneCount ? `<button class="link" data-clear-done>Clear ${doneCount} done</button>` : ''}
  </aside>`;
}

function weekDesktop() {
  let days = '';
  for (let i = 0; i < 7; i++) days += dayColumn(addDays(ui.weekStart, i));
  return `<main class="desk"><div class="week">${days}</div>${dumpPanel(false)}</main>`;
}

function weekMobile() {
  const ws = ui.weekStart;
  if (ui.selDay < ws || ui.selDay > addDays(ws, 6)) ui.selDay = ws;
  let tabs = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const has = state.tasks.some(t => t.date === d && !t.done);
    tabs += `<button class="tab ${d === ui.selDay ? 'sel' : ''} ${d === todayISO() ? 'is-today' : ''}" data-sel="${d}" data-drop-day="${d}">
      <span class="tdow">${DOW[i].slice(0, 2)}</span><span class="tnum">${parseISO(d).getDate()}</span><span class="dot ${has ? '' : 'off'}"></span></button>`;
  }
  const n = dumpTasks().filter(t => !t.done).length;
  return `
  <div class="tabs">${tabs}</div>
  <main class="mob">${dayColumn(ui.selDay)}</main>
  <button class="dump-fab ${ui.sheet ? 'hide' : ''}" data-sheet>🗂 Master list <span class="count">${n}</span></button>
  <div class="sheet ${ui.sheet ? 'open' : ''}">${dumpPanel(true)}</div>`;
}

/* goals */
function ring(pct, color, label, sub, size = 'md') {
  const N = 24, r = 42, c = 50, gap = 3.6, filled = Math.round(pct * N);
  let p = '';
  for (let i = 0; i < N; i++) {
    const a0 = (-90 + i * 360 / N + gap / 2) * Math.PI / 180;
    const a1 = (-90 + (i + 1) * 360 / N - gap / 2) * Math.PI / 180;
    p += `<path d="M${(c + r * Math.cos(a0)).toFixed(2)} ${(c + r * Math.sin(a0)).toFixed(2)} A${r} ${r} 0 0 1 ${(c + r * Math.cos(a1)).toFixed(2)} ${(c + r * Math.sin(a1)).toFixed(2)}" stroke="${i < filled ? color : 'var(--ring-empty)'}"/>`;
  }
  const txt = darken(color, 0.35);
  return `<svg class="ring ${size}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke-width="8">${p}</g>
    ${sub ? `<text x="50" y="38" class="ring-sub">${sub}</text>` : ''}
    <text x="50" y="${sub ? 57 : 53}" class="ring-label ${label.length > 5 ? 'small' : ''}" fill="${txt}">${label}</text></svg>`;
}
function goalRingFor(g, size) {
  const p = goalProgress(g);
  if (g.achieved) return ring(1, g.color, 'Achieved!', '', size);
  if (isHabit(g)) {
    const mk = monthKey(todayISO()), c = monthCount(g, mk);
    if (g.paused) return ring(Math.min(1, c / g.target), '#B9B1C4', 'Paused', '', size);
    return ring(Math.min(1, c / g.target), g.color, `${c}/${g.target}`, monthName(mk).slice(0, 3), size);
  }
  if (g.paused) return ring(p.pct, '#B9B1C4', 'Paused', '', size);
  return ring(p.pct, g.color, `${Math.round(p.pct * 100)}%`, 'progress', size);
}
function goalsView() {
  const groups = CATEGORIES.map(c => ({ c, gs: state.goals.filter(g => g.category === c) })).filter(x => x.gs.length);
  const cards = gs => gs.map(g => {
    const p = goalProgress(g);
    return `<button class="goal-card ${g.paused && !g.achieved ? 'paused' : ''} ${g.achieved ? 'achieved' : ''}" data-goal="${g.id}">
      ${goalRingFor(g)}
      <span class="g-title">${esc(g.title)}</span>
      <span class="g-meta">${goalMeta(g, p)}</span>
    </button>`;
  }).join('');
  return `
  <main class="goals">
    <div class="goals-top">
      <div><h2>Your goals</h2><p class="hint">Link tasks to a goal and watch the circle fill up.</p></div>
      <button class="btn primary" data-new-goal>+ New goal</button>
    </div>
    ${groups.length ? groups.map(x => `<section class="cat"><h3>${x.c}</h3><div class="goal-grid">${cards(x.gs)}</div></section>`).join('')
      : `<div class="empty"><div class="empty-ring">${ring(0.25, '#8B72BE', '🌱', '')}</div><p><strong>No goals yet.</strong><br>Start with one small thing you want to get better at.</p><button class="btn primary" data-new-goal>+ Add your first goal</button></div>`}
  </main>`;
}

/* ---------- modals ---------- */
let modalBusy = false; // a focused input can fire "change" while it's being replaced; don't re-render inside that
function renderModal() {
  if (modalBusy) return;
  modalBusy = true;
  try { drawModal(); } finally { modalBusy = false; }
}
function drawModal() {
  const root = document.getElementById('modal-root');
  const m = ui.modal;
  if (!m) { root.innerHTML = ''; document.body.classList.remove('modal-open'); return; }
  let inner = '';
  if (m.type === 'task') { const t = task(m.id); if (!t) { ui.modal = null; root.innerHTML = ''; document.body.classList.remove('modal-open'); return; } inner = taskModal(t); }
  if (m.type === 'routine') inner = routineModal(m.kind, m.date, m.edit);
  if (m.type === 'goal') { const g = goal(m.id); if (!g) { ui.modal = null; root.innerHTML = ''; document.body.classList.remove('modal-open'); return; } inner = goalModal(g); }
  if (m.type === 'timer') inner = timerModal();
  if (m.type === 'celebrate') inner = celebrateModal();
  const prev = root.querySelector('.modal');
  const scroll = prev ? prev.scrollTop : 0;
  const anim = m.fresh ? 'anim' : '';
  m.fresh = false;
  root.innerHTML = `<div class="overlay ${m.type === 'timer' ? 'dark' : ''} ${anim}" data-overlay><div class="modal m-${m.type} ${anim}" role="dialog" aria-modal="true">${inner}</div></div>`;
  if (!anim) root.querySelector('.modal').scrollTop = scroll;
  document.body.classList.add('modal-open');
}
function openModal(m) { m.fresh = true; ui.modal = m; renderModal(); }
function closeModal() {
  if (ui.modal && ui.modal.type === 'timer') stopTimer();
  ui.modal = null; renderModal(); render();
}

function taskModal(t) {
  const goals = state.goals.filter(g => !isHabit(g) && (!g.achieved || g.id === t.goalId));
  const doneSteps = t.subtasks.filter(s => s.done).length;
  return `
  <div class="m-head">
    <textarea class="title-input" data-tfield="title" rows="1" aria-label="Task name">${esc(t.title)}</textarea>
    <button class="x" data-close aria-label="Close">✕</button>
  </div>
  ${t.missedFrom && !t.date ? `<p class="missed-note">❗ This was planned for ${longDay(t.missedFrom)} and didn't get done. No big deal, just give it a new day.</p>` : ''}
  <div class="fields">
    <div class="field"><span>Day</span><div class="inline">
      <input type="date" data-tfield="date" value="${t.date || ''}" aria-label="Day">
      ${t.date ? '<button class="chip" data-tact="to-dump">Back to master list</button>' : ''}
    </div></div>
    <div class="field"><span>Time</span><div class="inline">
      <input type="time" data-tfield="time" value="${t.time || ''}" ${t.date ? '' : 'disabled'} aria-label="Time">
      ${t.time ? '<button class="chip" data-tact="clear-time">Clear</button>' : ''}
      ${t.date ? '' : '<small>Put it on a day first, then pick a time.</small>'}
    </div></div>
    <div class="field"><span>Goal</span><div class="inline">
      <select data-tfield="goalId" aria-label="Goal">
        <option value="">No goal</option>
        ${goals.map(g => `<option value="${g.id}" ${g.id === t.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}
      </select>
      ${!goals.length ? '<small>Make a project goal on the Goals page.</small>' : ''}
    </div></div>
  </div>
  <div class="steps">
    <h4>Steps ${t.subtasks.length ? `<small>${doneSteps}/${t.subtasks.length}</small>` : ''}</h4>
    ${!t.subtasks.length ? '<p class="hint">Big task? Break it into tiny steps. When every step is checked, the task checks itself off.</p>' : ''}
    <ul>${t.subtasks.map(s => `
      <li class="${s.done ? 'done' : ''}">
        <button class="check sm" data-sub-toggle="${s.id}" aria-label="Toggle step">${CHECK_SVG}</button>
        <input value="${esc(s.title)}" data-sub-edit="${s.id}" aria-label="Step">
        <button class="x sm" data-sub-del="${s.id}" aria-label="Delete step">✕</button>
      </li>`).join('')}</ul>
    <form data-form="sub-add"><input name="t" placeholder="+ Add a step (like “make the bed”)" autocomplete="off" enterkeyhint="done"></form>
  </div>
  <div class="m-actions">
    <button class="btn primary" data-tact="start">▶ Just start · 5 min</button>
    <button class="btn ghost danger" data-tact="delete">Delete</button>
  </div>`;
}

function routineModal(k, date, editing) {
  const r = state.routines[k], time = routineTime(k, date);
  const override = state.routineTimes[date] && state.routineTimes[date][k];
  const steps = routineSteps(k, date), habitSteps = steps.filter(x => x.habit);
  editing = editing || !steps.length;
  const streak = routineStreak(k);
  return `
  <div class="m-head">
    <div class="r-title"><h3>${routineIcon(k)} ${routineName(k)}</h3><p class="hint">${longDay(date)}</p></div>
    <button class="x" data-close aria-label="Close">✕</button>
  </div>
  <div class="fields">
    <div class="field"><span>Start</span><div class="inline">
      <input type="time" data-rfield="time" value="${time}" aria-label="Start time this day">
      ${time && time !== r.defaultTime ? '<button class="chip" data-ract="make-default">Use every day</button>' : ''}
      ${override ? '<button class="chip ghosty" data-ract="reset-time">Reset to default</button>' : ''}
    </div></div>
    <p class="hint small-pad">${r.defaultTime ? `Default time: ${fmtTime(r.defaultTime)}. Changing it here only changes ${DOW_LONG[dowIndex(date)]}.` : 'No default yet. The first time you pick becomes the time for every day.'}</p>
  </div>
  ${editing ? `
    <div class="steps">
      <h4>Routine steps <small>same every day</small></h4>
      <ul>${r.items.map((it, i) => `
        <li>
          <span class="order-btns">
            <button data-ritem-move="${it.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
            <button data-ritem-move="${it.id}" data-dir="1" ${i === r.items.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
          </span>
          <input value="${esc(it.title)}" data-ritem-edit="${it.id}" aria-label="Routine step">
          <button class="x sm" data-ritem-del="${it.id}" aria-label="Delete step">✕</button>
        </li>`).join('')}</ul>
      <form data-form="ritem-add"><input name="t" placeholder="${k === 'morning' ? '+ Add a step (like “brush teeth”)' : '+ Add a step (like “phone on charger”)'}" autocomplete="off" enterkeyhint="done"></form>
      ${habitSteps.length ? `<ul class="habit-steps">${habitSteps.map(x => `<li>🔁 ${esc(x.title)} <small>from your goals</small></li>`).join('')}</ul>` : ''}
      ${steps.length ? '<button class="btn ghost full" data-ract="done-editing">Done editing</button>' : ''}
    </div>` : `
    <div class="steps">
      <h4>Today’s checklist <small>${steps.filter(x => x.done).length}/${steps.length}</small></h4>
      <ul>${steps.map(x => `
        <li class="${x.done ? 'done' : ''} ${x.habit ? 'is-habit' : ''}" ${x.habit ? `style="--pill:${rgba(x.habit.color, 0.32)}"` : ''}>
          ${x.habit
            ? `<button class="check sm" data-checkin="${x.habit.id}" data-date="${date}" aria-label="Check in">${CHECK_SVG}</button><span class="step-text"><span class="hpill">🔁 ${esc(x.title)}</span></span>`
            : `<button class="check sm" data-ritem-toggle="${x.key}" aria-label="Toggle step">${CHECK_SVG}</button><span class="step-text">${esc(x.title)}</span>`}
        </li>`).join('')}</ul>
      <button class="link" data-ract="edit">✏️ Edit routine steps</button>
    </div>`}
  <p class="streak">${streak ? `🔥 Done ${streak} of the last 7 days` : 'Check it off to start tracking your week.'}</p>`;
}

function goalModal(g) {
  const habit = isHabit(g);
  const top = `
  <div class="m-head">
    <textarea class="title-input" data-gfield="title" rows="1" aria-label="Goal name">${esc(g.title)}</textarea>
    <button class="x" data-close aria-label="Close">✕</button>
  </div>
  <div class="seg" role="group" aria-label="Goal type">
    <button class="${habit ? '' : 'on'}" data-gtype="project">📋 Project<small>different tasks</small></button>
    <button class="${habit ? 'on' : ''}" data-gtype="habit">🔁 Habit<small>repeat it</small></button>
  </div>
  <div class="goal-hero">${goalRingFor(g, 'lg')}</div>
  <div class="fields">
    <div class="field"><span>Area</span><div class="inline">
      <select data-gfield="category" aria-label="Area of life">${CATEGORIES.map(c => `<option ${c === g.category ? 'selected' : ''}>${c}</option>`).join('')}</select>
    </div></div>
    <div class="field"><span>Color</span><div class="swatches">
      ${SWATCHES.map(s => `<button class="swatch ${s.toLowerCase() === g.color.toLowerCase() ? 'on' : ''}" style="background:${s}" data-swatch="${s}" aria-label="Color ${s}"></button>`).join('')}
      <label class="custom-color" title="Pick any color"><input type="color" data-gfield="color" value="${g.color}" aria-label="Custom color"></label>
    </div></div>
    <div class="field"><span>Reward</span><div class="inline">
      <input class="grow" data-gfield="reward" value="${esc(g.reward)}" placeholder="${habit ? 'Your treat each month you hit it' : 'Your treat when you achieve it'}" aria-label="Reward">
    </div></div>`;
  const actions = `
  <div class="m-actions">
    ${g.achieved
      ? '<button class="btn ghost" data-gact="unachieve">Not achieved yet</button>'
      : `<button class="btn primary" data-gact="achieve">Mark achieved 🎉</button>
         <button class="btn ghost" data-gact="pause">${g.paused ? '▶ Unpause' : '⏸ Pause'}</button>`}
    <button class="btn ghost danger" data-gact="delete">Delete</button>
  </div>`;

  if (habit) {
    const mk = monthKey(todayISO()), h = habitHistory(g);
    return `${top}
    <div class="field"><span>Goal</span><div class="inline">
      <input type="number" class="num" min="1" max="31" inputmode="numeric" data-gfield="target" value="${g.target}" aria-label="Times per month">
      <small>times in ${monthName(mk)} (${daysIn(mk)} days)</small>
    </div></div>
    <div class="field"><span>Show in</span><div class="inline">
      <select data-gfield="place" aria-label="Where it shows up">${Object.entries(PLACES).map(([k, v]) => `<option value="${k}" ${g.place === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    </div></div>
    ${g.place !== 'none' ? `<div class="field"><span>Days</span><div class="daypick">
      ${DOW.map((d, i) => `<button class="${g.days.includes(i) ? 'on' : ''}" data-hday="${i}" aria-label="${DOW_LONG[i]}">${d.slice(0, 2)}</button>`).join('')}
    </div></div>` : ''}
  </div>
  <div class="steps">
    <h4>${monthName(mk)} <small>${monthCount(g, mk)}/${g.target}</small></h4>
    <p class="hint">Tap a day to check in (or undo). Checking it off anywhere counts here too.</p>
    ${monthGrid(g)}
    <p class="streak">${h.total ? `🔥 ${h.streak} month${h.streak === 1 ? '' : 's'} in a row · ${h.total} completed total` : 'Hit your goal this month to start your streak.'}</p>
  </div>
  ${actions}`;
  }

  const ts = state.tasks.filter(t => t.goalId === g.id).sort((a, b) => a.done - b.done);
  return `${top}
  </div>
  <div class="steps">
    <h4>Tasks for this goal <small>${ts.filter(t => t.done).length}/${ts.length}</small></h4>
    ${!ts.length ? '<p class="hint">Add a task here, or open any task and pick this goal.</p>' : ''}
    <ul>${ts.map(t => `
      <li class="${t.done ? 'done' : ''}">
        <button class="check sm" data-toggle="${t.id}" aria-label="Toggle task">${CHECK_SVG}</button>
        <button class="step-text linkish" data-open="${t.id}">${esc(t.title)}</button>
        <small class="when">${t.date ? shortDay(t.date) : (t.archived ? 'Done' : 'Master list')}</small>
      </li>`).join('')}</ul>
    <form data-form="gtask-add"><input name="t" placeholder="+ Add a task for this goal" autocomplete="off" enterkeyhint="done"></form>
  </div>
  ${actions}`;
}

function monthGrid(g) {
  const t = todayISO(), mk = monthKey(t), lead = dowIndex(`${mk}-01`);
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= daysIn(mk); d++) {
    const ds = `${mk}-${pad(d)}`;
    cells += `<button class="mday ${g.checkins[ds] ? 'on' : ''} ${ds === t ? 'today' : ''}" style="--c:${g.color}" data-checkin="${g.id}" data-date="${ds}" ${ds > t ? 'disabled' : ''}>${d}</button>`;
  }
  return `<div class="mgrid">${DOW.map(d => `<span class="mh">${d[0]}</span>`).join('')}${cells}</div>`;
}

function celebrateModal() {
  const g = goal(ui.modal.id), mk = ui.modal.month;
  return `
  <div class="celebrate-body">
    <div class="confetti">🎉</div>
    <h3>${mk ? `You hit it for ${monthName(mk)}!` : 'Goal achieved!'}</h3>
    <p class="big">${esc(g ? g.title : '')}${mk && g ? ` · ${monthCount(g, mk)}/${g.target}` : ''}</p>
    ${g && g.reward ? `<div class="reward">🎁 Your reward:<strong>${esc(g.reward)}</strong><span>You earned it. Go get it.</span></div>` : '<p class="hint">You did that. Be proud of yourself for a sec.</p>'}
    <button class="btn primary full" data-close>Heck yes</button>
  </div>`;
}

/* ---------- "just start" timer ---------- */
let timer = null; // { taskId, total, endAt, remaining, paused, finished, iv }
function startTimer(taskId) {
  stopTimer();
  timer = { taskId, total: 300, remaining: 300, endAt: Date.now() + 300000, paused: false, finished: false };
  timer.iv = setInterval(tickTimer, 250);
  openModal({ type: 'timer' });
}
function stopTimer() { if (timer) clearInterval(timer.iv); timer = null; }
function tickTimer() {
  if (!timer || timer.paused || timer.finished) return;
  timer.remaining = Math.max(0, Math.round((timer.endAt - Date.now()) / 1000));
  if (timer.remaining <= 0) {
    timer.finished = true;
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    renderModal();
    return;
  }
  const el = document.querySelector('.t-time');
  if (el) el.textContent = `${Math.floor(timer.remaining / 60)}:${pad(timer.remaining % 60)}`;
  const arc = document.querySelector('.t-arc');
  if (arc) arc.style.strokeDashoffset = String(289 * (1 - timer.remaining / timer.total));
}
function timerModal() {
  const t = timer && task(timer.taskId);
  if (!timer) return '';
  if (timer.finished) {
    return `
    <div class="timer-body">
      <div class="confetti">🎉</div>
      <h3>You started!</h3>
      <p class="hint">That was the hardest part. Want to keep the momentum going?</p>
      <div class="t-actions col">
        <button class="btn primary full" data-timer="keep">Keep going 💪</button>
        <button class="btn ghost full" data-timer="complete">The task is finished ✓</button>
        <button class="btn ghost full" data-timer="stop-ok">Done for now</button>
      </div>
    </div>`;
  }
  const m = Math.floor(timer.remaining / 60), s = timer.remaining % 60;
  return `
  <div class="timer-body">
    <p class="kicker">Just start:</p>
    <h3>${esc(t ? t.title : '')}</h3>
    <div class="t-ring">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" class="t-track"/><circle cx="50" cy="50" r="46" class="t-arc" style="stroke-dashoffset:${289 * (1 - timer.remaining / timer.total)}"/></svg>
      <div class="t-time">${m}:${pad(s)}</div>
    </div>
    <p class="hint">You only have to do ${Math.round(timer.total / 60)} minutes. That's it.</p>
    <div class="t-actions">
      <button class="btn ghost" data-timer="pause">${timer.paused ? '▶ Resume' : '⏸ Pause'}</button>
      <button class="btn ghost" data-timer="add">+5 min</button>
      <button class="btn ghost" data-timer="stop">Stop</button>
    </div>
  </div>`;
}

/* ---------- toast ---------- */
let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- actions ---------- */
function toggleTask(id) {
  const t = task(id);
  if (!t) return;
  t.done = !t.done;
  if (!t.done) t.archived = false;
  if (t.done) { t.subtasks.forEach(s => { s.done = true; }); toast(pick(CHEERS)); }
  save();
}

/* ---------- events ---------- */
let justDragged = false;
document.addEventListener('click', e => {
  if (justDragged) { justDragged = false; e.preventDefault(); e.stopPropagation(); }
}, true);

document.addEventListener('click', e => {
  if (e.target.matches('[data-overlay]')) { if (!(ui.modal && ui.modal.type === 'timer')) closeModal(); return; }
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;

  if (d.view) { ui.view = d.view; ui.sheet = false; render(); return; }
  if (d.week !== undefined) {
    const n = Number(d.week);
    if (n === 0) { ui.weekStart = mondayOf(todayISO()); ui.selDay = todayISO(); }
    else { ui.weekStart = addDays(ui.weekStart, 7 * n); ui.selDay = addDays(ui.selDay, 7 * n); }
    render(); return;
  }
  if (d.sel) { ui.selDay = d.sel; render(); return; }
  if (d.sheet !== undefined) { ui.sheet = !ui.sheet; render(); return; }
  if (d.clearDone !== undefined) {
    // finished tasks linked to a goal stay saved (so the goal keeps its progress), they just leave the list
    state.tasks = state.tasks.filter(t => t.date || !t.done || t.goalId);
    state.tasks.forEach(t => { if (!t.date && t.done) t.archived = true; });
    save(); render(); return;
  }
  if (d.close !== undefined) { closeModal(); return; }

  if (d.open) { openModal({ type: 'task', id: d.open }); return; }
  if (d.toggle) { toggleTask(d.toggle); render(); if (ui.modal) renderModal(); return; }

  if (d.checkin) {
    const res = toggleCheckin(d.checkin, d.date);
    render();
    if (res === 'celebrate') openModal({ type: 'celebrate', id: d.checkin, month: monthKey(d.date) });
    else if (ui.modal) renderModal();
    return;
  }

  if (d.routine) { openModal({ type: 'routine', kind: d.routine, date: d.date, edit: false }); return; }
  if (d.rtoggle) {
    const log = editLog(d.rtoggle, d.date);
    log.done = !log.done;
    let party = null;
    if (log.done) {
      state.routines[d.rtoggle].items.forEach(i => { log.checked[i.id] = true; });
      habitsFor(d.rtoggle, d.date).forEach(g => { if (!g.checkins[d.date] && toggleCheckin(g.id, d.date) === 'celebrate') party = g.id; });
      log.done = true;
      toast(`${routineIcon(d.rtoggle)} ${routineName(d.rtoggle)} done!`);
    } else {
      log.checked = {};
    }
    save(); render();
    if (party) openModal({ type: 'celebrate', id: party, month: monthKey(d.date) });
    return;
  }

  /* task modal */
  if (ui.modal && ui.modal.type === 'task') {
    const t = task(ui.modal.id);
    if (d.tact === 'to-dump') { moveTask(t.id, null); renderModal(); render(); return; }
    if (d.tact === 'clear-time') { t.time = null; save(); renderModal(); render(); return; }
    if (d.tact === 'delete') { if (!confirmDelete(el)) return; state.tasks = state.tasks.filter(x => x.id !== t.id); save(); closeModal(); toast('Task deleted'); return; }
    if (d.tact === 'start') { startTimer(t.id); return; }
    if (d.subToggle) {
      const s = t.subtasks.find(x => x.id === d.subToggle);
      s.done = !s.done;
      const wasDone = t.done;
      t.done = t.subtasks.every(x => x.done);
      if (t.done && !wasDone) toast('Every step done. Task complete! 🎉');
      save(); renderModal(); render(); return;
    }
    if (d.subDel) { t.subtasks = t.subtasks.filter(x => x.id !== d.subDel); if (t.subtasks.length && t.subtasks.every(x => x.done)) t.done = true; save(); renderModal(); render(); return; }
  }

  /* routine modal */
  if (ui.modal && ui.modal.type === 'routine') {
    const { kind, date } = ui.modal, r = state.routines[kind];
    if (d.ract === 'edit') { ui.modal.edit = true; renderModal(); return; }
    if (d.ract === 'done-editing') { ui.modal.edit = false; renderModal(); render(); return; }
    if (d.ract === 'make-default') {
      r.defaultTime = routineTime(kind, date);
      Object.keys(state.routineTimes).forEach(k => { if (state.routineTimes[k][kind] === r.defaultTime) delete state.routineTimes[k][kind]; });
      save(); renderModal(); render(); toast('Saved as the default time'); return;
    }
    if (d.ract === 'reset-time') { delete state.routineTimes[date][kind]; save(); renderModal(); render(); return; }
    if (d.ritemToggle) {
      const log = editLog(kind, date);
      log.checked[d.ritemToggle] = !log.checked[d.ritemToggle];
      const was = log.done;
      const steps = routineSteps(kind, date);
      log.done = steps.length > 0 && steps.every(x => x.done);
      if (log.done && !was) toast(`${routineIcon(kind)} ${routineName(kind)} done!`);
      save(); renderModal(); render(); return;
    }
    if (d.ritemDel) { r.items = r.items.filter(i => i.id !== d.ritemDel); save(); renderModal(); render(); return; }
    if (d.ritemMove) {
      const i = r.items.findIndex(x => x.id === d.ritemMove), j = i + Number(d.dir);
      if (j >= 0 && j < r.items.length) { [r.items[i], r.items[j]] = [r.items[j], r.items[i]]; save(); renderModal(); }
      return;
    }
  }

  /* goals */
  if (d.newGoal !== undefined) {
    const g = { id: uid(), type: 'project', title: 'New goal', category: CATEGORIES[0], color: SWATCHES[state.goals.length % SWATCHES.length], reward: '', paused: false, achieved: false, createdAt: todayISO() };
    state.goals.push(g); save(); render();
    openModal({ type: 'goal', id: g.id });
    const ti = document.querySelector('.title-input'); if (ti) { ti.focus(); ti.select(); }
    return;
  }
  if (d.goal) { openModal({ type: 'goal', id: d.goal }); return; }
  if (ui.modal && ui.modal.type === 'goal') {
    const g = goal(ui.modal.id);
    if (d.swatch) { g.color = d.swatch; save(); renderModal(); render(); return; }
    if (d.gtype) { g.type = d.gtype; if (g.type === 'habit') setupHabit(g, !g.target); save(); renderModal(); render(); return; }
    if (d.hday !== undefined) {
      const i = Number(d.hday);
      g.days = g.days.includes(i) ? g.days.filter(x => x !== i) : [...g.days, i].sort();
      save(); renderModal(); render(); return;
    }
    if (d.gact === 'pause') { g.paused = !g.paused; save(); renderModal(); render(); return; }
    if (d.gact === 'achieve') { g.achieved = true; g.paused = false; save(); render(); openModal({ type: 'celebrate', id: g.id }); return; }
    if (d.gact === 'unachieve') { g.achieved = false; save(); renderModal(); render(); return; }
    if (d.gact === 'delete') {
      if (!confirmDelete(el)) return;
      state.tasks.forEach(t => { if (t.goalId === g.id) t.goalId = null; });
      state.goals = state.goals.filter(x => x.id !== g.id); save(); closeModal(); toast('Goal deleted'); return;
    }
  }

  /* timer */
  if (d.timer) {
    if (!timer) { closeModal(); return; }
    if (d.timer === 'pause') {
      if (timer.paused) { timer.endAt = Date.now() + timer.remaining * 1000; timer.paused = false; }
      else timer.paused = true;
      renderModal(); return;
    }
    if (d.timer === 'add') { timer.total += 300; timer.remaining += 300; timer.endAt += 300000; renderModal(); return; }
    if (d.timer === 'stop') { closeModal(); toast('Starting at all still counts 💜'); return; }
    if (d.timer === 'keep') { closeModal(); toast("You've got this 💪"); return; }
    if (d.timer === 'stop-ok') { closeModal(); toast("Starting counts. That's a win."); return; }
    if (d.timer === 'complete') { const t = task(timer.taskId); if (t && !t.done) toggleTask(t.id); closeModal(); return; }
  }
});

// two taps to delete a goal (no browser pop-ups)
function confirmDelete(btn) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1';
  btn.textContent = 'Tap again to delete';
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Delete'; } }, 3000);
  return false;
}

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, input = f.querySelector('input'), val = (input.value || '').trim();
  if (!val) return;
  const kind = f.dataset.form;
  if (kind === 'add') {
    const key = f.dataset.key;
    addTask(val, key === 'dump' ? null : key);
    render();
    const again = document.querySelector(`[data-form="add"][data-key="${key}"] input`);
    if (again) again.focus();
    return;
  }
  if (kind === 'sub-add') {
    const t = task(ui.modal.id);
    t.subtasks.push({ id: uid(), title: val, done: false });
    t.done = false;
    save(); renderModal(); render();
    document.querySelector('[data-form="sub-add"] input').focus();
    return;
  }
  if (kind === 'ritem-add') {
    state.routines[ui.modal.kind].items.push({ id: uid(), title: val });
    ui.modal.edit = true;
    save(); renderModal(); render();
    document.querySelector('[data-form="ritem-add"] input').focus();
    return;
  }
  if (kind === 'gtask-add') {
    addTask(val, null, { goalId: ui.modal.id });
    renderModal(); render();
    document.querySelector('[data-form="gtask-add"] input').focus();
  }
});

function onField(e) {
  const el = e.target, d = el.dataset, m = ui.modal;
  if (!m) return;
  if (d.tfield && m.type === 'task') {
    const t = task(m.id);
    if (d.tfield === 'title') { t.title = el.value.replace(/\n/g, ' '); save(); render(); return; }
    if (e.type !== 'change') return;
    if (d.tfield === 'date') { moveTask(t.id, el.value || null); renderModal(); render(); return; }
    if (d.tfield === 'time') { t.time = el.value || null; save(); renderModal(); render(); return; }
    if (d.tfield === 'goalId') { t.goalId = el.value || null; save(); render(); return; }
  }
  if (d.subEdit && m.type === 'task') {
    const s = task(m.id).subtasks.find(x => x.id === d.subEdit);
    if (s) { s.title = el.value; save(); }
    return;
  }
  if (m.type === 'routine') {
    const r = state.routines[m.kind];
    if (d.ritemEdit) { const it = r.items.find(x => x.id === d.ritemEdit); if (it) { it.title = el.value; save(); } return; }
    if (d.rfield === 'time' && e.type === 'change') {
      if (!r.defaultTime && el.value) r.defaultTime = el.value; // first time set becomes the default
      else {
        state.routineTimes[m.date] = state.routineTimes[m.date] || {};
        if (el.value === r.defaultTime) delete state.routineTimes[m.date][m.kind];
        else state.routineTimes[m.date][m.kind] = el.value;
      }
      save(); renderModal(); render(); return;
    }
  }
  if (d.gfield && m.type === 'goal') {
    const g = goal(m.id);
    if (d.gfield === 'title' || d.gfield === 'reward') { g[d.gfield] = el.value.replace(/\n/g, ' '); save(); render(); return; }
    if (d.gfield === 'category' && e.type === 'change') { g.category = el.value; save(); render(); return; }
    if (d.gfield === 'place' && e.type === 'change') { g.place = el.value; save(); renderModal(); render(); return; }
    if (d.gfield === 'target' && e.type === 'change') {
      g.target = Math.min(31, Math.max(1, parseInt(el.value, 10) || 1));
      save(); renderModal(); render(); return;
    }
    if (d.gfield === 'color') { g.color = el.value; save(); render(); if (e.type === 'change') renderModal(); return; }
  }
}
document.addEventListener('input', onField);
document.addEventListener('change', onField);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.modal && !drag) closeModal();
  if (e.key === 'Enter' && e.target.matches('textarea.title-input')) { e.preventDefault(); e.target.blur(); }
});

/* ---------- drag and drop (mouse + touch) ---------- */
let drag = null, pending = null;

document.addEventListener('pointerdown', e => {
  justDragged = false;
  if (e.button > 0 || ui.modal) return;
  const li = e.target.closest('li.task[data-id]');
  if (!li) return;
  if (e.target.closest('[data-grip]')) { e.preventDefault(); startDrag(li, e); return; }
  if (e.pointerType === 'mouse' && !e.target.closest('.check')) pending = { li, x: e.clientX, y: e.clientY };
});

document.addEventListener('pointermove', e => {
  if (pending && !drag && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 6) {
    startDrag(pending.li, e); pending = null;
  }
  if (drag) { e.preventDefault(); moveDrag(e.clientX, e.clientY); }
}, { passive: false });

document.addEventListener('pointerup', () => { pending = null; if (drag) endDrag(false); });
document.addEventListener('pointercancel', () => { pending = null; if (drag) endDrag(true); });

function startDrag(li, e) {
  const rect = li.getBoundingClientRect();
  const ghost = li.cloneNode(true);
  ghost.classList.add('drag-ghost');
  ghost.style.width = rect.width + 'px';
  ghost.style.left = rect.left + 'px';
  ghost.style.top = rect.top + 'px';
  document.body.appendChild(ghost);
  const ph = document.createElement('li');
  ph.className = 'placeholder';
  ph.style.height = rect.height + 'px';
  li.after(ph);
  li.classList.add('dragging');
  drag = { id: li.dataset.id, li, ghost, ph, offX: e.clientX - rect.left, offY: e.clientY - rect.top, target: null };
  document.body.classList.add('is-dragging');
  if (navigator.vibrate) navigator.vibrate(15);
  moveDrag(e.clientX, e.clientY);
}

function moveDrag(x, y) {
  drag.ghost.style.left = (x - drag.offX) + 'px';
  drag.ghost.style.top = (y - drag.offY) + 'px';
  document.querySelectorAll('.drop-hover').forEach(n => n.classList.remove('drop-hover'));

  const el = document.elementFromPoint(x, y);
  const dayTarget = el && el.closest('[data-drop-day]');
  let list = el && el.closest('[data-drop]');
  if (!list && el) {
    const box = el.closest('.day, .dump');
    if (box) list = box.querySelector('[data-drop]');
  }
  if (dayTarget) {
    dayTarget.classList.add('drop-hover');
    drag.ph.remove();
    drag.target = { kind: 'day', key: dayTarget.dataset.dropDay };
  } else if (list) {
    placePlaceholder(list, y);
    drag.target = { kind: 'list', key: list.dataset.drop, list };
  } else {
    drag.target = null;
  }
  autoScroll(el, y);
}

function placePlaceholder(list, y) {
  const items = [...list.children].filter(c => c.matches('li.task') && !c.classList.contains('dragging'));
  let before = null;
  for (const it of items) {
    const r = it.getBoundingClientRect();
    if (y < r.top + r.height / 2) { before = it; break; }
  }
  if (before) list.insertBefore(drag.ph, before); else list.appendChild(drag.ph);
}

function autoScroll(el, y) {
  const edge = 56, speed = 14;
  const scroller = el && el.closest('.dump');
  if (scroller && scroller.scrollHeight > scroller.clientHeight) {
    const r = scroller.getBoundingClientRect();
    if (y < r.top + edge) scroller.scrollTop -= speed;
    else if (y > r.bottom - edge) scroller.scrollTop += speed;
    return;
  }
  if (y < edge) window.scrollBy(0, -speed);
  else if (y > window.innerHeight - edge) window.scrollBy(0, speed);
}

function endDrag(cancel) {
  const d = drag;
  drag = null;
  document.body.classList.remove('is-dragging');
  d.ghost.remove();
  document.querySelectorAll('.drop-hover').forEach(n => n.classList.remove('drop-hover'));
  if (!cancel && d.target) {
    if (d.target.kind === 'list') {
      const ids = [];
      for (const c of d.target.list.children) {
        if (c === d.ph) ids.push(d.id);
        else if (c.dataset && c.dataset.id && c.dataset.id !== d.id) ids.push(c.dataset.id);
      }
      moveTask(d.id, d.target.key === 'dump' ? null : d.target.key, ids);
    } else {
      const before = task(d.id).date;
      moveTask(d.id, d.target.key, null);
      if (before !== d.target.key) toast(`Moved to ${DOW_LONG[dowIndex(d.target.key)]}`);
    }
  }
  justDragged = true;
  setTimeout(() => { justDragged = false; }, 50);
  render();
}

/* ---------- home screen icon ----------
   iPhones need a PNG icon, so we draw one from icon.svg. */
function makeTouchIcon() {
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 180;
      c.getContext('2d').drawImage(img, 0, 0, 180, 180);
      document.getElementById('touch-icon').href = c.toDataURL('image/png');
    } catch (e) { /* keep the svg */ }
  };
  img.src = 'icon.svg';
}
makeTouchIcon();

/* ---------- start up ---------- */
mq.addEventListener('change', render);

function checkNewDay() {
  if (todayISO() !== ui.lastToday) {
    const moved = rollover();
    ui.lastToday = todayISO();
    if (!drag) render();
    if (moved) toast(`${moved} unfinished task${moved > 1 ? 's' : ''} moved back to your master list`);
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });
setInterval(checkNewDay, 60000);

const movedAtStart = rollover();
render();
if (movedAtStart) setTimeout(() => toast(`${movedAtStart} unfinished task${movedAtStart > 1 ? 's' : ''} moved back to your master list`), 400);
