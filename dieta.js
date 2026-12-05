'use strict';
/* OmegaFit · dieta. Independiente del entreno. Usa las utilidades globales de app.js (S, save, render, esc…). */
const DD = window.DIET_DATA;
const Diet = (() => {
  const BASE = new Map(DD.foods.map(([name, kcal, p, c, g, fib]) => [name, { name, kcal, p, c, g, fib }]));
  const LETTERS = 'ABCDEFGH';
  let pick = null;          // estado del buscador de alimentos
  const clone = o => JSON.parse(JSON.stringify(o));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const r0 = n => Math.round(n || 0);
  const r1 = n => Math.round((n || 0) * 10) / 10;

  function ensure() {
    if (!S.dietCfg) S.dietCfg = clone(DD.cfg);
    if (!S.customFoods) S.customFoods = [];
    if (!S.shop) S.shop = { weeks: 1, days: clone(DD.shopDays), bought: {} };
    // formato antiguo de días ({m1:'A'}) → nuevo
    const map = { m1: 'c1', m2: 'c2', m3: 'c3', snack: 'c4' };
    for (const [d, v] of Object.entries(S.diet || {})) {
      if (v && !v.sel) { const sel = {}; for (const [k, x] of Object.entries(v)) if (map[k]) sel[map[k]] = x === 'S' ? 'A' : x; S.diet[d] = { sel, adj: {}, extra: [], weight: null, note: '' }; }
    }
  }
  function food(name) { return S.customFoods.find(f => f.name === name) || BASE.get(name) || { name, kcal: 0, p: 0, c: 0, g: 0, fib: 0, missing: true }; }
  function allFoods() { return [...S.customFoods.map(f => ({ ...f, custom: true })), ...BASE.values()]; }
  function itemM(it) { const f = food(it.f), k = (+it.g || 0) / 100; return { kcal: f.kcal * k, p: f.p * k, c: f.c * k, g: f.g * k }; }
  function sum(items) { const t = { kcal: 0, p: 0, c: 0, g: 0 }; for (const it of items || []) { const m = itemM(it); t.kcal += m.kcal; t.p += m.p; t.c += m.c; t.g += m.g; } return t; }
  function cfg() { return S.dietCfg; }
  function meal(id) { return cfg().meals.find(m => m.id === id); }
  function opt(m, k) { return m.options.find(o => o.k === k); }
  function mealTarget(m) { const t = cfg().target, f = (+m.pct || 0) / 100; return { kcal: t.kcal * f, p: t.p * f, c: t.c * f, g: t.g * f }; }
  function status(v, t, tol) {
    if (!t) return { cls: '', txt: '' };
    const d = Math.abs(v - t) / t * 100;
    if (d <= tol) return { cls: 'up', txt: 'Encaja' };
    if (d <= tol * 2) return { cls: 'warn', txt: 'Cerca' };
    return { cls: 'bad', txt: v > t ? 'Te pasas' : 'Te quedas corto' };
  }
  function optTitle(o) { return o.title || ('Opción ' + o.k); }
  function day(date) { return S.diet[date] = S.diet[date] || { sel: {}, adj: {}, extra: [], weight: null, note: '' }; }
  function peekDay(date) { return S.diet[date] || { sel: {}, adj: {}, extra: [] }; }
  function dayItems(dt, m) {
    const d = peekDay(dt); if (d.adj && d.adj[m.id]) return d.adj[m.id];
    const o = d.sel && d.sel[m.id] ? opt(m, d.sel[m.id]) : null; return o ? o.items : [];
  }
  function dayTotals(dt) {
    const t = { kcal: 0, p: 0, c: 0, g: 0 };
    for (const m of cfg().meals) { const s = sum(dayItems(dt, m)); for (const k in t) t[k] += s[k]; }
    const e = sum(peekDay(dt).extra); for (const k in t) t[k] += e[k];
    return t;
  }
  function active() { return cfg().meals.filter(m => +m.pct > 0); }

  // ----- piezas de interfaz -----
  function macroLine(s) { return `${r0(s.kcal)} kcal · ${r0(s.p)} P · ${r0(s.c)} C · ${r0(s.g)} G`; }
  function itemsHtml(items, scope) {
    // scope: {s:'menu'|'day'|'extra', m, o}
    const a = `data-scope="${scope.s}" data-m="${scope.m || ''}" data-o="${scope.o || ''}"`;
    return `<div class="items-list">${items.map((it, i) => {
      const f = food(it.f), m = itemM(it);
      return `<div class="food-row"><div class="grow"><div class="fname">${esc(it.f)}${f.missing ? ' <span class="tag warn">sin datos</span>' : ''}</div><div class="small muted">${r0(m.kcal)} kcal · ${r1(m.p)} P · ${r1(m.c)} C · ${r1(m.g)} G</div></div>
        <input class="grams" inputmode="decimal" value="${esc(it.g)}" data-dg ${a} data-i="${i}" aria-label="gramos"><span class="small muted">g</span>
        <button class="sm" data-act="d-swapfood" ${a} data-i="${i}" aria-label="Cambiar alimento">⇄</button>
        <button class="sm" data-act="d-delfood" ${a} data-i="${i}" aria-label="Quitar">×</button></div>`;
    }).join('')}</div>
    <button class="ghost sm" data-act="d-addfood" ${a}>+ Añadir alimento</button>`;
  }
  function bar(label, v, t, unit) {
    const p = t ? Math.min(100, v / t * 100) : 0, over = t && v > t * 1.05;
    return `<div class="mrow"><div class="row between small"><span>${label}</span><span>${r0(v)} / ${r0(t)} ${unit}</span></div><div class="bar ${over ? 'over' : ''}"><i style="width:${p}%"></i></div></div>`;
  }

  function view() {
    ensure();
    const sub = ui.dietSub || 'dia';
    const tabs = [['dia', 'Día'], ['menu', 'Menú'], ['compra', 'Compra'], ['ajustes', 'Ajustes']];
    let h = `<h1>Dieta</h1><div class="seg" style="margin-bottom:12px">${tabs.map(([k, l]) => `<button class="${sub === k ? 'on' : ''}" data-act="d-sub" data-v="${k}">${l}</button>`).join('')}</div>`;
    h += { dia: viewDay, menu: viewMenu, compra: viewShop, ajustes: viewSettings }[sub]();
    return h;
  }

  function viewDay() {
    const dt = ui.dietDate, d = peekDay(dt), t = dayTotals(dt), tg = cfg().target;
    const st = status(t.kcal, tg.kcal, cfg().tolDay), diff = r0(tg.kcal - t.kcal);
    let h = `<div class="row between card" style="padding:8px"><button class="sm" data-act="d-prev">‹</button><b>${dt === today() ? 'Hoy' : esc(fmtDate(dt, true))}</b><button class="sm" data-act="d-next">›</button></div>
    <div class="card">${bar('Calorías', t.kcal, tg.kcal, 'kcal')}${bar('Proteínas', t.p, tg.p, 'g')}${bar('Hidratos', t.c, tg.c, 'g')}${bar('Grasas', t.g, tg.g, 'g')}
    <p class="small">${t.kcal ? `<span class="tag ${st.cls}">${st.txt}</span> ` : ''}${t.kcal ? (diff > 0 ? `Te faltan ${diff} kcal.` : diff < 0 ? `Te pasas ${-diff} kcal.` : 'Clavado.') : 'Elige una opción en cada comida.'}</p></div>`;
    for (const m of active()) {
      const sel = d.sel && d.sel[m.id], adj = d.adj && d.adj[m.id], items = dayItems(dt, m), s = sum(items), mt = mealTarget(m);
      const ms = status(s.kcal, mt.kcal, cfg().tolMeal);
      const opts = m.options.filter(o => o.items.length);
      h += `<div class="card"><div class="row between"><h3>${esc(m.name)}</h3><span class="small muted">${r0(mt.kcal)} kcal</span></div>
        <div class="chips">${opts.map(o => `<button class="chip ${sel === o.k ? 'on' : ''}" data-act="d-pick" data-m="${m.id}" data-k="${o.k}">${o.k}</button>`).join('')}<button class="chip ${!sel ? 'on' : ''}" data-act="d-pick" data-m="${m.id}" data-k="">Nada</button></div>`;
      if (sel) {
        const o = opt(m, sel);
        h += `<p style="margin:10px 0 4px"><b>${esc(optTitle(o))}</b> ${adj ? '<span class="tag swap">ajustada hoy</span>' : ''}</p>
          ${itemsHtml(items, { s: 'day', m: m.id })}
          <p class="small"><span class="tag ${ms.cls}">${ms.txt}</span> ${macroLine(s)}</p>
          ${adj ? `<button class="ghost sm" data-act="d-unadj" data-m="${m.id}">Volver a la opción original</button>` : '<p class="small muted">Si cambias algo aquí, solo afecta a este día. Para cambiar la opción siempre, ve a Menú.</p>'}`;
      }
      h += `</div>`;
    }
    const ex = d.extra || [];
    h += `<div class="card"><h3>Fuera del plan</h3><p class="small muted">Lo que comas aparte: un café con leche, una cerveza, una comida fuera…</p>${itemsHtml(ex, { s: 'extra' })}${ex.length ? `<p class="small">${macroLine(sum(ex))}</p>` : ''}</div>
    <div class="card"><div class="row"><div class="grow"><label>Peso de hoy (kg)</label><input inputmode="decimal" data-dset="weight" value="${esc(d.weight ?? '')}" placeholder="${esc(lastWeight() ?? '')}"></div></div>
    <label>Notas (hambre, energía, sueño…)</label><input data-dset="note" value="${esc(d.note || '')}"></div>`;
    return h;
  }

  function viewMenu() {
    let h = `<p class="small muted">Tus opciones de cada comida. Cambia alimentos y gramos; las kcal y macros se recalculan solos. Los cambios valen para todos los días.</p>`;
    for (const m of cfg().meals) {
      const mt = mealTarget(m);
      h += `<details class="menu-meal" ${ui.menuOpen === m.id ? 'open' : ''} data-menu="${m.id}"><summary>${esc(m.name)} <span class="small muted">· ${+m.pct ? r0(mt.kcal) + ' kcal' : 'desactivada'}</span></summary>`;
      if (!+m.pct) h += `<p class="small muted">Esta comida tiene 0 % de las kcal. Actívala en Ajustes para que salga en el día.</p>`;
      for (const o of m.options) {
        const s = sum(o.items), st = status(s.kcal, mt.kcal, cfg().tolMeal);
        h += `<div class="opt-card"><div class="row"><b>${o.k}</b><input class="grow" data-otitle data-m="${m.id}" data-o="${o.k}" value="${esc(o.title)}" placeholder="Nombre del plato"></div>
          ${itemsHtml(o.items, { s: 'menu', m: m.id, o: o.k })}
          ${o.items.length ? `<p class="small">${+m.pct ? `<span class="tag ${st.cls}">${st.txt}</span> ` : ''}${macroLine(s)}</p>` : ''}
          <button class="ghost sm danger" data-act="d-delopt" data-m="${m.id}" data-o="${o.k}">Borrar opción ${o.k}</button></div>`;
      }
      if (m.options.length < LETTERS.length) h += `<button class="sm" data-act="d-addopt" data-m="${m.id}">+ Nueva opción</button>`;
      h += `</details>`;
    }
    return h;
  }

  function shopList() {
    const tot = new Map(), w = +S.shop.weeks || 1;
    for (const m of active()) for (const o of m.options) {
      const n = +S.shop.days[m.id + o.k] || 0; if (!n) continue;
      for (const it of o.items) tot.set(it.f, (tot.get(it.f) || 0) + (+it.g || 0) * n * w);
    }
    return [...tot.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }
  function viewShop() {
    let h = `<div class="card"><label>Semanas que cubre la compra</label><input inputmode="decimal" data-shop="weeks" value="${esc(S.shop.weeks)}">
      <p class="small muted">Pon cuántos días a la semana vas a comer cada opción.</p>`;
    for (const m of active()) {
      const opts = m.options.filter(o => o.items.length);
      const total = opts.reduce((a, o) => a + (+S.shop.days[m.id + o.k] || 0), 0);
      h += `<h3 style="margin-top:14px">${esc(m.name)} <span class="small ${total === 7 ? 'muted' : ''}" style="${total > 7 ? 'color:var(--danger)' : ''}">· ${total} de 7 días</span></h3>
        ${opts.map(o => `<div class="row" style="margin-bottom:6px"><span class="grow small">${o.k} · ${esc(optTitle(o))}</span><input class="grams" inputmode="numeric" data-shop="day" data-k="${m.id + o.k}" value="${esc(S.shop.days[m.id + o.k] || 0)}"><span class="small muted">días</span></div>`).join('')}`;
    }
    h += `</div>`;
    const list = shopList();
    h += `<div class="card"><div class="row between"><h3>Qué comprar</h3>${list.length ? '<button class="ghost sm" data-act="d-unbuy">Desmarcar todo</button>' : ''}</div>`;
    if (!list.length) h += `<p class="small muted">Pon días a alguna opción para calcular la lista.</p>`;
    h += list.map(([f, g]) => {
      const on = !!S.shop.bought[f];
      const qty = /huevo entero/i.test(f) ? `${Math.ceil(g / 50)} huevos` : g >= 1000 ? `${r1(g / 1000).toLocaleString('es-ES')} kg` : `${r0(g)} g`;
      return `<button class="shop-row ${on ? 'on' : ''}" data-act="d-buy" data-f="${esc(f)}"><span class="box">${on ? '✓' : ''}</span><span class="grow">${esc(f)}</span><b>${qty}</b></button>`;
    }).join('');
    h += `<p class="small muted">Cantidades en crudo, como se pesan en el plan.</p></div>`;
    return h;
  }

  function viewSettings() {
    const c = cfg(), t = c.target, mk = r0(t.p * 4 + t.c * 4 + t.g * 9), pct = c.meals.reduce((a, m) => a + (+m.pct || 0), 0);
    const inp = (k, l, v, extra = '') => `<div><label>${l}</label><input inputmode="decimal" data-cfg="${k}" value="${esc(v)}" ${extra}></div>`;
    let h = `<div class="card"><h3>Objetivo diario</h3><div class="grid2">${inp('kcal', 'Calorías (kcal)', t.kcal)}${inp('p', 'Proteínas (g)', t.p)}${inp('c', 'Hidratos (g)', t.c)}${inp('g', 'Grasas (g)', t.g)}</div>
      <p class="small ${Math.abs(mk - t.kcal) > 30 ? '' : 'muted'}" style="${Math.abs(mk - t.kcal) > 30 ? 'color:var(--warn)' : ''}">Los macros suman ${mk} kcal (P×4 + H×4 + G×9)${Math.abs(mk - t.kcal) > 30 ? ', no cuadra con las calorías' : ''}.</p>
      <div class="grid2">${inp('weight', 'Peso de referencia (kg)', c.weight)}${inp('tolMeal', 'Margen por comida (%)', c.tolMeal)}${inp('tolDay', 'Margen del día (%)', c.tolDay)}</div>
      <p class="small muted">Con ${esc(c.weight)} kg: ${r1(t.p / c.weight)} g/kg de proteína, ${r1(t.c / c.weight)} de hidratos y ${r1(t.g / c.weight)} de grasa.</p></div>
    <div class="card"><h3>Reparto por comidas</h3>
      ${c.meals.map(m => `<div class="row" style="margin-bottom:6px"><input class="grow" data-mname="${m.id}" value="${esc(m.name)}"><input class="grams" inputmode="decimal" data-mpct="${m.id}" value="${esc(m.pct)}"><span class="small muted">%</span></div>`).join('')}
      <p class="small" style="${pct !== 100 ? 'color:var(--warn)' : ''}">Total: ${r1(pct)} %${pct !== 100 ? ' (debería sumar 100 %)' : ''}. 0 % desactiva la comida.</p></div>
    <div class="card"><h3>Mis alimentos</h3><p class="small muted">La base tiene ${BASE.size} alimentos por 100 g. Si falta alguno, añádelo con los datos de la etiqueta.</p>
      ${S.customFoods.map((f, i) => `<div class="food-row"><div class="grow"><div class="fname">${esc(f.name)}</div><div class="small muted">${f.kcal} kcal · ${f.p} P · ${f.c} C · ${f.g} G por 100 g</div></div><button class="sm" data-act="d-delcustom" data-i="${i}">×</button></div>`).join('')}
      <div class="grid2"><div style="grid-column:1/-1"><label>Nombre</label><input data-newf="name" placeholder="p. ej. Yogur proteico Hacendado"></div>
      <div><label>kcal / 100 g</label><input inputmode="decimal" data-newf="kcal"></div><div><label>Proteínas / 100 g</label><input inputmode="decimal" data-newf="p"></div>
      <div><label>Hidratos / 100 g</label><input inputmode="decimal" data-newf="c"></div><div><label>Grasas / 100 g</label><input inputmode="decimal" data-newf="g"></div></div>
      <button class="sm" data-act="d-newfood" style="margin-top:10px">Añadir alimento</button></div>
    <button class="ghost sm danger" data-act="d-restore">Restaurar el menú y objetivos de tu Excel</button>`;
    return h;
  }

  // ----- buscador de alimentos -----
  function targetArr(sc, create) {
    if (sc.s === 'menu') return opt(meal(sc.m), sc.o).items;
    const d = day(ui.dietDate);
    if (sc.s === 'extra') return d.extra = d.extra || [];
    d.adj = d.adj || {};
    if (!d.adj[sc.m] && create) { const m = meal(sc.m), o = opt(m, d.sel[sc.m]); d.adj[sc.m] = clone(o ? o.items : []); }
    return d.adj[sc.m] || dayItems(ui.dietDate, meal(sc.m));
  }
  function mainMacro(f) { const a = [['p', f.p * 4], ['c', f.c * 4], ['g', f.g * 9]]; a.sort((x, y) => y[1] - x[1]); return a[0][0]; }
  function equivGrams(oldIt, nf) {
    const of = food(oldIt.f), k = mainMacro(of), have = of[k] * (+oldIt.g || 0) / 100;
    if (nf[k] > 0) return { g: Math.round(have / nf[k] * 100), k };
    const kc = of.kcal * (+oldIt.g || 0) / 100; return { g: nf.kcal ? Math.round(kc / nf.kcal * 100) : +oldIt.g, k: 'kcal' };
  }
  const KN = { p: 'proteína', c: 'hidratos', g: 'grasa', kcal: 'calorías' };
  function openPicker(sc, idx) {
    pick = { sc, idx, q: '', f: null, g: '' };
    const swap = idx != null;
    const old = swap ? targetArr(sc, false)[idx] : null;
    openSheet(`<h2 style="margin-top:0">${swap ? 'Cambiar ' + esc(old.f) : 'Añadir alimento'}</h2>
      ${swap ? `<p class="small muted">Te propongo los gramos que mantienen el mismo macro principal (método IIFYM).</p>` : ''}
      <input type="search" data-pq placeholder="Buscar: pollo, arroz, yogur…" autocomplete="off">
      <div id="pick-res" style="margin-top:8px">${pickResults('')}</div>
      <div id="pick-step"></div>
      <button class="block" data-act="close" style="margin-top:12px">Cancelar</button>`);
    setTimeout(() => { const i = document.querySelector('[data-pq]'); if (i) i.focus(); }, 50);
  }
  function pickResults(q) {
    const nq = norm(q).trim();
    let list = allFoods();
    if (nq) { const words = nq.split(/\s+/); list = list.filter(f => words.every(w => norm(f.name).includes(w))); list.sort((a, b) => (norm(a.name).startsWith(nq) ? 0 : 1) - (norm(b.name).startsWith(nq) ? 0 : 1) || a.name.length - b.name.length); }
    else { const used = new Set(cfg().meals.flatMap(m => m.options.flatMap(o => o.items.map(i => i.f)))); list = list.filter(f => used.has(f.name) || f.custom); }
    if (!list.length) return '<p class="small muted">No está en la base. Añádelo en Dieta > Ajustes > Mis alimentos.</p>';
    return (nq ? '' : '<p class="small muted">Alimentos de tu plan. Escribe para buscar entre todos.</p>') + list.slice(0, 40).map(f => `<button class="lib-item" data-act="d-pf" data-f="${esc(f.name)}"><b>${esc(f.name)}</b><span class="sub">${f.kcal} kcal · ${f.p} P · ${f.c} C · ${f.g} G por 100 g${f.custom ? ' · tuyo' : ''}</span></button>`).join('');
  }
  function pickStep(name) {
    const nf = food(name); pick.f = name;
    let g = 100, note = '';
    if (pick.idx != null) { const old = targetArr(pick.sc, false)[pick.idx]; const e = equivGrams(old, nf); g = e.g; note = `Mantiene la ${KN[e.k]} de ${old.g} g de ${esc(old.f)}.`; }
    pick.g = g;
    document.getElementById('pick-res').innerHTML = '';
    document.querySelector('[data-pq]').style.display = 'none';
    document.getElementById('pick-step').innerHTML = `<div class="card"><b>${esc(name)}</b>${note ? `<p class="small muted">${note}</p>` : ''}
      <label>Gramos</label><input inputmode="decimal" data-pg value="${g}">
      <p class="small" id="pick-prev">${macroLine(itemM({ f: name, g }))}</p>
      <button class="primary block" data-act="d-pok">${pick.idx != null ? 'Cambiar' : 'Añadir'}</button></div>`;
  }
  function pickConfirm() {
    const g = num(pick.g); if (!g) { toast('Pon los gramos'); return; }
    const arr = targetArr(pick.sc, true);
    if (pick.idx != null) arr[pick.idx] = { f: pick.f, g }; else arr.push({ f: pick.f, g });
    save(); closeSheet(); rerender();
  }
  function rerender() { const y = window.scrollY; render(); window.scrollTo(0, y); }

  // ----- eventos -----
  function click(a, el) {
    const d = el.dataset;
    const sc = { s: d.scope, m: d.m, o: d.o };
    switch (a) {
      case 'd-sub': ui.dietSub = d.v; render(); window.scrollTo(0, 0); return true;
      case 'd-prev': ui.dietDate = addDays(ui.dietDate, -1); render(); return true;
      case 'd-next': ui.dietDate = addDays(ui.dietDate, 1); render(); return true;
      case 'd-pick': { const x = day(ui.dietDate); if (d.k) x.sel[d.m] = d.k; else delete x.sel[d.m]; if (x.adj) delete x.adj[d.m]; save(); rerender(); return true; }
      case 'd-unadj': { const x = day(ui.dietDate); delete x.adj[d.m]; save(); rerender(); return true; }
      case 'd-addfood': openPicker(sc, null); return true;
      case 'd-swapfood': openPicker(sc, +d.i); return true;
      case 'd-delfood': { targetArr(sc, true).splice(+d.i, 1); save(); rerender(); return true; }
      case 'd-pf': pickStep(d.f); return true;
      case 'd-pok': pickConfirm(); return true;
      case 'd-addopt': { const m = meal(d.m); const k = [...LETTERS].find(L => !m.options.some(o => o.k === L)); m.options.push({ k, title: '', items: [] }); ui.menuOpen = m.id; save(); rerender(); return true; }
      case 'd-delopt': if (confirmInline('do' + d.m + d.o)) { const m = meal(d.m); m.options = m.options.filter(o => o.k !== d.o); ui.menuOpen = m.id; save(); rerender(); } return true;
      case 'd-buy': S.shop.bought[d.f] = !S.shop.bought[d.f]; save(); rerender(); return true;
      case 'd-unbuy': S.shop.bought = {}; save(); rerender(); return true;
      case 'd-newfood': {
        const v = {}; document.querySelectorAll('[data-newf]').forEach(i => v[i.dataset.newf] = i.value.trim());
        if (!v.name) { toast('Pon un nombre'); return true; }
        if (allFoods().some(f => norm(f.name) === norm(v.name))) { toast('Ya existe un alimento con ese nombre'); return true; }
        S.customFoods.push({ name: v.name, kcal: num(v.kcal) || 0, p: num(v.p) || 0, c: num(v.c) || 0, g: num(v.g) || 0, fib: 0 }); save(); rerender(); toast('Alimento añadido'); return true;
      }
      case 'd-delcustom': if (confirmInline('dc' + d.i)) { S.customFoods.splice(+d.i, 1); save(); rerender(); } return true;
      case 'd-restore': if (confirmInline('drestore')) { S.dietCfg = clone(DD.cfg); S.shop = { weeks: 1, days: clone(DD.shopDays), bought: {} }; save(); render(); toast('Menú restaurado'); } return true;
    }
    return false;
  }
  function input(t) {
    const d = t.dataset;
    if ('pq' in d) { document.getElementById('pick-res').innerHTML = pickResults(t.value); return true; }
    if ('pg' in d) { pick.g = t.value; document.getElementById('pick-prev').textContent = macroLine(itemM({ f: pick.f, g: num(t.value) || 0 })); return true; }
    if ('dg' in d) { const arr = targetArr({ s: d.scope, m: d.m, o: d.o }, true); arr[+d.i].g = num(t.value) || 0; save(); return true; }
    if ('otitle' in d) { opt(meal(d.m), d.o).title = t.value; save(); return true; }
    if (d.dset) { const x = day(ui.dietDate); x[d.dset] = d.dset === 'weight' ? num(t.value) : t.value; save(); return true; }
    if (d.cfg) { const c = cfg(); if (['kcal', 'p', 'c', 'g'].includes(d.cfg)) c.target[d.cfg] = num(t.value) || 0; else c[d.cfg] = num(t.value) || 0; save(); return true; }
    if (d.mname) { meal(d.mname).name = t.value; save(); return true; }
    if (d.mpct) { meal(d.mpct).pct = num(t.value) || 0; save(); return true; }
    if (d.shop === 'weeks') { S.shop.weeks = num(t.value) || 1; save(); return true; }
    if (d.shop === 'day') { S.shop.days[d.k] = num(t.value) || 0; save(); return true; }
    return false;
  }
  function change(t) {
    // al salir de un campo numérico, se repinta para recalcular totales
    const d = t.dataset;
    if ('dg' in d || d.cfg || d.mpct || d.shop) { rerender(); return true; }
    return false;
  }
  function toggle(el) { if (el.dataset.menu) ui.menuOpen = el.open ? el.dataset.menu : (ui.menuOpen === el.dataset.menu ? null : ui.menuOpen); }

  function lastWeight() {
    const ds = Object.keys(S.diet || {}).sort().reverse();
    for (const k of ds) if (S.diet[k] && S.diet[k].weight) return S.diet[k].weight;
    return null;
  }
  function weights() { return Object.entries(S.diet || {}).filter(([, v]) => v && v.weight).map(([date, v]) => ({ date, weight: v.weight })); }
  function summary() {
    ensure();
    const t = dayTotals(today()), tg = cfg().target, n = active().filter(m => peekDay(today()).sel[m.id]).length;
    return `<div class="card"><div class="row between"><h3>Dieta de hoy</h3><button class="ghost sm" data-act="goto" data-tab="dieta">Abrir</button></div>
    <p class="small">${r0(t.kcal)} de ${r0(tg.kcal)} kcal · P ${r0(t.p)} de ${r0(tg.p)} g · ${n} de ${active().length} comidas elegidas</p>
    <div class="bar ${t.kcal > tg.kcal * 1.05 ? 'over' : ''}"><i style="width:${Math.min(100, t.kcal / tg.kcal * 100)}%"></i></div></div>`;
  }
  return { ensure, view, click, input, change, toggle, summary, weights };
})();
