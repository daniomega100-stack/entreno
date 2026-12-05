'use strict';
/* OmegaFit: rutina, dieta y progreso. Todo se guarda en este iPhone (localStorage). */
const D = window.PLAN_DATA;
const APP_VERSION = '7';
const KEY = 'omegafit.v1'; // clave nueva: empieza de cero sin las sesiones de prueba
try { localStorage.removeItem('entreno.v1'); } catch (e) {}
const LIB = Object.fromEntries(D.exercises.map(e => [e.name, e]));
const SHORT = { D1: 'Push A', D2: 'Pull A', D3: 'Legs A', D4: 'Push B', D5: 'Pull B', D6: 'Legs B' };
// ---------- rutinas ----------
// Una rutina: { id, name, cycles:[{phase, note, effort}], sessions:[{id, name, focus, warmup, approach, exercises:[{name, muscle, bold, tempo, rest, plan:[{sets, reps, rir, top} por ciclo]}]}] }
function topFromReps(r) { const m = String(r || '').match(/(\d+)\D+(\d+)/); if (m) return +m[2]; const n = String(r || '').match(/\d+/); return n ? +n[0] : null; }
function buildBaseRoutine() {
  const cyc = D.plan.map(p => ({ phase: p.phase, note: p.focus + (p.load ? ' Carga: ' + p.load : ''), effort: (D.sessions[0].cycles[String(p.cycle)] || {}).effort || '', rir: p.rirBasic + ' / ' + p.rirIso, reps: p.repsBasic + ' / ' + p.repsIso }));
  return {
    id: 'base', name: 'Hipertrofia PPL · 8 ciclos', builtIn: true, cycles: cyc,
    sessions: D.sessions.map(s => ({
      id: s.id, name: SHORT[s.id], focus: s.subtitle.replace(/^Día \d del ciclo · /, ''), warmup: s.warmup, approach: s.approach,
      exercises: s.cycles['1'].exercises.map((e, i) => ({
        name: e.name, muscle: e.muscle, bold: e.bold, tempo: e.tempo, rest: e.rest,
        plan: cyc.map((_, ci) => { const x = s.cycles[String(ci + 1)].exercises[i]; return { sets: x.sets, reps: x.reps, rir: x.rir, top: x.top }; })
      }))
    }))
  };
}
function R() { return S.routines.find(r => r.id === S.activeRoutine) || S.routines[0]; }
function SESS() { return R().sessions; }
function NC() { return R().cycles.length; }
function sessBy(id, r) { return (r || R()).sessions.find(s => s.id === id); }
function sname(id, w) { const s = sessBy(id) || (S.routines.map(r => sessBy(id, r)).find(Boolean)); return (w && w.sessionName) || (s ? s.name : id); }
function cyclePlan(e, cycle) { return e.plan[Math.min(cycle, e.plan.length) - 1] || e.plan[e.plan.length - 1]; }
const KEY_LIFTS = ['Press inclinado con mancuernas', 'Press militar con mancuernas sentado', 'Jalón al pecho agarre ancho', 'Remo en T', 'Belt squat', 'Peso muerto rumano con mancuernas'];

// ---------- estado ----------
let S = load();
let ui = { tab: 'hoy', dietDate: today(), progEx: null, openHist: null };

function blank() {
  return { v: 1, pos: null, workouts: (D.history || []).map(w => ({ ...w })), current: null, swaps: {}, diet: {}, measures: [], timer: null };
}
function load() {
  let s = blank();
  try { const raw = localStorage.getItem(KEY); if (raw) s = Object.assign(blank(), JSON.parse(raw)); } catch (e) {}
  return hydrate(s);
}
function hydrate(s) {
  if (!s.routines || !s.routines.length) s.routines = [buildBaseRoutine()];
  if (!s.activeRoutine || !s.routines.some(r => r.id === s.activeRoutine)) s.activeRoutine = s.routines[0].id;
  if (!s.customExercises) s.customExercises = [];
  if (!s.routinePos) s.routinePos = {};
  return s;
}
function libGet(n) { return S.customExercises.find(e => e.name === n) || LIB[n]; }
function allEx() { return [...D.exercises, ...S.customExercises]; }
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }

// ---------- utilidades ----------
function today() { return ymd(new Date()); }
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addDays(s, n) { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
function fmtDate(s, long) {
  if (!s) return '';
  const d = new Date(s + 'T12:00:00');
  return d.toLocaleDateString('es-ES', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
}
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function num(v) { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
function fmtN(n) { return n == null ? '' : (Math.round(n * 10) / 10).toLocaleString('es-ES'); }
function restSecs(txt) {
  const m = String(txt || '').match(/(\d+)/); if (!m) return 90;
  const n = parseInt(m[1], 10); return /min/.test(txt) ? n * 60 : n;
}
function lowReps(r) { const m = String(r || '').match(/(\d+)/); return m ? m[1] : ''; }
function e1rm(sets) { let b = 0; for (const s of sets) { const kg = num(s.kg), r = num(s.reps); if (kg && r) b = Math.max(b, kg * (1 + r / 30)); } return b ? Math.round(b * 10) / 10 : null; }
function volume(w) { let v = 0; for (const e of w.entries) for (const s of e.sets) v += (num(s.kg) || 0) * (num(s.reps) || 0); return v; }
function kcal(o) { return o.kcal || (o.p * 4 + o.c * 4 + o.g * 9); }
function toast(msg) { document.querySelectorAll('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }

// ---------- plan ----------
function planFor(cycle, sid) {
  const s = sessBy(sid); if (!s) return [];
  return s.exercises.map(e => { const p = cyclePlan(e, cycle); return { ...e, ...p, top: p.top || topFromReps(p.reps), planned: e.name, name: S.swaps[e.name] || e.name }; });
}
function cycleInfo(cycle, sid) { const c = R().cycles[Math.min(cycle, NC()) - 1] || {}; return { effort: c.effort || '', note: c.note || '', phase: c.phase || '', exercises: planFor(cycle, sid) }; }
function sortedWorkouts() { return [...S.workouts].sort((a, b) => (a.date + (a.end || '')).localeCompare(b.date + (b.end || ''))); }
function lastPerf(name, exceptId) {
  const ws = sortedWorkouts().reverse();
  for (const w of ws) {
    if (w.id === exceptId) continue;
    const e = w.entries.find(x => x.done === name && x.sets.some(s => num(s.reps)));
    if (e) return { w, e };
  }
  return null;
}
function reachedTop(entry, top, nSets) {
  const done = entry.sets.filter(s => num(s.reps) != null);
  if (!top || done.length < nSets) return false;
  return done.slice(0, nSets).every(s => num(s.reps) >= top);
}
function advance() {
  if (!S.pos) return;
  S.pos.idx += 1;
  if (S.pos.idx > SESS().length - 1) { S.pos.idx = 0; S.pos.cycle += 1; }
}

// ---------- temporizador de descanso ----------
let audioCtx = null, wakeLock = null, tickH = null;
function unlockAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function beep() {
  if (!audioCtx) return;
  [0, 0.35, 0.7].forEach(t => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.4, audioCtx.currentTime + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.25);
    o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.3);
  });
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function startTimer(secs, label) {
  S.timer = { end: Date.now() + secs * 1000, total: secs, label, beeped: false }; save(); tick();
}
function tick() {
  const el = document.getElementById('timer');
  if (!S.timer) { el.hidden = true; document.body.classList.remove('with-timer'); clearInterval(tickH); tickH = null; return; }
  el.hidden = false; document.body.classList.add('with-timer');
  const left = Math.round((S.timer.end - Date.now()) / 1000);
  const end = left <= 0;
  if (end && !S.timer.beeped) { S.timer.beeped = true; save(); beep(); }
  const a = Math.abs(left), mm = Math.floor(a / 60), ss = String(a % 60).padStart(2, '0');
  el.className = end ? 'end' : '';
  el.innerHTML = `<div><div class="t">${end ? '+' : ''}${mm}:${ss}</div><div class="lbl">${end ? 'Descanso hecho' : 'Descanso · ' + esc(S.timer.label || '')}</div></div>
    <div class="grow"></div>
    <button class="sm" data-act="t-add" data-v="-15">−15</button><button class="sm" data-act="t-add" data-v="15">+15</button>
    <button class="sm" data-act="t-stop">${end ? 'Cerrar' : 'Saltar'}</button>`;
  if (!tickH) tickH = setInterval(tick, 250);
}
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (S.current) keepAwake(); tick(); } });

// ---------- render ----------
const $view = document.getElementById('view');
function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  document.body.classList.toggle('in-session', !!(S.current && ui.tab === 'sesion'));
  Diet.ensure();
  if (!S.pos && (ui.tab === 'hoy' || ui.tab === 'sesion')) { $view.innerHTML = viewSetup(); tick(); return; }
  const v = { hoy: viewHoy, sesion: viewSession, dieta: () => Diet.view(), progreso: viewProgreso, plan: viewPlan, rutina: () => Rut.view() }[ui.tab] || viewHoy;
  $view.innerHTML = v();
  tick();
}

function brand() { return '<div class="brand"><img src="icons/logo-160.png" alt=""><img class="name" src="icons/nombre.png" alt="OmegaFit"></div>'; }

function cycleOptions(sel) { return R().cycles.map((c, i) => `<option value="${i + 1}" ${i + 1 == sel ? 'selected' : ''}>Ciclo ${i + 1}${c.phase ? ' · ' + esc(c.phase) : ''}</option>`).join(''); }
function viewSetup() {
  const sel = S._setup || { cycle: 1, idx: 0 };
  return `${brand()}<h1>Antes de empezar</h1>
  <div class="card"><p>Tu rutina, la biblioteca de ejercicios y tu plan de comidas ya están cargados.</p>
  <p class="muted small">Empiezas de cero: lo que apuntes desde hoy será tu historial.</p></div>
  <div class="card"><p class="small">Rutina: <b>${esc(R().name)}</b></p><button class="sm" data-act="goto" data-tab="plan">Elegir o crear otra rutina</button></div>
  <div class="card"><h3>¿Por dónde vas?</h3>
  <label>Ciclo</label><select data-set="setup-cycle">${cycleOptions(sel.cycle)}</select>
  <label>Próxima sesión que te toca</label><select data-set="setup-idx">${SESS().map((s, i) => `<option value="${i}" ${i == sel.idx ? 'selected' : ''}>Día ${i + 1} · ${esc(s.name)}</option>`).join('')}</select>
  <p class="muted small">Puedes cambiarlo cuando quieras en Plan.</p>
  <button class="primary block" data-act="setup-ok" style="margin-top:12px">Empezar</button></div>` + Diet.summary();
}

function viewHoy() {
  const p = S.pos;
  if (p.cycle > NC()) {
    return `<h1>Hoy</h1><div class="card hl"><h3>Programa terminado</h3><p>Has completado los ${NC()} ciclos de «${esc(R().name)}». Puedes crear una rutina nueva o volver a un ciclo en Plan.</p><button data-act="goto" data-tab="plan">Ir a Plan</button></div>` + Diet.summary();
  }
  const sid = SESS()[p.idx].id, sess = sessBy(sid), ci = cycleInfo(p.cycle, sid);
  const ex = planFor(p.cycle, sid);
  const last = sortedWorkouts().slice(-1)[0];
  const restHint = last && last.date === today() && p.idx === 0 && SESS().length > 1;
  const ups = ex.filter(e => { const lp = lastPerf(e.name); return lp && reachedTop(lp.e, e.top, Math.min(e.sets, lp.e.sets.length)); }).map(e => e.name);
  let h = `${brand()}<h1>Hoy</h1><p class="muted" style="margin-top:-8px">${esc(fmtDate(today(), true))}</p>`;
  if (S.current) {
    h += `<div class="card hl"><h3>Sesión en curso</h3><p>${esc(sname(S.current.sessionId))} · ciclo ${S.current.cycle}</p><button class="primary block" data-act="goto" data-tab="sesion">Continuar</button></div>`;
  } else {
    h += `<div class="card hl">
      <div class="row between"><span class="tag">Ciclo ${p.cycle} de ${NC()}${ci.phase ? ' · ' + esc(ci.phase) : ''}</span>${ci.effort ? `<span class="tag">${esc(ci.effort.replace('Esfuerzo: ', ''))}</span>` : ''}</div>
      <h2 style="margin:10px 0 2px">${esc(sess.name)}</h2>
      <p class="muted small">${esc(sess.focus || '')}</p>
      ${restHint ? '<p class="small" style="color:var(--warn)">Hoy cerraste el ciclo: según el plan toca descanso o cardio suave.</p>' : ''}
      <p class="small">${ex.map(e => esc(e.name) + (e.name !== e.planned ? ' <span class="tag swap">cambiado</span>' : '')).join(' · ')}</p>
      ${ups.length ? `<p class="small" style="color:var(--up)">Sube carga en: ${ups.map(esc).join(', ')}.</p>` : ''}
      <button class="primary block" data-act="start" style="margin-top:8px">Empezar ${esc(sess.name)}</button>
      <div class="row" style="margin-top:8px"><button class="ghost sm" data-act="skip">Saltar esta sesión</button></div>
    </div>`;
  }
  if (p.idx === 0 && !S.measures.some(m => m.cycle === p.cycle)) {
    h += `<div class="card"><h3>Empieza el ciclo ${p.cycle}</h3><p class="small muted">Apunta peso y medidas en ayunas antes de la primera sesión.</p><button data-act="measure">Apuntar peso y medidas</button></div>`;
  }
  h += Diet.summary();
  return h;
}

function viewSession() {
  const w = S.current;
  if (!w) { ui.tab = 'hoy'; return viewHoy(); }
  const sess = sessBy(w.sessionId) || { warmup: '', approach: '' }, ci = cycleInfo(w.cycle, w.sessionId);
  const plan = planFor(w.cycle, w.sessionId);
  let h = `<div class="session-head"><div class="row between"><button class="ghost" data-act="goto" data-tab="hoy">Salir</button><b>${esc(sname(w.sessionId, w))} · C${w.cycle}</b><button class="ghost" data-act="finish">Terminar</button></div></div>
  ${ci.effort ? `<p class="small muted">${esc(ci.effort)}</p>` : ''}
  ${sess.warmup || sess.approach ? `<details><summary>Calentamiento</summary><p class="small">${esc(sess.warmup || '')}</p><p class="small muted">${esc(sess.approach || '')}</p></details>` : ''}`;
  w.entries.forEach((en, i) => {
    const pe = plan.find(p => p.planned === en.planned) || plan[i] || {};
    const lp = lastPerf(en.done, w.id);
    const allOk = en.sets.length && en.sets.every(s => s.ok);
    const up = allOk && reachedTop(en, pe.top, pe.sets);
    const lastTop = lp && reachedTop(lp.e, pe.top, Math.min(pe.sets, lp.e.sets.length));
    h += `<div class="ex ${allOk ? 'done' : ''}" id="ex${i}">
      <div class="row between"><h3 class="grow">${esc(en.done)}${pe.bold ? ' <span class="tag">básico</span>' : ''}</h3></div>
      ${en.done !== en.planned ? `<p class="small"><span class="tag swap">en lugar de ${esc(en.planned)}</span></p>` : ''}
      <div class="target">${pe.sets} × ${esc(pe.reps)}${pe.rir !== '' && pe.rir != null ? ' · RIR ' + esc(pe.rir) : ''}${pe.tempo ? ' · tempo ' + esc(pe.tempo) : ''}${pe.rest ? ' · descanso ' + esc(pe.rest) : ''}</div>
      ${lp ? `<div class="last">Última vez (${esc(fmtDate(lp.w.date))}): ${lp.e.sets.map(s => fmtN(num(s.kg)) + '×' + fmtN(num(s.reps))).join(' · ')}${lastTop ? ' · <span style="color:var(--up)">toca subir carga</span>' : ''}</div>` : '<div class="last">Sin registros todavía. Busca una carga con la que te queden las reps en recámara del ciclo.</div>'}
      <div class="sets"><div class="set-head"><span>serie</span><span>kg</span><span>reps</span><span></span></div>
      ${en.sets.map((s, j) => `<div class="set ${s.ok ? 'ok' : ''}"><span class="n">${j + 1}</span>
        <input inputmode="decimal" data-in="kg" data-i="${i}" data-j="${j}" value="${esc(s.kg)}" placeholder="kg">
        <input inputmode="numeric" data-in="reps" data-i="${i}" data-j="${j}" value="${esc(s.reps)}" placeholder="${esc(lowReps(pe.reps))}">
        <button class="ok" data-act="set-ok" data-i="${i}" data-j="${j}" aria-label="Serie hecha">✓</button></div>`).join('')}
      </div>
      ${allOk ? `<p class="small"><span class="tag ${up ? 'up' : ''}">${up ? 'Sube carga la próxima vez' : 'Repite carga y suma reps'}</span></p>` : ''}
      <div class="ex-actions">
        <button class="sm" data-act="swap" data-i="${i}">Máquina ocupada</button>
        <button class="sm" data-act="info" data-name="${esc(en.done)}" data-alt="${esc(en.planned)}">Técnica</button>
        <button class="sm" data-act="add-set" data-i="${i}">+ serie</button>
        ${en.sets.length > 1 ? `<button class="sm" data-act="del-set" data-i="${i}">− serie</button>` : ''}
      </div>
      <label>Notas</label><input data-in="note" data-i="${i}" value="${esc(en.note || '')}" placeholder="Sensaciones, ajuste de máquina…">
    </div>`;
  });
  h += `<button class="primary block" data-act="finish">Terminar sesión</button>
  <button class="ghost block danger" data-act="discard" style="margin-top:10px">Descartar sesión</button>`;
  return h;
}

function lineChart(points, opts = {}) {
  // points: [{x:label, y:number}]
  if (points.length < 2) return '<p class="small muted">Hacen falta al menos 2 registros para dibujar la gráfica.</p>';
  const W = 320, H = 150, pl = 34, pr = 10, pt = 12, pb = 22;
  const ys = points.map(p => p.y); let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mn === mx) { mn -= 1; mx += 1; } const pad = (mx - mn) * 0.12; mn -= pad; mx += pad;
  const X = i => pl + (W - pl - pr) * (i / (points.length - 1)), Y = v => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn));
  const path = points.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  const ticks = [mn + pad, (mn + mx) / 2, mx - pad];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">
    ${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#2e3742" stroke-width="1"/><text x="${pl - 5}" y="${Y(t) + 4}" fill="#95a1ae" font-size="10" text-anchor="end">${fmtN(t)}</text>`).join('')}
    <path d="${path}" fill="none" stroke="#d8aa67" stroke-width="2.2" stroke-linejoin="round"/>
    ${points.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3.2" fill="#d8aa67"/>`).join('')}
    <text x="${pl}" y="${H - 5}" fill="#95a1ae" font-size="10">${esc(points[0].x)}</text>
    <text x="${W - pr}" y="${H - 5}" fill="#95a1ae" font-size="10" text-anchor="end">${esc(points[points.length - 1].x)}</text>
    <text x="${X(points.length - 1)}" y="${Y(points[points.length - 1].y) - 8}" fill="#eef1f4" font-size="11" text-anchor="end">${fmtN(points[points.length - 1].y)}${opts.unit || ''}</text>
  </svg>`;
}

function viewProgreso() {
  const ws = sortedWorkouts();
  let h = `<h1>Progreso</h1>`;
  // peso
  const ms = [...S.measures].sort((a, b) => a.date.localeCompare(b.date));
  const wmap = new Map(Diet.weights().map(x => [x.date, x.weight])); ms.forEach(m => { if (m.weight) wmap.set(m.date, m.weight); });
  const wpts = [...wmap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, w]) => ({ x: fmtDate(d), y: w }));
  h += `<div class="card"><div class="row between"><h3>Peso</h3><button class="sm" data-act="measure">Apuntar</button></div>
    ${wpts.length ? lineChart(wpts, { unit: ' kg', label: 'Peso' }) : '<p class="small muted">Sin registros. Apunta el peso en Dieta o aquí, con las medidas, al empezar cada ciclo.</p>'}
    ${ms.length ? `<table><tr><th>Fecha</th><th class="num">Peso</th><th class="num">Cintura</th><th class="num">Pecho</th><th class="num">Brazo</th><th class="num">Muslo</th><th></th></tr>
    ${ms.slice().reverse().map(m => `<tr><td>${esc(fmtDate(m.date))}${m.cycle ? '<br><span class="small muted">C' + m.cycle + '</span>' : ''}</td><td class="num">${fmtN(m.weight)}</td><td class="num">${fmtN(m.waist)}</td><td class="num">${fmtN(m.chest)}</td><td class="num">${fmtN(m.arm)}</td><td class="num">${fmtN(m.thigh)}</td><td><button class="ghost sm danger" data-act="del-measure" data-id="${m.id}">×</button></td></tr>`).join('')}</table>` : ''}
  </div>`;
  // fuerza
  const names = [...new Set(ws.flatMap(w => w.entries.map(e => e.done)))];
  const opts = [...KEY_LIFTS.filter(n => names.includes(n)), ...names.filter(n => !KEY_LIFTS.includes(n)).sort()];
  const cur = ui.progEx && opts.includes(ui.progEx) ? ui.progEx : opts[0];
  if (opts.length) {
    const pts = ws.map(w => { const e = w.entries.find(x => x.done === cur); const v = e && e1rm(e.sets); return v ? { x: fmtDate(w.date), y: v } : null; }).filter(Boolean);
    h += `<div class="card"><h3>Fuerza estimada (1RM)</h3><select data-set="prog-ex">${opts.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <div style="margin-top:10px">${pts.length === 1 ? `<p>1RM estimado: <b>${fmtN(pts[0].y)} kg</b> (${esc(pts[0].x)}). La gráfica aparece con el segundo registro.</p>` : lineChart(pts, { unit: ' kg', label: '1RM estimado' })}</div>
      <p class="small muted">Fórmula de Epley con tu mejor serie: kg × (1 + reps / 30).</p></div>`;
  }
  // adherencia
  const byC = {}; ws.filter(w => (w.routineId || 'base') === R().id).forEach(w => { byC[w.cycle] = byC[w.cycle] || new Set(); byC[w.cycle].add(w.sessionId); });
  h += `<div class="card"><h3>Sesiones por ciclo</h3><table><tr><th>Ciclo</th><th>Fase</th><th class="num">Hechas</th></tr>
    ${R().cycles.map((c, i) => ({ n: i + 1, c })).filter(({ n }) => byC[n] || n <= (S.pos ? S.pos.cycle : 1)).map(({ n, c }) => `<tr><td>${n}</td><td>${esc(c.phase || '')}</td><td class="num">${byC[n] ? byC[n].size : 0} de ${SESS().length}</td></tr>`).join('')}</table></div>`;
  // historial
  h += `<h2>Historial</h2>`;
  if (!ws.length) h += '<p class="empty">Aún no hay sesiones.</p>';
  ws.slice().reverse().forEach(w => {
    const open = ui.openHist === w.id;
    h += `<div class="card"><div class="row between" data-act="hist" data-id="${w.id}" style="cursor:pointer"><div><b>${esc(sname(w.sessionId, w))}</b> <span class="small muted">C${w.cycle} · ${esc(fmtDate(w.date))}${w.imported ? ' · del Excel' : ''}</span></div><span class="small">${Math.round(volume(w)).toLocaleString('es-ES')} kg</span></div>
      ${open ? `<table style="margin-top:8px">${w.entries.map(e => `<tr><td>${esc(e.done)}${e.done !== e.planned ? '<br><span class="small muted">en lugar de ' + esc(e.planned) + '</span>' : ''}${e.note ? '<br><span class="small muted">' + esc(e.note) + '</span>' : ''}</td><td class="num small">${e.sets.map(s => fmtN(num(s.kg)) + '×' + fmtN(num(s.reps))).join('<br>')}</td></tr>`).join('')}</table>
      <p class="small muted">${w.rpe ? 'RPE ' + w.rpe + ' · ' : ''}${w.minutes ? w.minutes + ' min · ' : ''}${w.sleep ? w.sleep + ' h de sueño' : ''}</p>
      <button class="ghost sm danger" data-act="del-workout" data-id="${w.id}">Borrar esta sesión</button>` : ''}</div>`;
  });
  return h;
}

function viewPlan() {
  if (!S.pos) return `<h1>Plan</h1><div class="card"><p>Rutina elegida: <b>${esc(R().name)}</b>. Cuando la tengas, dime en Hoy por qué ciclo y sesión vas.</p><button class="primary" data-act="goto" data-tab="hoy">Ir a Hoy</button></div>${routinesCard()}
  <h2>Ejercicios</h2><input type="search" placeholder="Buscar ejercicio o músculo" data-set="lib-q" value="${esc(ui.libQ || '')}"><div id="lib" style="margin-top:8px">${libList()}</div>`;
  const p = S.pos;
  let h = `<h1>Plan</h1>
  <div class="card"><div class="row between"><div><span class="small muted">Te toca</span><br><b>${p.cycle > NC() ? 'Rutina terminada' : 'Ciclo ' + p.cycle + ' · ' + esc(SESS()[p.idx].name)}</b></div><button class="sm" data-act="pos">Cambiar</button></div></div>
  ${routinesCard()}
  <h2>Sesiones del ciclo ${Math.min(p.cycle, NC())}</h2>
  ${SESS().map((s, i) => `<button class="lib-item" data-act="sess" data-id="${s.id}"><b>Día ${i + 1} · ${esc(s.name)}</b><span class="sub">${esc(s.focus || '')}</span></button>`).join('')}
  <h2>Los ${NC()} ciclos</h2>
  <div class="card"><table><tr><th>C</th><th>Fase</th>${R().cycles.some(c => c.rir) ? '<th>RIR</th><th>Reps</th>' : ''}</tr>
  ${R().cycles.map((c, i) => `<tr ${i + 1 === p.cycle ? 'style="color:var(--accent)"' : ''}><td>${i + 1}</td><td>${esc(c.phase || '')}</td>${R().cycles.some(c => c.rir) ? `<td>${esc(c.rir || '')}</td><td>${esc(c.reps || '')}</td>` : ''}</tr>`).join('')}</table>
  ${R().cycles.some(c => c.rir) ? '<p class="small muted">RIR y reps: básicos / aislamientos.</p>' : ''}</div>
  <h2>Ejercicios</h2>
  <input type="search" placeholder="Buscar ejercicio o músculo" data-set="lib-q" value="${esc(ui.libQ || '')}">
  <div id="lib" style="margin-top:8px">${libList()}</div>
  <h2>Guía</h2>${guideHtml()}
  <h2>Tus datos</h2>
  <div class="card"><p class="small muted">Todo se guarda solo en este iPhone. Haz una copia de vez en cuando y guárdala en iCloud Drive.</p>
  <div class="row wrap"><button data-act="export">Exportar copia</button><label class="btn" style="margin:0;color:var(--text);font-size:16px">Importar copia<input type="file" accept="application/json,.json" data-set="import" hidden></label></div>
  <button class="ghost sm danger" data-act="reset" style="margin-top:10px">Borrar todo y empezar de cero</button></div>
  <p class="small muted">Versión ${APP_VERSION}</p>
  <p class="small muted">Programa orientativo para adultos sanos sin lesiones. Ante dolor agudo, mareo o dolor en el pecho, para y busca atención.</p>`;
  return h;
}
function libList() {
  const q = (ui.libQ || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = allEx().filter(e => !q || norm(e.name + ' ' + e.muscle + ' ' + e.equipment).includes(q));
  return list.map(e => `<button class="lib-item" data-act="info" data-name="${esc(e.name)}"><b>${esc(e.name)}</b><span class="sub">${esc(e.muscle)}${e.equipment ? ' · ' + esc(e.equipment) : ''}</span></button>`).join('') || '<p class="empty">Nada con ese nombre.</p>';
}
function guideHtml() {
  // agrupa la guía por apartados numerados
  const out = []; let cur = null;
  for (const [a, b] of D.guide.slice(2)) {
    if (/^\d+ · /.test(a)) { cur = { t: a, rows: [] }; out.push(cur); }
    else if (cur) cur.rows.push([a, b]);
  }
  return out.map(g => `<details><summary>${esc(g.t.replace(/^\d+ · /, '').replace(/\s+\(.*\)$/, '').toLowerCase().replace(/^./, c => c.toUpperCase()))}</summary>${g.rows.map(([a, b]) => `<p class="small"><b>${esc(a)}.</b> ${esc(b || '')}</p>`).join('')}</details>`).join('');
}

// ---------- hojas modales ----------
const $sheet = document.getElementById('sheet');
function openSheet(html) { $sheet.innerHTML = `<div class="panel">${html}</div>`; $sheet.hidden = false; }
function closeSheet() { $sheet.hidden = true; $sheet.innerHTML = ''; }
$sheet.addEventListener('click', e => { if (e.target === $sheet) closeSheet(); });

function sheetInfo(name, planned) {
  const e = libGet(name) || libGet(planned) || null;
  const own = libGet(name);
  let h = `<h2 style="margin-top:0">${esc(name)}</h2>`;
  if (!own) h += `<p class="small muted">Ejercicio alternativo sin ficha propia. Abajo tienes la ficha del original.</p>`;
  if (e) {
    h += `<p><span class="tag">${esc(e.muscle)}</span>${e.equipment ? `<span class="tag">${esc(e.equipment)}</span>` : ''}</p>
    ${e.technique ? `<h3>Técnica</h3><p class="small">${esc(e.technique)}</p>` : ''}
    ${e.errors ? `<h3 style="margin-top:12px">Errores típicos</h3><p class="small">${esc(e.errors)}</p>` : ''}
    ${e.alternative ? `<h3 style="margin-top:12px">Si la máquina está ocupada</h3><p class="small">${esc(e.alternative)}</p>` : ''}
    ${e.video ? `<a class="btn" href="${esc(e.video)}" target="_blank" rel="noopener" style="margin-top:12px">Ver vídeo</a>` : `<a class="btn" href="https://www.youtube.com/results?search_query=${encodeURIComponent(e.name + ' técnica')}" target="_blank" rel="noopener" style="margin-top:12px">Buscar vídeo</a>`}`;
  }
  h += `<button class="block" data-act="close" style="margin-top:14px">Cerrar</button>`;
  openSheet(h);
}

function swapOptions(planned, current) {
  const base = libGet(planned);
  const muscle = base ? base.muscle : (libGet(current) || {}).muscle;
  const opts = [];
  if (current !== planned) opts.push({ name: planned, sub: 'Volver al ejercicio del plan' });
  if (base && base.alternative) {
    base.alternative.replace(/\.$/, '').split(/;\s*/).forEach(a => { const n = a.trim().replace(/^./, c => c.toUpperCase()); if (n && n !== current) opts.push({ name: n, sub: 'Alternativa de tu plan' }); });
  }
  allEx().filter(x => x.muscle === muscle && x.name !== current && x.name !== planned).forEach(x => opts.push({ name: x.name, sub: x.equipment }));
  return opts;
}
let swapSel = null;
function sheetSwap(i) {
  const en = S.current.entries[i];
  const opts = swapOptions(en.planned, en.done);
  swapSel = { i, name: null, scope: 'hoy' };
  openSheet(`<h2 style="margin-top:0">Cambiar ${esc(en.done)}</h2>
  <p class="small muted">Mantén las mismas series, reps y RIR.</p>
  <div id="swap-opts">${opts.map(o => `<button class="opt" data-act="swap-pick" data-name="${esc(o.name)}"><b>${esc(o.name)}</b><span class="sub">${esc(o.sub)}</span></button>`).join('')}</div>
  <label>Otro ejercicio</label><input data-set="swap-custom" placeholder="Escribe el nombre">
  <label>¿Para cuándo?</label>
  <div class="seg" id="swap-scope"><button class="on" data-act="swap-scope" data-v="hoy">Solo hoy</button><button data-act="swap-scope" data-v="siempre">A partir de ahora</button></div>
  <div class="row" style="margin-top:14px"><button class="grow" data-act="close">Cancelar</button><button class="primary grow" data-act="swap-ok">Cambiar</button></div>`);
}

function sheetFinish() {
  const w = S.current;
  const mins = Math.max(1, Math.round((Date.now() - w.start) / 60000));
  const pending = w.entries.reduce((a, e) => a + e.sets.filter(s => !s.ok).length, 0);
  w._fin = w._fin || { rpe: null, minutes: mins, sleep: '' };
  openSheet(`<h2 style="margin-top:0">Cerrar sesión</h2>
  ${pending ? `<p class="small" style="color:var(--warn)">Quedan ${pending} series sin marcar. Las que tengan kg y reps se guardan igual; las vacías se descartan.</p>` : ''}
  <label>Esfuerzo global (RPE 1–10)</label>
  <div class="rpe">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="${w._fin.rpe === n ? 'on' : ''}" data-act="rpe" data-v="${n}">${n}</button>`).join('')}</div>
  <div class="row"><div class="grow"><label>Minutos</label><input inputmode="numeric" data-set="fin-min" value="${esc(w._fin.minutes)}"></div>
  <div class="grow"><label>Horas de sueño anoche</label><input inputmode="decimal" data-set="fin-sleep" value="${esc(w._fin.sleep)}"></div></div>
  <div class="row" style="margin-top:16px"><button class="grow" data-act="close">Seguir entrenando</button><button class="primary grow" data-act="finish-ok">Guardar</button></div>`);
}

function sheetMeasure() {
  const last = [...S.measures].sort((a, b) => a.date.localeCompare(b.date)).slice(-1)[0] || {};
  const f = (k, l) => `<div><label>${l}</label><input inputmode="decimal" data-m="${k}" placeholder="${esc(fmtN(last[k]))}"></div>`;
  openSheet(`<h2 style="margin-top:0">Peso y medidas</h2>
  <p class="small muted">En ayunas y a la misma hora. Los huecos en gris son tu último registro.</p>
  <label>Fecha</label><input type="date" data-m="date" value="${today()}">
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px">${f('weight', 'Peso (kg)')}${f('waist', 'Cintura (cm)')}${f('chest', 'Pecho (cm)')}${f('arm', 'Brazo (cm)')}${f('thigh', 'Muslo (cm)')}${f('energy', 'Energía 1–10')}</div>
  <div class="row" style="margin-top:16px"><button class="grow" data-act="close">Cancelar</button><button class="primary grow" data-act="measure-ok">Guardar</button></div>`);
}

function sheetSession(sid) {
  const c = Math.min(S.pos.cycle, NC()), s = sessBy(sid), ci = cycleInfo(c, sid);
  openSheet(`<h2 style="margin-top:0">${esc(s.name)} · ciclo ${c}</h2>
  <p class="small muted">${esc(ci.effort)}</p><p class="small">${esc(ci.note)}</p>
  <table>${planFor(c, sid).map(e => `<tr><td>${esc(e.name)}${e.name !== e.planned ? '<br><span class="small muted">en lugar de ' + esc(e.planned) + '</span>' : ''}</td><td class="num small">${e.sets} × ${esc(e.reps)}${e.rir !== '' && e.rir != null ? '<br>RIR ' + esc(e.rir) : ''}</td></tr>`).join('')}</table>
  ${s.warmup ? `<details style="margin-top:10px"><summary>Calentamiento</summary><p class="small">${esc(s.warmup)}</p></details>` : ''}
  ${Object.keys(S.swaps).some(k => ci.exercises.some(e => e.planned === k)) ? '<button class="sm" data-act="unswap" data-id="' + sid + '">Quitar cambios permanentes de esta sesión</button>' : ''}
  <button class="block" data-act="close" style="margin-top:12px">Cerrar</button>`);
}

function sheetPos() {
  const sel = { cycle: Math.min(S.pos.cycle, NC()), idx: Math.min(S.pos.idx, SESS().length - 1) };
  openSheet(`<h2 style="margin-top:0">¿Por dónde vas?</h2>
  <label>Ciclo</label><select data-set="pos-cycle">${cycleOptions(sel.cycle)}</select>
  <label>Próxima sesión</label><select data-set="pos-idx">${SESS().map((s, i) => `<option value="${i}" ${i == sel.idx ? 'selected' : ''}>Día ${i + 1} · ${esc(s.name)}</option>`).join('')}</select>
  <div class="row" style="margin-top:16px"><button class="grow" data-act="close">Cancelar</button><button class="primary grow" data-act="pos-ok">Guardar</button></div>`);
}

// ---------- acciones ----------
function startSession() {
  const sid = SESS()[S.pos.idx].id;
  const plan = planFor(S.pos.cycle, sid);
  const id = 'w' + Date.now();
  S.current = {
    id, date: today(), cycle: S.pos.cycle, sessionId: sid, start: Date.now(),
    entries: plan.map(e => newEntry(e.planned, e.name, e.sets, id))
  };
  save(); ui.tab = 'sesion'; keepAwake(); render(); window.scrollTo(0, 0);
}
function newEntry(planned, name, n, exceptId) {
  const lp = lastPerf(name, exceptId);
  return { planned, done: name, note: '', sets: Array.from({ length: n }, (_, j) => ({ kg: lp && lp.e.sets[j] ? String(lp.e.sets[j].kg ?? '') : (lp && lp.e.sets[0] ? String(lp.e.sets[0].kg ?? '') : ''), reps: '', ok: false })) };
}
function finishSession() {
  const w = S.current, f = w._fin || {};
  const entries = w.entries.map(e => ({ planned: e.planned, done: e.done, note: e.note, sets: e.sets.filter(s => num(s.kg) != null && num(s.reps) != null).map(s => ({ kg: num(s.kg), reps: num(s.reps) })) })).filter(e => e.sets.length);
  if (!entries.length) { toast('No hay ninguna serie con kg y reps. Usa «Descartar» si no quieres guardarla.'); return; }
  S.workouts.push({ id: w.id, date: w.date, cycle: w.cycle, sessionId: w.sessionId, sessionName: sname(w.sessionId), routineId: R().id, end: new Date().toISOString(), rpe: f.rpe, minutes: num(f.minutes), sleep: num(f.sleep), entries });
  if (S.pos.cycle === w.cycle && SESS()[S.pos.idx] && SESS()[S.pos.idx].id === w.sessionId) advance();
  S.current = null; S.timer = null; save(); closeSheet();
  if (wakeLock) { wakeLock.release(); wakeLock = null; }
  ui.tab = 'hoy'; render(); toast('Sesión guardada');
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const name = 'omegafit-copia-' + today() + '.json';
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || !Array.isArray(d.workouts)) throw new Error('formato');
      S = hydrate(Object.assign(blank(), d)); save(); render(); toast('Copia cargada');
    } catch (e) { toast('Ese archivo no es una copia de OmegaFit.'); }
  };
  r.readAsText(file);
}
// confirmación sin diálogos del sistema: se pulsa dos veces
const pendingConfirm = {};
function confirmInline(k) {
  if (pendingConfirm[k] && Date.now() - pendingConfirm[k] < 4000) { delete pendingConfirm[k]; return true; }
  pendingConfirm[k] = Date.now();
  toast(k === 'import' ? 'Sustituirá todos tus datos. Vuelve a elegir el archivo para confirmar.' : 'Pulsa otra vez para confirmar');
  return false;
}

document.addEventListener('click', ev => {
  unlockAudio();
  const tab = ev.target.closest('#tabs button');
  if (tab) { ui.tab = tab.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, i = +el.dataset.i, j = +el.dataset.j;
  if (a.startsWith('d-') && Diet.click(a, el)) return;
  if (a.startsWith('r-') && Rut.click(a, el)) return;
  switch (a) {
    case 'setup-ok': { const s = S._setup || { cycle: 1, idx: 0 }; S.pos = { cycle: +s.cycle, idx: +s.idx }; delete S._setup; save(); render(); break; }
    case 'goto': ui.tab = el.dataset.tab; closeSheet(); render(); window.scrollTo(0, 0); break;
    case 'start': startSession(); break;
    case 'skip': if (confirmInline('skip')) { advance(); save(); render(); toast('Sesión saltada'); } break;
    case 'set-ok': {
      const s = S.current.entries[i].sets[j];
      if (!s.ok && num(s.reps) == null) { toast('Apunta las repeticiones'); break; }
      s.ok = !s.ok; save();
      if (s.ok) { const pe = planFor(S.current.cycle, S.current.sessionId).find(p => p.planned === S.current.entries[i].planned) || {}; startTimer(restSecs(pe.rest), S.current.entries[i].done); }
      const y = window.scrollY; render(); window.scrollTo(0, y); break;
    }
    case 'add-set': { const en = S.current.entries[i]; const l = en.sets[en.sets.length - 1]; en.sets.push({ kg: l ? l.kg : '', reps: '', ok: false }); save(); const y = window.scrollY; render(); window.scrollTo(0, y); break; }
    case 'del-set': { S.current.entries[i].sets.pop(); save(); const y = window.scrollY; render(); window.scrollTo(0, y); break; }
    case 't-add': if (S.timer) { S.timer.end += +el.dataset.v * 1000; S.timer.beeped = S.timer.end <= Date.now(); save(); tick(); } break;
    case 't-stop': S.timer = null; save(); tick(); break;
    case 'swap': sheetSwap(i); break;
    case 'swap-pick': document.querySelectorAll('#swap-opts .opt').forEach(b => b.classList.toggle('on', b === el)); swapSel.name = el.dataset.name; document.querySelector('[data-set="swap-custom"]').value = ''; break;
    case 'swap-scope': document.querySelectorAll('#swap-scope button').forEach(b => b.classList.toggle('on', b === el)); swapSel.scope = el.dataset.v; break;
    case 'swap-ok': {
      const name = (swapSel.name || '').trim(); if (!name) { toast('Elige un ejercicio'); break; }
      const en = S.current.entries[swapSel.i];
      const fresh = newEntry(en.planned, name, en.sets.length, S.current.id);
      en.done = name; en.sets = fresh.sets;
      if (swapSel.scope === 'siempre') { if (name === en.planned) delete S.swaps[en.planned]; else S.swaps[en.planned] = name; }
      save(); closeSheet(); const y = window.scrollY; render(); window.scrollTo(0, y); toast(swapSel.scope === 'siempre' ? 'Cambiado desde ahora' : 'Cambiado solo hoy'); break;
    }
    case 'info': sheetInfo(el.dataset.name, el.dataset.alt); break;
    case 'close': closeSheet(); break;
    case 'finish': sheetFinish(); break;
    case 'rpe': S.current._fin.rpe = +el.dataset.v; document.querySelectorAll('.rpe button').forEach(b => b.classList.toggle('on', b === el)); save(); break;
    case 'finish-ok': finishSession(); break;
    case 'discard': if (confirmInline('discard')) { S.current = null; S.timer = null; save(); ui.tab = 'hoy'; render(); } break;
    case 'meal': { const d = S.diet[ui.dietDate] = S.diet[ui.dietDate] || {}; const m = el.dataset.m; d[m] = d[m] === el.dataset.k ? undefined : el.dataset.k; if (!d[m]) delete d[m]; save(); const y = window.scrollY; render(); window.scrollTo(0, y); break; }
    case 'd-prev': ui.dietDate = addDays(ui.dietDate, -1); render(); break;
    case 'd-next': ui.dietDate = addDays(ui.dietDate, 1); render(); break;
    case 'measure': sheetMeasure(); break;
    case 'measure-ok': {
      const m = { id: 'm' + Date.now(), cycle: S.pos ? Math.min(S.pos.cycle, NC()) : null };
      document.querySelectorAll('#sheet [data-m]').forEach(inp => { const k = inp.dataset.m; m[k] = k === 'date' ? inp.value : num(inp.value); });
      if (!m.weight && !m.waist) { toast('Apunta al menos el peso o la cintura'); break; }
      S.measures.push(m); save(); closeSheet(); render(); toast('Guardado'); break;
    }
    case 'del-measure': if (confirmInline('dm' + el.dataset.id)) { S.measures = S.measures.filter(m => m.id !== el.dataset.id); save(); render(); } break;
    case 'hist': ui.openHist = ui.openHist === el.dataset.id ? null : el.dataset.id; render(); break;
    case 'del-workout': if (confirmInline('dw' + el.dataset.id)) { S.workouts = S.workouts.filter(w => w.id !== el.dataset.id); save(); render(); } break;
    case 'sess': sheetSession(el.dataset.id); break;
    case 'unswap': { sessBy(el.dataset.id).exercises.forEach(e => delete S.swaps[e.name]); save(); closeSheet(); render(); toast('Cambios quitados'); break; }
    case 'pos': sheetPos(); break;
    case 'pos-ok': { const c = +document.querySelector('[data-set="pos-cycle"]').value, x = +document.querySelector('[data-set="pos-idx"]').value; S.pos = { cycle: c, idx: x }; save(); closeSheet(); render(); break; }
    case 'export': exportData(); break;
    case 'reset': if (confirmInline('reset')) { localStorage.removeItem(KEY); S = hydrate(blank()); render(); } break;
  }
});

document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset.in && S.current) {
    const en = S.current.entries[+t.dataset.i];
    if (t.dataset.in === 'note') en.note = t.value; else en.sets[+t.dataset.j][t.dataset.in] = t.value;
    save(); return;
  }
  if (Rut.input(t)) return;
  if (Diet.input(t)) return;
  switch (t.dataset.set) {
    case 'setup-cycle': S._setup = Object.assign(S._setup || { cycle: 1, idx: 0 }, { cycle: +t.value }); break;
    case 'setup-idx': S._setup = Object.assign(S._setup || { cycle: 1, idx: 0 }, { idx: +t.value }); break;
    case 'swap-custom': swapSel.name = t.value; document.querySelectorAll('#swap-opts .opt').forEach(b => b.classList.remove('on')); break;
    case 'fin-min': S.current._fin.minutes = t.value; save(); break;
    case 'fin-sleep': S.current._fin.sleep = t.value; save(); break;
    case 'lib-q': ui.libQ = t.value; document.getElementById('lib').innerHTML = libList(); break;
  }
});
document.addEventListener('toggle', ev => Diet.toggle(ev.target), true);
document.addEventListener('change', ev => {
  const t = ev.target;
  if (Rut.change(t)) return;
  if (Diet.change(t)) return;
  if (t.dataset.set === 'prog-ex') { ui.progEx = t.value; render(); }
  if (t.dataset.set === 'import' && t.files[0]) { importData(t.files[0]); t.value = ''; }
  if (t.dataset.set === 'setup-cycle' || t.dataset.set === 'setup-idx') save();
});

if (S.current) ui.tab = 'sesion';
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
// aviso de versión nueva: compara con version.json sin caché
async function checkUpdate() {
  if (location.protocol !== 'https:') return;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); const j = await r.json();
    if (j.v !== APP_VERSION && !document.getElementById('upd')) {
      const b = document.createElement('div'); b.id = 'upd'; b.className = 'upd';
      b.innerHTML = '<span class="grow">Hay una versión nueva de la app.</span><button class="primary sm" id="upd-btn">Actualizar</button>';
      document.body.appendChild(b);
      document.getElementById('upd-btn').onclick = async () => {
        try { const regs = await navigator.serviceWorker.getRegistrations(); for (const g of regs) await g.unregister(); const ks = await caches.keys(); for (const k of ks) await caches.delete(k); } catch (e) {}
        location.replace(location.pathname + '?v=' + j.v);
      };
    }
  } catch (e) {}
}
checkUpdate();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
