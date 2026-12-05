'use strict';
/* OmegaFit · editor de rutinas. Usa las utilidades globales de app.js. */
const Rut = (() => {
  const RESTS = ['60–90 s', '90–120 s', '2–3 min'];
  const TYPES = [['basico', 'Básico'], ['secundario', 'Secundario'], ['aislamiento', 'Aislamiento']];
  const clone = o => JSON.parse(JSON.stringify(o));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  let ed = null;    // ejercicio abierto en la hoja: {rid, si, ei}
  let pk = null;    // buscador de ejercicios: {rid, si, ei|null}

  function rt(id) { return S.routines.find(r => r.id === id); }
  function cur() { return rt(ui.editR); }
  function exType(e) { return e.type || (e.bold ? 'basico' : 'aislamiento'); }
  function samePlan(e) { const a = JSON.stringify(stripTop(e.plan[0])); return e.plan.every(p => JSON.stringify(stripTop(p)) === a); }
  function stripTop(p) { return { sets: p.sets, reps: p.reps, rir: p.rir }; }
  function summary(e) {
    const p = e.plan[0];
    return `${p.sets} × ${esc(p.reps)}${p.rir !== '' && p.rir != null ? ' · RIR ' + esc(p.rir) : ''}${e.rest ? ' · ' + esc(e.rest) : ''}${samePlan(e) ? '' : ' · cambia por ciclo'}`;
  }
  function rerender() { const y = window.scrollY; render(); window.scrollTo(0, y); }

  // ----- tarjeta de rutinas (en Plan) -----
  function card() {
    return `<h2>Rutinas</h2>${S.routines.map(r => {
      const on = r.id === R().id;
      return `<div class="card ${on ? 'hl' : ''}"><div class="row between"><div><b>${esc(r.name)}</b><br><span class="small muted">${r.sessions.length} días · ${r.cycles.length} ciclos${on ? ' · en uso' : ''}</span></div></div>
        <div class="row wrap" style="margin-top:8px">${on ? '' : `<button class="sm primary" data-act="r-use" data-id="${r.id}">Usar esta</button>`}<button class="sm" data-act="r-edit" data-id="${r.id}">Editar</button><button class="sm" data-act="r-dup" data-id="${r.id}">Duplicar</button>${on ? '' : `<button class="sm danger" data-act="r-del" data-id="${r.id}">Borrar</button>`}</div></div>`;
    }).join('')}<button class="block" data-act="r-new">+ Crear rutina nueva</button>`;
  }

  // ----- editor -----
  function view() {
    const r = cur(); if (!r) { ui.tab = 'plan'; return viewPlan(); }
    let h = `<div class="session-head"><div class="row between"><button class="ghost" data-act="r-back">‹ Plan</button><b>Editar rutina</b><span style="width:60px"></span></div></div>
    <div class="card"><label>Nombre</label><input data-rname value="${esc(r.name)}">
      <label>Ciclos</label><div class="row"><button class="sm" data-act="r-cyc" data-v="-1" ${r.cycles.length < 2 ? 'disabled' : ''}>−</button><b style="min-width:30px;text-align:center">${r.cycles.length}</b><button class="sm" data-act="r-cyc" data-v="1">+</button><span class="small muted grow">Un ciclo es una vuelta completa a todos los días.</span></div>
      <details style="margin-top:10px;background:var(--card2)"><summary>Fases de cada ciclo</summary>
        ${r.cycles.map((c, i) => `<label>Ciclo ${i + 1}</label><input data-rphase="${i}" value="${esc(c.phase || '')}" placeholder="p. ej. Adaptación, Carga, Descarga">`).join('')}
        <p class="small muted">Para progresar entre ciclos, abre un ejercicio y desmarca «Igual en todos los ciclos».</p></details></div>`;
    r.sessions.forEach((s, si) => {
      h += `<div class="card"><div class="row"><b class="small muted">Día ${si + 1}</b><input class="grow" data-sname="${si}" value="${esc(s.name)}" placeholder="Nombre del día">
          <button class="sm" data-act="r-smove" data-i="${si}" data-v="-1" ${si === 0 ? 'disabled' : ''} aria-label="Subir">↑</button><button class="sm" data-act="r-smove" data-i="${si}" data-v="1" ${si === r.sessions.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button><button class="sm danger" data-act="r-sdel" data-i="${si}" aria-label="Borrar día">×</button></div>
        <input data-sfocus="${si}" value="${esc(s.focus || '')}" placeholder="Enfoque: pecho, hombro, tríceps…" style="margin-top:8px">
        <details style="margin-top:8px;background:var(--card2)"><summary>Calentamiento</summary><textarea data-swarm="${si}" placeholder="Qué haces antes de empezar">${esc(s.warmup || '')}</textarea></details>
        ${s.exercises.map((e, ei) => `<div class="food-row"><button class="lib-item grow" style="margin:0;background:none;padding:4px 0" data-act="r-ex" data-si="${si}" data-ei="${ei}"><b>${esc(e.name)}</b>${exType(e) === 'basico' ? ' <span class="tag">básico</span>' : ''}<span class="sub">${summary(e)}</span></button>
          <button class="sm" data-act="r-emove" data-si="${si}" data-ei="${ei}" data-v="-1" ${ei === 0 ? 'disabled' : ''}>↑</button><button class="sm" data-act="r-emove" data-si="${si}" data-ei="${ei}" data-v="1" ${ei === s.exercises.length - 1 ? 'disabled' : ''}>↓</button><button class="sm" data-act="r-edel" data-si="${si}" data-ei="${ei}">×</button></div>`).join('')}
        ${s.exercises.length ? '' : '<p class="small muted">Sin ejercicios todavía.</p>'}
        <button class="ghost sm" data-act="r-eadd" data-si="${si}">+ Añadir ejercicio</button></div>`;
    });
    h += `<button class="block" data-act="r-sadd">+ Añadir día</button>
    ${r.id === R().id ? '' : `<button class="primary block" data-act="r-use" data-id="${r.id}" style="margin-top:12px">Usar esta rutina</button>`}`;
    return h;
  }

  // hoja de un ejercicio
  function sheetEx() {
    const r = rt(ed.rid), e = r.sessions[ed.si].exercises[ed.ei], same = !e.perCycle && samePlan(e), p = e.plan[0], t = exType(e);
    const restCustom = e.rest && !RESTS.includes(e.rest);
    openSheet(`<h2 style="margin-top:0">${esc(e.name)}</h2>
      <button class="sm" data-act="r-erepl">Cambiar por otro ejercicio</button>
      <label>Tipo</label><div class="seg">${TYPES.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-act="r-etype" data-v="${k}">${l}</button>`).join('')}</div>
      <label>Descanso</label><div class="seg">${RESTS.map(x => `<button class="${e.rest === x ? 'on' : ''}" data-act="r-erest" data-v="${x}">${x}</button>`).join('')}</div>
      <input data-ef="rest" value="${restCustom ? esc(e.rest) : ''}" placeholder="u otro: 45 s, 3–4 min…" style="margin-top:6px">
      <label>Tempo (opcional)</label><input data-ef="tempo" value="${esc(e.tempo || '')}" placeholder="p. ej. 3-1-1">
      <label class="row" style="margin-top:14px;color:var(--text);font-size:15px"><input type="checkbox" data-esame ${same ? 'checked' : ''} style="width:auto"> Igual en todos los ciclos</label>
      ${same ? `<div class="grid3"><div><label>Series</label><input inputmode="numeric" data-ep="sets" data-c="all" value="${esc(p.sets)}"></div><div><label>Reps</label><input data-ep="reps" data-c="all" value="${esc(p.reps)}" placeholder="8–10"></div><div><label>RIR</label><input data-ep="rir" data-c="all" value="${esc(p.rir ?? '')}" placeholder="2"></div></div>`
        : `<table class="cyc-table"><tr><th>Ciclo</th><th>Series</th><th>Reps</th><th>RIR</th></tr>${e.plan.map((x, ci) => `<tr><td>${ci + 1}${r.cycles[ci] && r.cycles[ci].phase ? '<br><span class="small muted">' + esc(r.cycles[ci].phase) + '</span>' : ''}</td><td><input inputmode="numeric" data-ep="sets" data-c="${ci}" value="${esc(x.sets)}"></td><td><input data-ep="reps" data-c="${ci}" value="${esc(x.reps)}"></td><td><input data-ep="rir" data-c="${ci}" value="${esc(x.rir ?? '')}"></td></tr>`).join('')}</table>`}
      <p class="small muted">Reps como rango (8–10) o número fijo (12). Cuando llegues al tope en todas las series, la app te dirá que subas carga.</p>
      <button class="primary block" data-act="r-edone" style="margin-top:12px">Hecho</button>`);
  }

  // buscador de ejercicios
  function sheetPick() {
    const muscles = [...new Set(allEx().map(e => e.muscle).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    openSheet(`<h2 style="margin-top:0">${pk.ei != null ? 'Cambiar ejercicio' : 'Añadir ejercicio'}</h2>
      <input type="search" data-rq placeholder="Buscar ejercicio o músculo" autocomplete="off">
      <div id="rpick" style="margin-top:8px">${pickList('')}</div>
      <details style="margin-top:10px"><summary>Crear un ejercicio nuevo</summary>
        <label>Nombre</label><input data-nx="name" placeholder="p. ej. Press Hammer inclinado">
        <label>Músculo</label><select data-nx="muscle">${muscles.map(m => `<option>${esc(m)}</option>`).join('')}<option>Otro</option></select>
        <label>Máquina o material (opcional)</label><input data-nx="equipment">
        <label>Enlace a un vídeo (opcional)</label><input data-nx="video" inputmode="url" placeholder="https://…">
        <button class="primary block" data-act="r-xnew" style="margin-top:10px">Crear y ${pk.ei != null ? 'usar' : 'añadir'}</button></details>
      <button class="block" data-act="close" style="margin-top:12px">Cancelar</button>`);
  }
  function pickList(q) {
    const n = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const nq = n(q).trim();
    const list = allEx().filter(e => !nq || nq.split(/\s+/).every(w => n(e.name + ' ' + e.muscle + ' ' + (e.equipment || '')).includes(w)));
    const groups = {};
    list.forEach(e => (groups[e.muscle || 'Otro'] = groups[e.muscle || 'Otro'] || []).push(e));
    return Object.keys(groups).sort((a, b) => a.localeCompare(b, 'es')).map(m => `<p class="small muted" style="margin:10px 0 4px">${esc(m)}</p>${groups[m].map(e => `<button class="lib-item" data-act="r-xpick" data-name="${esc(e.name)}"><b>${esc(e.name)}</b>${e.equipment ? `<span class="sub">${esc(e.equipment)}</span>` : ''}</button>`).join('')}`).join('') || '<p class="small muted">No hay ninguno con ese nombre. Créalo abajo.</p>';
  }
  function newExercise(name, nCycles) {
    const x = libGet(name) || {};
    return { name, muscle: x.muscle || '', bold: false, type: 'secundario', tempo: '', rest: '90–120 s', plan: Array.from({ length: nCycles }, () => ({ sets: 3, reps: '10–12', rir: '2' })) };
  }
  function applyPick(name) {
    const r = rt(pk.rid), s = r.sessions[pk.si];
    if (pk.ei != null) { const e = s.exercises[pk.ei]; e.name = name; e.muscle = (libGet(name) || {}).muscle || e.muscle; }
    else s.exercises.push(newExercise(name, r.cycles.length));
    save(); closeSheet(); rerender();
    if (pk.ei == null) { ed = { rid: pk.rid, si: pk.si, ei: s.exercises.length - 1 }; sheetEx(); }
  }
  function clampPos(r) {
    if (r.id !== R().id || !S.pos) return;
    if (S.pos.idx > r.sessions.length - 1) S.pos.idx = Math.max(0, r.sessions.length - 1);
  }

  function useRoutine(id) {
    if (S.current) { toast('Termina o descarta la sesión en curso antes de cambiar de rutina'); return; }
    if (S.pos) S.routinePos[S.activeRoutine] = S.pos;
    S.activeRoutine = id; S.pos = S.routinePos[id] || null;
    save(); ui.tab = 'hoy'; render(); window.scrollTo(0, 0);
    toast('Rutina activada');
  }

  function click(a, el) {
    const d = el.dataset, r = cur();
    switch (a) {
      case 'r-use': useRoutine(d.id); return true;
      case 'r-edit': ui.editR = d.id; ui.tab = 'rutina'; render(); window.scrollTo(0, 0); return true;
      case 'r-back': ui.tab = 'plan'; render(); window.scrollTo(0, 0); return true;
      case 'r-new': {
        const n = { id: uid('r'), name: 'Rutina nueva', cycles: Array.from({ length: 4 }, () => ({ phase: '', note: '' })), sessions: [{ id: uid('s'), name: 'Día 1', focus: '', warmup: '', exercises: [] }] };
        S.routines.push(n); save(); ui.editR = n.id; ui.tab = 'rutina'; render(); window.scrollTo(0, 0); return true;
      }
      case 'r-dup': { const n = clone(rt(d.id)); n.id = uid('r'); n.name = n.name + ' (copia)'; delete n.builtIn; S.routines.push(n); save(); rerender(); toast('Rutina duplicada'); return true; }
      case 'r-del': if (confirmInline('rdel' + d.id)) { S.routines = S.routines.filter(x => x.id !== d.id); delete S.routinePos[d.id]; save(); rerender(); } return true;
      case 'r-cyc': {
        const v = +d.v;
        if (v > 0) { r.cycles.push({ phase: '', note: '' }); r.sessions.forEach(s => s.exercises.forEach(e => e.plan.push(clone(e.plan[e.plan.length - 1])))); }
        else if (r.cycles.length > 1) { r.cycles.pop(); r.sessions.forEach(s => s.exercises.forEach(e => { if (e.plan.length > r.cycles.length) e.plan.pop(); })); }
        save(); rerender(); return true;
      }
      case 'r-sadd': r.sessions.push({ id: uid('s'), name: 'Día ' + (r.sessions.length + 1), focus: '', warmup: '', exercises: [] }); save(); rerender(); return true;
      case 'r-sdel': if (r.sessions.length < 2) { toast('La rutina necesita al menos un día'); return true; }
        if (confirmInline('sdel' + d.i)) { r.sessions.splice(+d.i, 1); clampPos(r); save(); rerender(); } return true;
      case 'r-smove': { const i = +d.i, j = i + +d.v; [r.sessions[i], r.sessions[j]] = [r.sessions[j], r.sessions[i]]; save(); rerender(); return true; }
      case 'r-emove': { const ex = r.sessions[+d.si].exercises, i = +d.ei, j = i + +d.v; [ex[i], ex[j]] = [ex[j], ex[i]]; save(); rerender(); return true; }
      case 'r-edel': if (confirmInline('edel' + d.si + d.ei)) { r.sessions[+d.si].exercises.splice(+d.ei, 1); save(); rerender(); } return true;
      case 'r-eadd': pk = { rid: r.id, si: +d.si, ei: null }; sheetPick(); return true;
      case 'r-ex': ed = { rid: r.id, si: +d.si, ei: +d.ei }; sheetEx(); return true;
      case 'r-erepl': pk = { rid: ed.rid, si: ed.si, ei: ed.ei }; sheetPick(); return true;
      case 'r-xpick': applyPick(d.name); return true;
      case 'r-xnew': {
        const v = {}; document.querySelectorAll('[data-nx]').forEach(i => v[i.dataset.nx] = i.value.trim());
        if (!v.name) { toast('Pon un nombre'); return true; }
        if (!libGet(v.name)) S.customExercises.push({ name: v.name, muscle: v.muscle, equipment: v.equipment, video: v.video || null, technique: '', errors: '', alternative: '', custom: true });
        applyPick(v.name); return true;
      }
      case 'r-etype': { const e = exOpen(); e.type = d.v; e.bold = d.v === 'basico'; if (!e.restTouched) e.rest = d.v === 'basico' ? '2–3 min' : d.v === 'secundario' ? '90–120 s' : '60–90 s'; save(); sheetEx(); return true; }
      case 'r-erest': { const e = exOpen(); e.rest = d.v; e.restTouched = true; save(); sheetEx(); return true; }
      case 'r-edone': closeSheet(); rerender(); return true;
    }
    return false;
  }
  function exOpen() { return rt(ed.rid).sessions[ed.si].exercises[ed.ei]; }
  function input(t) {
    const d = t.dataset, r = cur();
    if ('rq' in d) { document.getElementById('rpick').innerHTML = pickList(t.value); return true; }
    if ('nx' in d) return true;
    if (!r && !ed) return false;
    if ('rname' in d) { r.name = t.value; save(); return true; }
    if (d.rphase != null) { r.cycles[+d.rphase].phase = t.value; save(); return true; }
    if (d.sname != null) { r.sessions[+d.sname].name = t.value; save(); return true; }
    if (d.sfocus != null) { r.sessions[+d.sfocus].focus = t.value; save(); return true; }
    if (d.swarm != null) { r.sessions[+d.swarm].warmup = t.value; save(); return true; }
    if (d.ef && ed) { const e = exOpen(); e[d.ef] = t.value; if (d.ef === 'rest') e.restTouched = true; save(); return true; }
    if (d.ep && ed) {
      const e = exOpen(), v = d.ep === 'sets' ? (parseInt(t.value, 10) || 1) : t.value;
      const set = p => { p[d.ep] = v; if (d.ep === 'reps') p.top = topFromReps(v); };
      if (d.c === 'all') e.plan.forEach(set); else set(e.plan[+d.c]);
      save(); return true;
    }
    return false;
  }
  function change(t) {
    if ('esame' in t.dataset && ed) { const e = exOpen(); e.perCycle = !t.checked; if (t.checked) { const p0 = e.plan[0]; e.plan = e.plan.map(() => clone(p0)); } save(); sheetEx(); return true; }
    return false;
  }
  return { card, view, click, input, change };
})();
function routinesCard() { return Rut.card(); }
