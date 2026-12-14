'use strict';

/* =========================================================
   Get It Together — v5 (sync + Google Calendar)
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
    snoozes: [],      // [{ taskId, at }]  snoozed "time to start" reminders
    events: [],       // [{ id, title, date, start, end, location, ready, leave }]
    settings: { morning: true, night: true, gcalUrl: '', gcalRemind: true },
    gcalExtras: {},   // { googleEventId: { ready, leave } }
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
  s.settings = Object.assign({ morning: true, night: true, gcalUrl: '', gcalRemind: true }, s.settings);
  s.events = s.events || [];
  s.gcalExtras = s.gcalExtras || {};
  s.snoozes = s.snoozes || [];
  s.goals.forEach(g => {
    if (!g.type) g.type = 'project';
    if (!g.createdAt) g.createdAt = todayISO();
    if (g.type === 'habit') setupHabit(g, false);
  });
  return s;
}
function writeLocal() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}
function save() {
  writeLocal();
  queueSync();
  queuePush();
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
const habitPlace = g => ((g.place === 'morning' || g.place === 'night') && !state.settings[g.place] ? 'planner' : g.place);
function habitsFor(place, date) {
  return state.goals.filter(g => activeHabit(g) && habitPlace(g) === place && g.days.includes(dowIndex(date)) && date >= (g.createdAt || ''));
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

/* events: things that happen at a time (not checked off). Optional get-ready / leave-by times. */
const evById = id => (String(id).startsWith('g:') ? gcalEvents().find(e => e.id === id) : (state.events || []).find(e => e.id === id));
const eventsOn = date => [...(state.events || []).filter(e => e.date === date), ...gcalEvents().filter(e => e.date === date)];
function addMins(time, mins) {
  const [h, m] = time.split(':').map(Number);
  const t = ((h * 60 + m + mins) % 1440 + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}
// The reminders an event sends (used for notifications and for the preview in the event screen)
function eventReminders(e) {
  const name = e.title || 'your event', out = [];
  const where = e.location ? ` Heading to ${e.location}.` : '';
  if (e.ready) out.push({ time: e.ready, offset: 0, title: `🪞 Start getting ready for ${name}`, body: e.start ? `It starts at ${fmtTime(e.start)}.` : '' });
  if (e.leave) {
    out.push({ time: e.leave, offset: -10, title: `🚗 Leave for ${name} in 10 minutes`, body: `Leave by ${fmtTime(e.leave)}.${where}` });
    out.push({ time: e.leave, offset: 0, title: `🚗 Time to leave for ${name}`, body: where.trim() });
  } else if (e.start) {
    out.push({ time: e.start, offset: -10, title: `📅 ${name} starts in 10 minutes`, body: e.location ? `At ${e.location}.` : `Starts at ${fmtTime(e.start)}.` });
  }
  return out;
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
  else if (ui.view === 'settings') body = settingsView();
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
    <div class="brand"><span class="logo">✓</span><h1>Get It <em>Together</em></h1>
      <button class="bell ${notif.on ? 'on' : ''}" data-notif aria-label="Notifications">${notif.on ? '🔔' : '🔕'}</button>
      <button class="bell gear ${ui.view === 'settings' ? 'on' : ''}" data-view="${ui.view === 'settings' ? 'week' : 'settings'}" aria-label="Settings">⚙️</button></div>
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

function eventRow(e) {
  const bits = [];
  if (e.ready) bits.push(`🪞 ${fmtTime(e.ready)}`);
  if (e.leave) bits.push(`🚗 ${fmtTime(e.leave)}`);
  return `
  <li class="event ${e.google ? 'google' : ''}">
    <span class="grip r-icon" aria-hidden="true">${e.google ? '🗓️' : '📅'}</span>
    <button class="task-main" data-event="${esc(e.id)}">
      <span class="label">${e.start ? `<span class="time">${fmtTime(e.start)}</span> ` : ''}${esc(e.title || 'Untitled event')}</span>
      ${bits.length ? `<span class="ev-meta">${bits.join(' · ')}</span>` : ''}
    </button>
  </li>`;
}
// all-day events, then timed tasks + timed events in time order, then untimed tasks
function dayItems(date) {
  const tasks = tasksForDay(date);
  const evs = eventsOn(date);
  const timed = [
    ...evs.filter(e => e.start).map(e => ({ k: e.start, html: eventRow(e) })),
    ...tasks.filter(t => t.time).map(t => ({ k: t.time, html: taskRow(t) })),
  ].sort((a, b) => a.k.localeCompare(b.k));
  return evs.filter(e => !e.start).map(eventRow).join('') + timed.map(x => x.html).join('') + tasks.filter(t => !t.time).map(taskRow).join('');
}

function dayColumn(date) {
  const { num, dow } = dayLabel(date), t = todayISO();
  return `
  <section class="day ${date === t ? 'today' : ''} ${date < t ? 'past' : ''}">
    <header class="day-head" data-drop-day="${date}"><span class="num">${num}</span><span class="dow">${dow}</span></header>
    ${state.settings.morning ? `<ul class="list routines">${routineRow('morning', date)}</ul>` : ''}
    ${habitsFor('planner', date).length ? `<ul class="list habits">${habitsFor('planner', date).map(g => habitRow(g, date)).join('')}</ul>` : ''}
    <ul class="list" data-drop="${date}">${dayItems(date)}</ul>
    ${state.settings.night ? `<ul class="list routines">${routineRow('night', date)}</ul>` : ''}
    <div class="add-row">
      <form class="quick-add" data-form="add" data-key="${date}">
        <input name="t" placeholder="+ Add task" autocomplete="off" enterkeyhint="done" aria-label="Add a task to ${dow}">
      </form>
      <button class="add-ev" data-new-event="${date}" aria-label="Add an event on ${dow}">+ Event</button>
    </div>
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
    const has = state.tasks.some(t => t.date === d && !t.done) || eventsOn(d).length > 0;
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

function settingsView() {
  const sw = (key, label, desc) => `
    <button class="setting" data-setting="${key}" role="switch" aria-checked="${state.settings[key]}">
      <span><strong>${label}</strong><small>${desc}</small></span>
      <span class="switch ${state.settings[key] ? 'on' : ''}"></span>
    </button>`;
  return `
  <main class="settings">
    <h2>Settings</h2>
    <section class="card">
      <h3>Routines</h3>
      ${sw('morning', '☀️ Morning routine', 'Shows first on every day')}
      ${sw('night', '🌙 Night routine', 'Shows last on every day')}
      <p class="hint">Turning a routine off hides it and its reminders. Your steps stay saved if you turn it back on. Habits you put in a hidden routine show on the planner instead.</p>
    </section>
    <section class="card">
      <h3>Notifications</h3>
      <button class="setting" data-notif>
        <span><strong>${notif.on ? '🔔 On' : '🔕 Off'}</strong><small>Reminders for timed tasks, routines and events</small></span>
        <span class="chev">›</span>
      </button>
    </section>
    <section class="card">
      <h3>🔄 Sync between devices</h3>
      ${syncCard()}
    </section>
    <section class="card">
      <h3>🗓️ Google Calendar</h3>
      ${gcalCard()}
    </section>
  </main>`;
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
  if (m.type === 'notif') inner = notifModal();
  if (m.type === 'event') { const ev = evById(m.id); if (!ev) { ui.modal = null; root.innerHTML = ''; document.body.classList.remove('modal-open'); return; } inner = eventModal(ev); }
  if (m.type === 'start') { const t = task(m.id); if (!t) { ui.modal = null; root.innerHTML = ''; document.body.classList.remove('modal-open'); return; } inner = startModal(t); }
  const prev = root.querySelector('.modal');
  const scroll = prev ? prev.scrollTop : 0;
  const anim = m.fresh ? 'anim' : '';
  m.fresh = false;
  root.innerHTML = `<div class="overlay ${m.type === 'timer' || m.type === 'start' ? 'dark' : ''} ${anim}" data-overlay><div class="modal m-${m.type} ${anim}" role="dialog" aria-modal="true">${inner}</div></div>`;
  if (!anim) root.querySelector('.modal').scrollTop = scroll;
  document.body.classList.add('modal-open');
}
function openModal(m) { m.fresh = true; ui.modal = m; renderModal(); }
function closeModal() {
  if (ui.modal && ui.modal.type === 'timer') stopTimer();
  if (ui.modal && ui.modal.type === 'event') {
    const ev = evById(ui.modal.id);
    if (ev && !ev.title.trim()) { state.events = state.events.filter(x => x.id !== ev.id); save(); }
  }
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

function eventModal(e) {
  const warn = [];
  if (e.start && e.ready && e.ready > e.start) warn.push('Your get-ready time is after the event starts.');
  if (e.start && e.leave && e.leave > e.start) warn.push('Your leave-by time is after the event starts.');
  if (e.ready && e.leave && e.ready > e.leave) warn.push('Your get-ready time is after your leave-by time.');
  if (e.start && e.end && e.end < e.start) warn.push('The end time is before the start time.');
  const rem = e.google && !e.ready && !e.leave && !state.settings.gcalRemind ? [] : eventReminders(e);
  const clear = f => (e[f] ? `<button class="chip" data-eclear="${f}">Clear</button>` : '');
  if (e.google) {
    return `
  <div class="m-head">
    <div class="r-title"><h3>${esc(e.title)}</h3></div>
    <button class="x" data-close aria-label="Close">✕</button>
  </div>
  <p class="kind-tag">🗓️ From Google Calendar</p>
  <div class="fields">
    <div class="field"><span>Day</span><div class="inline ro">${longDay(e.date)}</div></div>
    <div class="field"><span>Time</span><div class="inline ro">${e.start ? `${fmtTime(e.start)}${e.end ? ` – ${fmtTime(e.end)}` : ''}` : 'All day'}</div></div>
    ${e.location ? `<div class="field"><span>Where</span><div class="inline ro">${esc(e.location)}</div></div>` : ''}
    <div class="field"><span>🪞 Get ready</span><div class="inline"><input type="time" data-efield="ready" value="${e.ready || ''}" aria-label="Start getting ready at">${clear('ready')}<small>optional</small></div></div>
    <div class="field"><span>🚗 Leave by</span><div class="inline"><input type="time" data-efield="leave" value="${e.leave || ''}" aria-label="Leave by">${clear('leave')}<small>optional</small></div></div>
  </div>
  <p class="hint">To change the name or time, edit it in Google Calendar. Your get-ready and leave-by times are saved here.</p>
  ${rem.length ? `
  <div class="steps">
    <h4>Reminders you'll get</h4>
    <ul class="rem-list">${rem.map(r => `<li><span class="time">${fmtTime(addMins(r.time, r.offset))}</span> ${esc(r.title)}</li>`).join('')}</ul>
  </div>` : ''}
  <div class="m-actions"><button class="btn primary" data-close>Done</button></div>`;
  }
  return `
  <div class="m-head">
    <textarea class="title-input" data-efield="title" rows="1" placeholder="Event name" aria-label="Event name">${esc(e.title)}</textarea>
    <button class="x" data-close aria-label="Close">✕</button>
  </div>
  <p class="kind-tag">📅 Event</p>
  <div class="fields">
    <div class="field"><span>Day</span><div class="inline"><input type="date" data-efield="date" value="${e.date}" aria-label="Day"></div></div>
    <div class="field"><span>Starts</span><div class="inline"><input type="time" data-efield="start" value="${e.start || ''}" aria-label="Start time">${clear('start')}</div></div>
    <div class="field"><span>Ends</span><div class="inline"><input type="time" data-efield="end" value="${e.end || ''}" aria-label="End time">${clear('end')}<small>optional</small></div></div>
    <div class="field"><span>Where</span><div class="inline"><input class="grow" data-efield="location" value="${esc(e.location)}" placeholder="Optional" aria-label="Location"></div></div>
    <div class="field"><span>🪞 Get ready</span><div class="inline"><input type="time" data-efield="ready" value="${e.ready || ''}" aria-label="Start getting ready at">${clear('ready')}<small>optional</small></div></div>
    <div class="field"><span>🚗 Leave by</span><div class="inline"><input type="time" data-efield="leave" value="${e.leave || ''}" aria-label="Leave by">${clear('leave')}<small>optional</small></div></div>
  </div>
  ${warn.map(w => `<p class="missed-note">${w}</p>`).join('')}
  ${rem.length ? `
  <div class="steps">
    <h4>Reminders you'll get</h4>
    <ul class="rem-list">${rem.map(r => `<li><span class="time">${fmtTime(addMins(r.time, r.offset))}</span> ${esc(r.title)}</li>`).join('')}</ul>
    ${!notif.on ? '<p class="hint">Notifications are off. Turn them on with the 🔕 button to get these.</p>' : ''}
  </div>` : '<p class="hint" style="margin-top:14px">Add a start time to get a reminder 10 minutes before.</p>'}
  <div class="m-actions">
    <button class="btn primary" data-close>Done</button>
    <button class="btn ghost danger" data-eact="delete">Delete event</button>
  </div>`;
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
function toast(msg, withUndo = false) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button class="undo" data-undo>Undo</button>' : ''}`;
  el.classList.toggle('has-action', withUndo);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); el.classList.remove('has-action'); }, withUndo ? 5000 : 2200);
}

/* ---------- undo: keep a copy of everything right before a delete or move ---------- */
let undoSnap = null;
const snapshot = () => { undoSnap = JSON.stringify(state); };
function undo() {
  if (!undoSnap) return;
  state = migrate(JSON.parse(undoSnap));
  undoSnap = null;
  ui.modal = null; renderModal();
  save(); render();
  toast('↩️ Undone');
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
    snapshot();
    setTimeout(() => toast('Cleared finished tasks', true), 0);
    // finished tasks linked to a goal stay saved (so the goal keeps its progress), they just leave the list
    state.tasks = state.tasks.filter(t => t.date || !t.done || t.goalId);
    state.tasks.forEach(t => { if (!t.date && t.done) t.archived = true; });
    save(); render(); return;
  }
  if (d.close !== undefined) { closeModal(); return; }

  if (d.open) { openModal({ type: 'task', id: d.open }); return; }
  if (d.toggle) { toggleTask(d.toggle); render(); if (ui.modal) renderModal(); return; }

  if (d.undo !== undefined) { undo(); return; }
  if (d.syncact) { syncAction(d.syncact, el); return; }
  if (d.gcalact === 'refresh') { gcal.error = null; loadCalendar(true); toast('Refreshing your calendar…'); return; }
  if (d.gcalact === 'disconnect') {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to disconnect'; return; }
    state.settings.gcalUrl = ''; gcal = {}; saveGcal(); save(); render(); toast('Google Calendar disconnected'); return;
  }
  if (d.setting) { state.settings[d.setting] = !state.settings[d.setting]; save(); render(); return; }
  if (d.newEvent) {
    const ev = { id: uid(), title: '', date: d.newEvent, start: '', end: '', location: '', ready: '', leave: '' };
    state.events.push(ev);
    openModal({ type: 'event', id: ev.id });
    const ti = document.querySelector('.title-input'); if (ti) ti.focus();
    return;
  }
  if (d.event) { openModal({ type: 'event', id: d.event }); return; }
  if (ui.modal && ui.modal.type === 'event') {
    const ev = evById(ui.modal.id);
    if (d.eclear && ev.google) {
      const x = state.gcalExtras[ev.id] || {};
      x[d.eclear] = '';
      if (!x.ready && !x.leave) delete state.gcalExtras[ev.id]; else state.gcalExtras[ev.id] = x;
      save(); renderModal(); render(); return;
    }
    if (d.eclear) { ev[d.eclear] = ''; save(); renderModal(); render(); return; }
    if (d.eact === 'delete') {
      snapshot();
      state.events = state.events.filter(x => x.id !== ev.id);
      ui.modal = null; save(); renderModal(); render();
      toast('Event deleted', true); return;
    }
  }
  if (d.notif !== undefined) { openModal({ type: 'notif' }); return; }
  if (d.nact) { notifAction(d.nact, el); return; }
  if (d.startact && ui.modal && ui.modal.type === 'start') {
    const t = task(ui.modal.id);
    if (d.startact === 'now') { t.snoozes = 0; clearSnooze(t.id); save(); startTimer(t.id); return; }
    if (d.startact === 'snooze') {
      const at = new Date(Date.now() + 15 * 60000);
      t.snoozes = (t.snoozes || 0) + 1;
      clearSnooze(t.id);
      state.snoozes.push({ taskId: t.id, at: at.toISOString() });
      save(); syncNow();
      closeModal();
      toast(notif.on ? `😴 Okay. I'll remind you at ${fmtTime(`${pad(at.getHours())}:${pad(at.getMinutes())}`)}` : 'Snoozed. Turn on notifications (🔕) to get the reminder.');
      return;
    }
  }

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
    if (d.tact === 'to-dump') { snapshot(); moveTask(t.id, null); renderModal(); render(); toast('Moved to your master list', true); return; }
    if (d.tact === 'clear-time') { t.time = null; save(); renderModal(); render(); return; }
    if (d.tact === 'delete') { snapshot(); state.tasks = state.tasks.filter(x => x.id !== t.id); save(); closeModal(); toast('Task deleted', true); return; }
    if (d.tact === 'start') { startTimer(t.id); return; }
    if (d.subToggle) {
      const s = t.subtasks.find(x => x.id === d.subToggle);
      s.done = !s.done;
      const wasDone = t.done;
      t.done = t.subtasks.every(x => x.done);
      if (t.done && !wasDone) toast('Every step done. Task complete! 🎉');
      save(); renderModal(); render(); return;
    }
    if (d.subDel) { snapshot(); toast('Step deleted', true); t.subtasks = t.subtasks.filter(x => x.id !== d.subDel); if (t.subtasks.length && t.subtasks.every(x => x.done)) t.done = true; save(); renderModal(); render(); return; }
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
    if (d.ritemDel) { snapshot(); toast('Step deleted', true); r.items = r.items.filter(i => i.id !== d.ritemDel); save(); renderModal(); render(); return; }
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
      snapshot();
      state.tasks.forEach(t => { if (t.goalId === g.id) t.goalId = null; });
      state.goals = state.goals.filter(x => x.id !== g.id); save(); closeModal(); toast('Goal deleted', true); return;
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
  if (kind === 'sync-join') { joinWithCode(val); return; }
  if (kind === 'gcal') {
    const u = val.replace(/^webcal:\/\//i, 'https://');
    if (!/^https:\/\/[^\s]+$/i.test(u) || !/(calendar\.google\.com|icloud\.com|outlook\.)/i.test(u)) {
      ui.gcalErr = "That doesn't look like a calendar link. Copy the \"Secret address in iCal format\" from Google Calendar's settings."; render(); return;
    }
    ui.gcalErr = null; state.settings.gcalUrl = u; gcal = { url: u }; saveGcal(); save(); render(); loadCalendar(true); return;
  }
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
  if (d.efield && m.type === 'event') {
    const ev = evById(m.id);
    if (!ev) return;
    if (ev.google) {
      if (e.type !== 'change' || (d.efield !== 'ready' && d.efield !== 'leave')) return;
      const x = state.gcalExtras[ev.id] = Object.assign({}, state.gcalExtras[ev.id], { [d.efield]: el.value || '' });
      if (!x.ready && !x.leave) delete state.gcalExtras[ev.id];
      save(); renderModal(); render(); return;
    }
    if (d.efield === 'title' || d.efield === 'location') { ev[d.efield] = el.value.replace(/\n/g, ' '); save(); render(); return; }
    if (e.type !== 'change') return;
    if (d.efield === 'date') { if (el.value) ev.date = el.value; }
    else ev[d.efield] = el.value || '';
    save(); renderModal(); render(); return;
  }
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
    snapshot();
    const fromDate = task(d.id).date;
    if (d.target.kind === 'list') {
      const ids = [];
      for (const c of d.target.list.children) {
        if (c === d.ph) ids.push(d.id);
        else if (c.dataset && c.dataset.id && c.dataset.id !== d.id) ids.push(c.dataset.id);
      }
      const to = d.target.key === 'dump' ? null : d.target.key;
      moveTask(d.id, to, ids);
      if (fromDate !== to) toast(to ? `Moved to ${DOW_LONG[dowIndex(to)]}` : 'Moved to your master list', true);
    } else {
      moveTask(d.id, d.target.key, null);
      if (fromDate !== d.target.key) toast(`Moved to ${DOW_LONG[dowIndex(d.target.key)]}`, true);
    }
  }
  justDragged = true;
  setTimeout(() => { justDragged = false; }, 50);
  render();
}


/* ---------- notifications ----------
   Reminders are sent by Supabase (the "sync" and "send-due" functions).
   The app sends its upcoming reminders whenever something changes. */
const SYNC_URL = 'https://mudfwqhyzobqjuwhshqf.supabase.co/functions/v1/sync';
const NOTIF_KEY = 'get-it-together-notifs';
const notif = (() => { try { return JSON.parse(localStorage.getItem(NOTIF_KEY)) || {}; } catch (e) { return {}; } })();
const saveNotif = () => { try { localStorage.setItem(NOTIF_KEY, JSON.stringify(notif)); } catch (e) { /* ignore */ } };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'open') openFromUrl(e.data.url); });
}

function b64ToBytes(b64) {
  const s = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
async function post(body) {
  const r = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(data.error || 'request failed'); err.status = r.status; throw err; }
  return data;
}
function clearSnooze(taskId) {
  state.snoozes = (state.snoozes || []).filter(s => s.taskId !== taskId);
}

// Every reminder for the next 2 weeks: 15 min heads-up + "time to start" for timed tasks and routines, plus snoozes.
function buildSchedule() {
  const now = Date.now(), items = [];
  const add = (date, time, mins, title, body, url, tag) => {
    const t = new Date(`${date}T${time}`).getTime() + mins * 60000;
    if (t > now) items.push({ send_at: new Date(t).toISOString(), title, body, url, tag });
  };
  for (let i = 0; i < 14; i++) {
    const d = addDays(todayISO(), i);
    state.tasks.filter(t => t.date === d && t.time && !t.done).forEach(t => {
      add(d, t.time, -15, `⏰ In 15 min: ${t.title}`, `Starts at ${fmtTime(t.time)}. Start wrapping up what you're doing.`, `./?start=${t.id}`, `pre-${t.id}`);
      add(d, t.time, 0, `▶ Time to start: ${t.title}`, 'Tap to start (just 5 minutes) or snooze.', `./?start=${t.id}`, `start-${t.id}`);
    });
    eventsOn(d).filter(e => e.title).forEach((e, n) => {
      if (e.google && !e.ready && !e.leave && !state.settings.gcalRemind) return;
      const key = e.google ? `g${n}-${d}` : e.id;
      eventReminders(e).forEach((r, i) => add(d, r.time, r.offset, r.title, r.body, `./?event=${encodeURIComponent(e.id)}`, `ev-${key}-${i}`));
    });
    ['morning', 'night'].forEach(k => {
      const tm = routineTime(k, d);
      if (!state.settings[k] || !tm || getLog(k, d).done) return;
      add(d, tm, -15, `${routineIcon(k)} ${routineName(k)} in 15 min`, `Starts at ${fmtTime(tm)}.`, `./?routine=${k}&date=${d}`, `pre-${k}-${d}`);
      add(d, tm, 0, `${routineIcon(k)} Time for your ${routineName(k).toLowerCase()}`, 'Tap to see your checklist.', `./?routine=${k}&date=${d}`, `start-${k}-${d}`);
    });
  }
  state.snoozes = (state.snoozes || []).filter(s => Date.parse(s.at) > now - 3600000);
  state.snoozes.forEach(s => {
    const t = task(s.taskId);
    if (!t || t.done || Date.parse(s.at) <= now) return;
    const firm = (t.snoozes || 0) >= 3;
    items.push({
      send_at: s.at,
      title: firm ? `💪 Okay, for real this time: ${t.title}` : `▶ Snooze is up: ${t.title}`,
      body: firm ? `You've snoozed this ${t.snoozes} times. Just 5 minutes. You can do 5 minutes.` : 'Tap to start or snooze again.',
      url: `./?start=${t.id}`,
      tag: `start-${t.id}`,
    });
  });
  return items;
}

let syncTimer = null;
function queueSync() {
  if (!(notif && notif.on) && !(syncInfo && syncInfo.code)) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, 2500);
}
async function syncNow() {
  clearTimeout(syncTimer);
  const device = notif.on && notif.id ? notif.id : undefined;
  if (!device && !syncInfo.code) return;
  try {
    await post({ device_id: device, account: syncInfo.code || null, items: buildSchedule() });
    notif.lastSync = Date.now(); saveNotif();
  } catch (e) {
    if (e.status === 404) { // the server forgot this phone (e.g. subscription expired): quietly sign back up
      try { await subscribeAndSync(); } catch (err) { /* ignore */ }
    }
  }
}
async function subscribeAndSync() {
  const reg = await navigator.serviceWorker.register('./sw.js');
  await navigator.serviceWorker.ready;
  const { publicKey } = await (await fetch(SYNC_URL)).json();
  let sub = await reg.pushManager.getSubscription();
  if (sub && notif.key && notif.key !== publicKey) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  notif.id = notif.id || (crypto.randomUUID ? crypto.randomUUID() : uidUUID());
  notif.key = publicKey; notif.on = true; saveNotif();
  await post({ device_id: notif.id, subscription: sub.toJSON(), account: syncInfo.code || null, items: buildSchedule() });
  notif.lastSync = Date.now(); saveNotif();
}
function uidUUID() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function notifAction(action, btn) {
  if (action === 'on') {
    btn.disabled = true; btn.textContent = 'Turning on…';
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { ui.modal.err = 'denied'; renderModal(); return; }
      await subscribeAndSync();
      ui.modal.err = null; render(); renderModal();
      toast('🔔 Notifications are on!');
    } catch (e) {
      ui.modal.err = 'failed'; renderModal();
    }
    return;
  }
  if (action === 'test') {
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      await post({ device_id: notif.id, test: true });
      toast('Test sent! It should show up within a minute.');
    } catch (e) {
      if (e.status === 404) { try { await subscribeAndSync(); await post({ device_id: notif.id, test: true }); toast('Test sent! It should show up within a minute.'); } catch (err) { toast("Couldn't send the test. Try turning notifications off and on."); } }
      else toast("Couldn't reach the server. Check your internet.");
    }
    renderModal();
    return;
  }
  if (action === 'off') {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      if (notif.id) await post({ device_id: notif.id, unsubscribe: true });
    } catch (e) { /* ignore */ }
    notif.on = false; saveNotif();
    render(); renderModal();
    toast('🔕 Notifications are off');
  }
}

function notifModal() {
  const head = `
  <div class="m-head">
    <div class="r-title"><h3>🔔 Notifications</h3></div>
    <button class="x" data-close aria-label="Close">✕</button>
  </div>`;
  const what = `
  <ul class="notif-list">
    <li>⏰ <span><strong>15 minutes before</strong> a timed task or routine, a heads-up.</span></li>
    <li>▶ <span><strong>At the start time</strong>, a nudge. Tap it to <strong>Start now</strong> or <strong>Snooze 15 min</strong>.</span></li>
    <li>📅 <span><strong>Events</strong>: a reminder to start getting ready and to leave (if you set those times), or 10 minutes before it starts.</span></li>
    <li>💡 <span>Only tasks with a time get reminders. Give a task a time to get nudged about it.</span></li>
  </ul>`;
  if (isIOS && !isStandalone()) {
    return `${head}
    <p class="hint big-hint">iPhones only allow notifications from apps on your <strong>Home Screen</strong>.</p>
    <ol class="steps-ol">
      <li>Tap the <strong>Share</strong> button in Safari (the square with an arrow).</li>
      <li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
      <li>Open Get It Together from the new icon and tap 🔕 again.</li>
    </ol>
    <p class="hint">Heads up: the Home Screen app starts fresh. Tasks you added in Safari stay in Safari.</p>`;
  }
  if (!pushSupported()) {
    return `${head}<p class="hint big-hint">This browser can't get notifications. On iPhone, update to iOS 16.4 or newer.</p>`;
  }
  if (notif.on && Notification.permission === 'granted') {
    const n = buildSchedule().length;
    return `${head}
    <p class="on-badge">✅ Notifications are on</p>
    ${what}
    <p class="hint">${n ? `${n} reminder${n > 1 ? 's' : ''} lined up for the next 2 weeks.` : 'No reminders lined up yet. Give a task or routine a time.'}</p>
    <div class="t-actions col">
      <button class="btn primary full" data-nact="test">Send me a test</button>
      <button class="btn ghost full" data-nact="off">Turn off</button>
    </div>`;
  }
  const err = ui.modal.err === 'denied'
    ? '<p class="missed-note">Notifications are blocked. Open your iPhone <strong>Settings → Notifications → Get It Together</strong> and turn on Allow Notifications, then try again.</p>'
    : ui.modal.err === 'failed' ? '<p class="missed-note">Something went wrong turning them on. Check your internet and try again.</p>' : '';
  return `${head}
  ${what}
  ${err}
  <button class="btn primary full" data-nact="on">Turn on notifications</button>`;
}

function startModal(t) {
  const next = t.subtasks.find(s => !s.done);
  const firm = (t.snoozes || 0) >= 3;
  return `
  <div class="timer-body">
    <div class="confetti">⏰</div>
    <p class="kicker">${firm ? 'No more snoozing (okay, maybe one more)' : "It's time"}</p>
    <h3>${esc(t.title)}</h3>
    ${next ? `<p class="hint">First step: <strong>${esc(next.title)}</strong></p>` : '<p class="hint">You only have to do 5 minutes.</p>'}
    <div class="t-actions col">
      <button class="btn primary full" data-startact="now">▶ Start now · 5 min</button>
      <button class="btn ghost full" data-startact="snooze">😴 Snooze 15 min</button>
      <button class="link" data-close>Not right now</button>
    </div>
  </div>`;
}

// Tapping a notification opens the app with ?start=<task> or ?routine=<kind>&date=<day>
function openFromUrl(href) {
  let q;
  try { q = new URL(href, location.href).searchParams; } catch (e) { return; }
  const start = q.get('start'), routine = q.get('routine'), date = q.get('date'), ev = q.get('event');
  if (ev && evById(ev)) {
    const e = evById(ev);
    ui.view = 'week'; ui.weekStart = mondayOf(e.date); ui.selDay = e.date; render();
    openModal({ type: 'event', id: ev });
    if (location.search) history.replaceState(null, '', location.pathname);
    return;
  }
  if (start && task(start) && !task(start).done) {
    stopTimer();
    ui.view = 'week'; render();
    openModal({ type: 'start', id: start });
  } else if (routine && date && state.routines[routine]) {
    ui.view = 'week'; ui.weekStart = mondayOf(date); ui.selDay = date; render();
    openModal({ type: 'routine', kind: routine, date, edit: false });
  }
  if (location.search) history.replaceState(null, '', location.pathname);
}

/* ---------- sync between devices ----------
   A private sync code links devices to one planner stored in Supabase (the "planner" function).
   Changes are pushed a moment after you make them; other devices pull every 30 seconds and when opened.
   If two devices change things at the same time, the changes are merged item by item. */
const API = 'https://mudfwqhyzobqjuwhshqf.supabase.co/functions/v1/';
const SYNC_KEY = 'get-it-together-sync', BASE_KEY = 'get-it-together-sync-base';
const syncInfo = (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } })();
let syncBase = (() => { try { return localStorage.getItem(BASE_KEY) || ''; } catch (e) { return ''; } })();
const saveSyncInfo = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(syncInfo)); localStorage.setItem(BASE_KEY, syncBase); } catch (e) { /* ignore */ } };
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const prettyCode = c => (normCode(c).match(/.{1,4}/g) || []).join('-');

async function api(fn, body) {
  const r = await fetch(API + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(data.error || 'request failed'); err.status = r.status; err.data = data; throw err; }
  return data;
}

// three-way merge: base = what both devices last agreed on, local = this device, server = the other device
function merge3(base, local, server) {
  const j = x => JSON.stringify(x === undefined ? null : x);
  const byId = (b, l, sv) => {
    const B = new Map((b || []).map(x => [x.id, x])), L = new Map((l || []).map(x => [x.id, x])), S = new Map((sv || []).map(x => [x.id, x]));
    const out = [], seen = new Set();
    const pick = id => {
      if (seen.has(id)) return; seen.add(id);
      const inB = B.has(id), inL = L.has(id), inS = S.has(id);
      if (inL && !inB) out.push(L.get(id));                       // made here
      else if (!inL && inB) return;                                 // deleted here
      else if (inL && inB) {
        if (j(L.get(id)) !== j(B.get(id))) out.push(L.get(id));      // changed here
        else if (inS) out.push(S.get(id));                           // maybe changed there
      } else if (inS) out.push(S.get(id));                           // made there
    };
    (sv || []).forEach(x => pick(x.id));
    (l || []).forEach(x => pick(x.id));
    return out;
  };
  const result = {};
  const keys = new Set([...Object.keys(server || {}), ...Object.keys(local || {})]);
  keys.forEach(k => {
    const b = base ? base[k] : undefined, l = local[k], sv = server[k];
    const isList = v => Array.isArray(v) && v.every(x => x && typeof x === 'object' && 'id' in x);
    if (isList(l) && (sv === undefined || isList(sv))) result[k] = byId(b, l, sv);
    else if (l && sv && typeof l === 'object' && typeof sv === 'object' && !Array.isArray(l)) {
      // objects keyed by day/id (routineLog, routineTimes, gcalExtras, settings): merge key by key
      const o = {};
      new Set([...Object.keys(sv), ...Object.keys(l)]).forEach(kk => {
        const bb = b ? b[kk] : undefined;
        const changedHere = j(l[kk]) !== j(bb);
        const v = changedHere ? l[kk] : sv[kk];
        if (v !== undefined) o[kk] = v;
      });
      result[k] = o;
    } else result[k] = j(l) !== j(b) ? l : sv;
  });
  return result;
}

function applyRemote(remote, rev) {
  const local = state;
  const clean = JSON.stringify(local) === syncBase;
  const merged = clean || !syncBase ? remote : merge3(JSON.parse(syncBase), local, remote);
  state = migrate(JSON.parse(JSON.stringify(merged)));
  syncBase = JSON.stringify(remote);
  syncInfo.rev = rev; syncInfo.lastSync = Date.now(); syncInfo.error = null;
  saveSyncInfo(); writeLocal();
  if (!clean) queuePush();
  queueSync();
  if (state.settings.gcalUrl && gcal.url !== state.settings.gcalUrl) setTimeout(() => loadCalendar(true), 0);
}

let pushTimer = null, pushing = false, pushAgain = false;
function queuePush() {
  if (!syncInfo.code) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, 1500);
}
async function pushNow() {
  clearTimeout(pushTimer);
  if (!syncInfo.code) return;
  if (pushing) { pushAgain = true; return; }
  const snap = JSON.stringify(state);
  if (snap === syncBase) return;
  pushing = true;
  try {
    const r = await api('planner', { action: 'push', code: syncInfo.code, rev: syncInfo.rev || 0, state: JSON.parse(snap) });
    syncInfo.rev = r.rev; syncInfo.lastSync = Date.now(); syncInfo.error = null;
    syncBase = snap; saveSyncInfo();
  } catch (e) {
    if (e.status === 409 && e.data && e.data.state) {
      applyRemote(e.data.state, e.data.rev);   // someone else saved first: merge and try again
      refreshViews();
      pushAgain = true;
    } else if (e.status === 404) {
      syncInfo.error = 'missing';
      saveSyncInfo();
    } else {
      syncInfo.error = 'offline'; saveSyncInfo();
    }
  } finally {
    pushing = false;
    if (pushAgain) { pushAgain = false; setTimeout(pushNow, 400); }
  }
}
async function pullNow(force) {
  if (!syncInfo.code || pushing || drag) return;
  // don't yank the screen out from under someone who's typing
  const a = document.activeElement;
  if (!force && a && a.closest && a.closest('.modal') && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  try {
    const r = await api('planner', { action: 'pull', code: syncInfo.code });
    if (r.rev === syncInfo.rev) {
      syncInfo.lastSync = Date.now(); syncInfo.error = null; saveSyncInfo();
      if (JSON.stringify(state) !== syncBase) queuePush();
      if (ui.view === 'settings') render();
      return;
    }
    applyRemote(r.state, r.rev);
    refreshViews();
  } catch (e) {
    syncInfo.error = e.status === 404 ? 'missing' : 'offline';
    saveSyncInfo();
    if (ui.view === 'settings') render();
  }
}
function refreshViews() {
  render();
  if (ui.modal) renderModal();
}
function agoText(t) {
  if (!t) return 'not yet';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} days ago`;
}
const hasRealData = () => state.tasks.some(t => !/^👋 Drag me|^Tap a task to add/.test(t.title)) || state.goals.length || state.events.length
  || state.routines.morning.items.length || state.routines.night.items.length;

async function syncAction(action, btn) {
  if (action === 'create') {
    btn.disabled = true; btn.textContent = 'Setting up…';
    try {
      const r = await api('planner', { action: 'create', state });
      syncInfo.code = r.code; syncInfo.rev = r.rev; syncInfo.lastSync = Date.now(); syncInfo.error = null;
      syncBase = JSON.stringify(state); saveSyncInfo();
      ui.syncStep = null; ui.showCode = true;
      syncNow(); render();
      toast('🔄 Sync is on!');
    } catch (e) { ui.syncErr = "Couldn't reach the server. Check your internet and try again."; render(); }
    return;
  }
  if (action === 'join') { ui.syncStep = 'join'; ui.syncErr = null; render(); const i = document.querySelector('[data-form="sync-join"] input'); if (i) i.focus(); return; }
  if (action === 'cancel') { ui.syncStep = null; ui.syncPending = null; ui.syncErr = null; render(); return; }
  if (action === 'replace' && ui.syncPending) { connectTo(ui.syncPending); return; }
  if (action === 'show') { ui.showCode = !ui.showCode; render(); return; }
  if (action === 'copy') {
    try { await navigator.clipboard.writeText(syncInfo.code); toast('📋 Copied'); } catch (e) { toast('Press and hold the code to copy it'); }
    return;
  }
  if (action === 'now') { btn.textContent = 'Syncing…'; await pushNow(); await pullNow(true); render(); toast(syncInfo.error ? "Couldn't reach the server" : '🔄 All synced'); return; }
  if (action === 'stop') {
    if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = 'Tap again to stop syncing'; return; }
    syncInfo.code = null; syncInfo.rev = 0; syncInfo.error = null; syncBase = ''; saveSyncInfo();
    ui.showCode = false;
    if (notif.on) syncNow(); // move reminders back to just this device
    render(); toast('Sync is off on this device. Your planner is still here.');
  }
}
async function joinWithCode(raw) {
  const code = prettyCode(raw);
  if (normCode(code).length !== 16) { ui.syncErr = 'Sync codes have 16 letters and numbers, like ABCD-EFGH-JKMN-PQRS.'; render(); return; }
  ui.syncErr = null; ui.syncBusy = true; render();
  try {
    const r = await api('planner', { action: 'pull', code });
    ui.syncBusy = false;
    const pending = { code, state: r.state, rev: r.rev };
    if (hasRealData()) { ui.syncPending = pending; render(); return; }
    connectTo(pending);
  } catch (e) {
    ui.syncBusy = false;
    ui.syncErr = e.status === 404 ? "That code didn't work. Double-check it and try again." : "Couldn't reach the server. Check your internet.";
    render();
  }
}
function connectTo(p) {
  syncInfo.code = p.code; syncInfo.rev = p.rev; syncInfo.lastSync = Date.now(); syncInfo.error = null;
  state = migrate(JSON.parse(JSON.stringify(p.state)));
  syncBase = JSON.stringify(p.state);
  saveSyncInfo(); writeLocal();
  ui.syncStep = null; ui.syncPending = null; ui.syncErr = null;
  syncNow(); loadCalendar(true);
  render(); toast('🔄 Connected! This device is synced.');
}

function syncCard() {
  if (syncInfo.code) {
    const status = syncInfo.error === 'missing' ? '⚠️ This sync code no longer works.'
      : syncInfo.error === 'offline' ? `⚠️ Offline. Changes will sync when you're back online. (Last synced ${agoText(syncInfo.lastSync)})`
      : `✅ Synced · ${agoText(syncInfo.lastSync)}`;
    return `
    <p class="sync-status">${status}</p>
    <div class="code-box">
      <span class="code">${ui.showCode ? esc(prettyCode(syncInfo.code)) : '••••-••••-••••-' + esc(normCode(syncInfo.code).slice(12))}</span>
      <button class="chip" data-syncact="show">${ui.showCode ? 'Hide' : 'Show'}</button>
      ${ui.showCode ? '<button class="chip" data-syncact="copy">Copy</button>' : ''}
    </div>
    <p class="hint">To add another device: open Get It Together there, go to <strong>⚙️ Settings → Sync → I have a sync code</strong>, and enter this code. Keep it private: anyone with it can see and change your planner.</p>
    <div class="btn-row">
      <button class="btn ghost" data-syncact="now">Sync now</button>
      <button class="btn ghost danger" data-syncact="stop">Stop syncing</button>
    </div>`;
  }
  if (ui.syncPending) {
    return `
    <p class="missed-note">This device already has a planner on it. Connecting will <strong>replace it</strong> with your synced planner.</p>
    <div class="btn-row">
      <button class="btn primary" data-syncact="replace">Replace and connect</button>
      <button class="btn ghost" data-syncact="cancel">Cancel</button>
    </div>`;
  }
  if (ui.syncStep === 'join') {
    return `
    <p class="hint">Enter the sync code from your other device (⚙️ Settings → Sync).</p>
    <form data-form="sync-join" class="code-form">
      <input name="t" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Sync code">
      <button class="btn primary" ${ui.syncBusy ? 'disabled' : ''}>${ui.syncBusy ? 'Checking…' : 'Connect'}</button>
    </form>
    ${ui.syncErr ? `<p class="missed-note">${ui.syncErr}</p>` : ''}
    <button class="link" data-syncact="cancel">Cancel</button>`;
  }
  return `
    <p class="hint">Use the same planner on your phone and laptop. You'll get a private sync code to enter on your other device. No account or email needed.</p>
    ${ui.syncErr ? `<p class="missed-note">${ui.syncErr}</p>` : ''}
    <div class="btn-row">
      <button class="btn primary" data-syncact="create">Start syncing</button>
      <button class="btn ghost" data-syncact="join">I have a sync code</button>
    </div>`;
}

/* ---------- Google Calendar ----------
   Reads your calendar's private iCal link through Supabase (the "calendar" function).
   Events are cached on each device; your get-ready / leave-by times for them are synced. */
const GCAL_KEY = 'get-it-together-gcal';
let gcal = (() => { try { return JSON.parse(localStorage.getItem(GCAL_KEY)) || {}; } catch (e) { return {}; } })();
const saveGcal = () => { try { localStorage.setItem(GCAL_KEY, JSON.stringify(gcal)); } catch (e) { /* ignore */ } };
function gcalEvents() {
  if (!state.settings || !state.settings.gcalUrl || gcal.url !== state.settings.gcalUrl) return [];
  return (gcal.events || []).map(e => Object.assign({}, e, { id: 'g:' + e.id, google: true }, (state.gcalExtras || {})['g:' + e.id] || {}));
}
let gcalLoading = false;
async function loadCalendar(force) {
  const url = state.settings.gcalUrl;
  if (!url || gcalLoading) return;
  if (!force && gcal.url === url && Date.now() - (gcal.fetchedAt || 0) < 15 * 60000) return;
  gcalLoading = true;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';
    const r = await api('calendar', { url, tz, from: addDays(todayISO(), -14), to: addDays(todayISO(), 60) });
    gcal = { url, events: r.events || [], fetchedAt: Date.now(), error: null };
    saveGcal();
    queueSync();
  } catch (e) {
    gcal.error = e.status === 404 ? 'notfound' : e.status === 400 ? 'badlink' : 'offline';
    saveGcal();
  } finally {
    gcalLoading = false;
    refreshViews();
  }
}
function gcalCard() {
  const url = state.settings.gcalUrl;
  if (url) {
    const ok = gcal.url === url && gcal.fetchedAt;
    const err = gcal.url === url || !ok ? gcal.error : null;
    const n = ok ? (gcal.events || []).filter(e => e.date >= todayISO()).length : 0;
    return `
    <p class="sync-status">${err === 'notfound' ? "⚠️ Google couldn't find that calendar. The link may have been reset. Paste the new secret address."
      : err === 'badlink' ? "⚠️ That link doesn't look like a calendar's secret iCal address."
      : err === 'offline' && !ok ? "⚠️ Couldn't load your calendar. Check your internet."
      : ok ? `✅ Connected · ${n} upcoming event${n === 1 ? '' : 's'} · updated ${agoText(gcal.fetchedAt)}` : 'Loading your calendar…'}</p>
    <button class="setting" data-setting="gcalRemind" role="switch" aria-checked="${state.settings.gcalRemind}">
      <span><strong>10-minute reminders</strong><small>For Google events without a leave-by time</small></span>
      <span class="switch ${state.settings.gcalRemind ? 'on' : ''}"></span>
    </button>
    <p class="hint">Tap any Google event in your planner to add a get-ready or leave-by time.</p>
    <div class="btn-row">
      <button class="btn ghost" data-gcalact="refresh">Refresh</button>
      <button class="btn ghost danger" data-gcalact="disconnect">Disconnect</button>
    </div>`;
  }
  return `
    <p class="hint">Show your Google Calendar events in your planner. You'll need your calendar's private link (Google only shows it on a computer):</p>
    <ol class="steps-ol small">
      <li>On a computer, open <strong>calendar.google.com</strong>.</li>
      <li>Click <strong>⚙️ → Settings</strong>, then click your calendar's name on the left (under "Settings for my calendars").</li>
      <li>Scroll to <strong>Integrate calendar</strong> and copy the <strong>Secret address in iCal format</strong>.</li>
      <li>Paste it here.</li>
    </ol>
    <form data-form="gcal" class="code-form">
      <input name="t" placeholder="https://calendar.google.com/calendar/ical/…" autocomplete="off" spellcheck="false" aria-label="Secret iCal address">
      <button class="btn primary">Connect</button>
    </form>
    ${ui.gcalErr ? `<p class="missed-note">${ui.gcalErr}</p>` : ''}
    <p class="hint">Keep that link private: anyone with it can see your calendar. Changes in Google show up here within about 15 minutes.</p>`;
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
openFromUrl(location.href);
if (notif.on || syncInfo.code) syncNow();
if (syncInfo.code) pullNow(true);
loadCalendar(false);
setInterval(() => { if (!document.hidden) { pullNow(false); loadCalendar(false); } }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pullNow(true); loadCalendar(false); } else pushNow(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && notif.on && Date.now() - (notif.lastSync || 0) > 6 * 3600000) syncNow(); });
if (movedAtStart) setTimeout(() => toast(`${movedAtStart} unfinished task${movedAtStart > 1 ? 's' : ''} moved back to your master list`), 400);
