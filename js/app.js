/* Oberfläche: Plan laden, prüfen, an den Platz anpassen. Alles bleibt im Browser. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', { TYPES } = Models;
  const de = (v, n = 1) => v.toFixed(n).replace('.', ','), num = v => parseFloat(String(v).replace(',', '.')), deg = Math.PI / 180;
  let C = null;            // aktueller Plan: {id,name,w,h,img,obs,place}
  let src = null, quad = null, sel = -1, view = 'start', undo = [], end3d = null, vb = null;

  /* ---------- Hilfen ---------- */
  $('toast').onclick = () => { $('toast').hidden = true; };
  let tt; function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 6000); }
  const el = (n, a, ...k) => { const e = document.createElementNS(NS, n); for (const i in a) e.setAttribute(i, a[i]); e.append(...k); return e; };
  const btn = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; if (c) b.className = c; return b; };
  const row = (...k) => { const d = document.createElement('div'); d.className = 'row'; d.append(...k); return d; };
  const busy = async f => { $('busy').hidden = false; await new Promise(r => setTimeout(r, 60)); try { return await f(); } finally { $('busy').hidden = true; } };
  const at = (svg, e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };

  /* ---------- Speichern ---------- */
  const KEY = 'parcours-v1';
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  function save() {
    if (!C) return; const l = all().filter(c => c.id !== C.id); l.unshift(C);
    try { localStorage.setItem(KEY, JSON.stringify(l)); }
    catch { try { localStorage.setItem(KEY, JSON.stringify([C, ...l.slice(1).map(c => ({ ...c, img: null }))])); toast('Der Speicher ist voll. Bei älteren Plänen wurde das Hintergrundbild entfernt, die Geräte bleiben.'); } catch { toast('Der Plan konnte nicht gespeichert werden.'); } }
  }
  const mark = () => { undo.push(JSON.stringify({ obs: C.obs, place: C.place })); if (undo.length > 40) undo.shift(); $('undo').hidden = false; };
  $('undo').onclick = () => { const u = undo.pop(); if (u) Object.assign(C, JSON.parse(u)); sel = -1; $('undo').hidden = !undo.length; save(); render(); };

  function list() {
    const l = all(); $('saved').hidden = !l.length;
    $('list').replaceChildren(...l.map(c => { const li = document.createElement('li'); let sure = false; const d = btn('Löschen', () => { if (!sure) { sure = true; d.textContent = 'Wirklich?'; return; } localStorage.setItem(KEY, JSON.stringify(all().filter(x => x.id !== c.id))); list(); }, 'del'); li.append(btn(c.name, () => open(c)), d); return li; }));
  }
  function open(c) { C = c; undo = []; sel = -1; vb = null; $('undo').hidden = true; $('title').value = c.name; go('plan'); }
  function create(o) {
    const w = o.w, h = o.h;
    open({ id: Date.now().toString(36), name: o.name || 'Neuer Plan', w, h, img: o.img || null, obs: o.obs || [], place: { W: w, H: h, s: 1, dx: 0, dy: 0, r: 0, A: [0, 0], B: [Math.min(w, 20), 0], ...o.place } }); save();
  }
  $('title').onchange = e => { C.name = e.target.value.trim() || 'Plan'; e.target.value = C.name; save(); };

  /* ---------- Ansichten ---------- */
  function go(v) {
    view = v; for (const m of document.querySelectorAll('main')) m.hidden = m.id !== 'v-' + v;
    const inPlan = ['plan', 'field', '3d', 'ar'].includes(v); $('tabs').hidden = !inPlan; $('title').hidden = !inPlan; if (!inPlan) $('undo').hidden = true;
    for (const b of $('tabs').children) b.toggleAttribute('aria-current', b.dataset.v === v);
    if (end3d) { end3d(); end3d = null; } if (v === 'start') list(); render();
  }
  $('tabs').onclick = e => { if (e.target.dataset.v) go(e.target.dataset.v); };
  $('home').onclick = () => { C = null; go('start'); };
  function render() {
    if (view === 'plan') drawPlan(); if (view === 'field') drawField(); if (view === 'frame') drawFrame();
    if (view === '3d') end3d = AR.preview(freshCanvas(), placed(), C.place.W, C.place.H);
    if (view === 'ar') { AR.warm(); const { A, B } = C.place, d = Math.hypot(B[0] - A[0], B[1] - A[1]); $('abText').textContent = `A und B, ${de(d)} m auseinander` + (A[1] === 0 && B[1] === 0 ? `, beide auf der vorderen Platzkante. A liegt ${A[0] ? de(A[0]) + ' m von der linken Ecke' : 'in der linken Ecke'}, B rechts davon.` : `. A: ${de(A[0])} m von links, ${de(A[1])} m von vorn. B: ${de(B[0])} m von links, ${de(B[1])} m von vorn.`); }
  }
  const freshCanvas = () => { const o = $('c3d'), n = o.cloneNode(); o.replaceWith(n); return n; };

  /* ---------- Datei laden ---------- */
  $('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); });
  async function load(f) {
    try {
      await busy(async () => {
        const cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true });
        if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
          if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf/pdf.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF-Leser nicht geladen')); document.head.append(s); });
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf/pdf.worker.min.js';
          const p = await (await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise).getPage(1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1800 / Math.max(v0.width, v0.height) });
          cv.width = v.width; cv.height = v.height; await p.render({ canvasContext: x, viewport: v }).promise;
        } else {
          const im = new Image(), u = URL.createObjectURL(f); im.src = u; await im.decode(); URL.revokeObjectURL(u);
          const k = Math.min(1, 2200 / Math.max(im.naturalWidth, im.naturalHeight)); cv.width = im.naturalWidth * k; cv.height = im.naturalHeight * k; x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
        }
        src = { data: x.getImageData(0, 0, cv.width, cv.height), url: cv.toDataURL('image/jpeg', .85), name: f.name.replace(/\.[^.]+$/, '') };
        const w = cv.width, h = cv.height, q = Detect.findFrame(src.data), box = q ? null : Detect.contentBox(src.data), s = q ? Detect.guessSize(src.data, q, glyph) : box;
        quad = q || (box && box.q) || [[w * .05, h * .08], [w * .95, h * .08], [w * .95, h * .92], [w * .05, h * .92]];
        $('fw').value = s ? s.w : ''; $('fh').value = s ? s.h : '';
        if (!s) { C = null; go('frame'); toast('Feld nicht automatisch gefunden. Zieh die vier Punkte auf die Ecken. Die Größe kannst du eintragen oder leer lassen.'); return; }
        recognize(s.w, s.h, q ? s.est && `Keine Meterzahlen gelesen, ich nehme ${s.w} × ${s.h} m an.` : `Kein Feldrand gefunden, ich nehme ${s.w} × ${s.h} m an, Sicherheitsabstand inklusive.`);
      });
    } catch (err) { console.error(err); toast('Diese Datei konnte nicht gelesen werden. Versuche ein Bild (JPG, PNG) oder ein PDF.'); }
  }

  function glyph(n, S, z) {     // Zahl als kleines Graubild, Vergleichsmuster für die Erkennung
    const g = document.createElement('canvas'), B = S * 4; g.width = g.height = B; const k = g.getContext('2d', { willReadFrequently: true });
    k.fillStyle = '#000'; k.fillRect(0, 0, B, B); k.fillStyle = '#fff'; k.font = `${12.2 * z * 4}px Arial,Helvetica,sans-serif`; k.textAlign = 'center'; k.fillText(n, S * 2, S * 2 + 4.4 * z * 4);
    const a = k.getImageData(0, 0, B, B).data, o = []; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v += a[((y * 4 + j) * B + x * 4 + i) * 4]; o.push(v); } return o;
  }
  function recognize(w, h, note) {
    const W = Math.round(w * Detect.PPM), H = Math.round(h * Detect.PPM), im = Detect.warp(src.data, quad, W, H), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(im.data, W, H), 0, 0); const url = cv.toDataURL('image/jpeg', .72), r = Detect.detect(im, w, h, glyph);
    const obs = r.obs.map(o => ({ type: o.type, nums: o.nums, x: o.x, y: o.y, rot: o.rot, line: o.line, check: o.check || undefined, unknown: o.unknown }));
    create({ w, h, img: url, obs, name: src.name });
    src.id = C.id; render();
    const c = obs.filter(o => o.check).length; toast((note ? note + ' Falls das nicht stimmt, tippe auf „Feldgröße stimmt nicht“. ' : '') + (obs.length ? `${obs.length} Geräte erkannt.` + (c ? ` ${c} davon bitte prüfen (gelb).` : ' Wirf trotzdem einen Blick darauf.') : 'Keine Geräte erkannt. Setze sie mit „Gerät hinzufügen“.'));
  }

  /* ---------- Ecken setzen ---------- */
  function drawFrame() {
    const s = $('frameSvg'), w = src.data.width, h = src.data.height, r = w / 32; s.setAttribute('viewBox', `${-r} ${-r} ${w + 2 * r} ${h + 2 * r}`);
    const poly = el('polygon', { points: quad.join(' '), fill: '#f26a0022', stroke: '#f26a00', 'stroke-width': w / 260 });
    s.replaceChildren(el('image', { href: src.url, width: w, height: h }), poly, ...quad.map((q, i) => { const c = el('circle', { cx: q[0], cy: q[1], r, fill: '#f26a0055', stroke: '#f26a00', 'stroke-width': w / 260 }); c.onpointerdown = e => { s.setPointerCapture(e.pointerId); s.onpointermove = m => { const p = at(s, m); quad[i] = [Math.min(w, Math.max(0, p[0])), Math.min(h, Math.max(0, p[1]))]; c.setAttribute('cx', quad[i][0]); c.setAttribute('cy', quad[i][1]); poly.setAttribute('points', quad.join(' ')); }; s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; }; }; return c; }));
  }
  $('frameGo').onclick = async () => {
    if (!$('fw').value && !$('fh').value) {
      const s = await busy(async () => Detect.guessSize(src.data, quad, glyph)).catch(() => null);
      if (s) { $('fw').value = s.w; $('fh').value = s.h; toast(`Vermutlich ${de(s.w)} × ${de(s.h)} m. Wenn das stimmt, tippe noch einmal auf „Geräte erkennen“.`); } else toast('Gib Breite und Tiefe des Feldes in Metern ein.');
      return;
    }
    const w = num($('fw').value), h = num($('fh').value); if (!(w >= 5 && w <= 100 && h >= 5 && h <= 100)) { toast('Gib Breite und Tiefe des Feldes in Metern ein.'); return; }
    try { await busy(async () => recognize(w, h)); } catch (e) { console.error(e); toast('Das hat nicht geklappt. Prüfe die vier Ecken.'); }
  };

  /* ---------- Gerätesymbole ---------- */
  function symbol(o, on, k = 1) {   // k: Vergrößerung der Schrift
    const { L, W } = Models.size(o), col = on ? '#1769ff' : o.check ? '#c98a00' : '#d23c00', g = el('g', { transform: `translate(${o.x} ${o.y}) rotate(${o.rot / deg})` });
    const st = { fill: 'none', stroke: col, 'stroke-width': .16, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }; let s0 = [-L / 2, 0];
    if (o.type === 'tunnel') { const l = Models.line(o); s0 = l[0]; g.append(el('polyline', { points: l.join(' '), ...st, 'stroke-width': .7, 'stroke-opacity': .45, 'stroke-linecap': 'butt' }), el('polyline', { points: l.join(' '), ...st })); }
    else { g.append(el('rect', { x: -L / 2, y: -W / 2, width: L, height: W, ...st, fill: col, 'fill-opacity': .25 })); if (o.type === 'slalom') for (let i = 0; i < 12; i++) g.append(el('circle', { cx: -3.3 + i * .6, cy: 0, r: .13, fill: col })); }
    g.append(el('path', { d: `M${s0[0] - 1.1} ${s0[1]}h.6m-.25-.25l.3.25-.3.25`, ...st, 'stroke-width': .12 }));
    g.append(el('rect', { x: -L / 2 - .7, y: -W / 2 - .7, width: L + 1.4, height: W + 1.4, fill: 'transparent' }));
    const c = Math.cos(o.rot), s = Math.sin(o.rot), u = s0[0] - 1.7 * k, tx = o.x + u * c - s0[1] * s, ty = o.y + u * s + s0[1] * c, t = o.nums.join('/');
    const G = el('g', {}, g); if (t) { const tw = (.95 + Math.max(0, t.length - 2) * .32) * k; G.append(el('rect', { x: tx - tw, y: ty - .85 * k, width: 2 * tw, height: 1.7 * k, rx: .85 * k, fill: col }), Object.assign(el('text', { x: tx, y: ty + .42 * k, 'font-size': 1.15 * k, 'text-anchor': 'middle', fill: '#fff' }), { textContent: t })); }
    return G;
  }

  /* ---------- Plan prüfen ---------- */
  function drawPlan() {
    const s = $('planSvg'), pad = 1.2; vb = vb || [-pad, -pad, C.w + 2 * pad, C.h + 2 * pad]; s.setAttribute('viewBox', vb.join(' '));
    const k = Math.max(.45, Math.min(1, vb[2] / 40)), kids = [el('rect', { width: C.w, height: C.h, fill: '#fff' })];
    if (C.img) kids.push(el('image', { href: C.img, width: C.w, height: C.h, preserveAspectRatio: 'none', opacity: .75 }));
    else for (let i = 0; i <= Math.max(C.w, C.h); i += 5) { if (i <= C.w) kids.push(el('path', { d: `M${i} 0V${C.h}`, stroke: '#ccd8d0', 'stroke-width': .05 })); if (i <= C.h) kids.push(el('path', { d: `M0 ${i}H${C.w}`, stroke: '#ccd8d0', 'stroke-width': .05 })); }
    C.obs.forEach((o, i) => { const g = symbol(o, i === sel, k); g.dataset.i = i; kids.push(g); });
    const o = C.obs[sel];
    if (o && o.type === 'tunnel') { const l = Models.line(o), c = Math.cos(o.rot), n = Math.sin(o.rot); [0, 3, 6].forEach(j => kids.push(Object.assign(el('circle', { cx: o.x + l[j][0] * c - l[j][1] * n, cy: o.y + l[j][0] * n + l[j][1] * c, r: .8 * k, fill: '#fff', stroke: '#1769ff', 'stroke-width': .2 }), { _h: j }))); }
    s.replaceChildren(...kids); panel();
  }
  const pts = new Map(); let act = null;
  { const s = $('planSvg');
    s.onpointerdown = e => {
      s.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { act = { kind: 'pinch', vb: [...vb], p: [...pts.values()].map(q => [...q]) }; return; }
      const p = at(s, e), g = e.target.closest('g[data-i]'), h = e.target._h;
      if (h !== undefined) { mark(); act = { kind: 'bend', j: h }; return; }
      if (g) { sel = +g.dataset.i; const o = C.obs[sel]; act = { kind: 'move', o, d: [o.x - p[0], o.y - p[1]], start: [e.clientX, e.clientY] }; drawPlan(); return; }
      act = { kind: 'pan', vb: [...vb], start: [e.clientX, e.clientY] };
    };
    s.onpointermove = e => {
      if (!pts.has(e.pointerId) || !act) return; pts.set(e.pointerId, [e.clientX, e.clientY]); const m = s.getScreenCTM(), z = m.a, p = at(s, e);
      if (act.kind === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], [c, d] = act.p, f = Math.min(3, Math.max(.1, Math.hypot(c[0] - d[0], c[1] - d[1]) / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])))); const w = Math.min(C.w * 1.6, Math.max(6, act.vb[2] * f)), r = w / act.vb[2]; const z0 = z * vb[2] / act.vb[2], dx = ((a[0] + b[0]) - (c[0] + d[0])) / 2 / z0, dy = ((a[1] + b[1]) - (c[1] + d[1])) / 2 / z0; vb = [act.vb[0] + act.vb[2] * (1 - r) / 2 - dx * r, act.vb[1] + act.vb[3] * (1 - r) / 2 - dy * r, w, act.vb[3] * r]; drawPlan(); }
      if (act.kind === 'pan') { vb = [act.vb[0] - (e.clientX - act.start[0]) / z, act.vb[1] - (e.clientY - act.start[1]) / z, act.vb[2], act.vb[3]]; s.setAttribute('viewBox', vb.join(' ')); if (Math.hypot(e.clientX - act.start[0], e.clientY - act.start[1]) > 6) act.moved = true; }
      if (act.kind === 'move') { if (!act.moved) { if (Math.hypot(e.clientX - act.start[0], e.clientY - act.start[1]) < 6) return; mark(); act.moved = true; } act.o.x = p[0] + act.d[0]; act.o.y = p[1] + act.d[1]; drawPlan(); }
      if (act.kind === 'bend') { bend(C.obs[sel], act.j, p); drawPlan(); }
    };
    s.onpointerup = s.onpointercancel = e => { pts.delete(e.pointerId); if (act && act.kind === 'pan' && !act.moved && sel >= 0) { sel = -1; drawPlan(); } if (act && act.kind !== 'pan') save(); act = null; };
    s.onwheel = e => { e.preventDefault(); zoom(1 + e.deltaY * .001); };
  }
  function zoom(f) { const w = Math.min(C.w * 1.6, Math.max(6, vb[2] * f)), r = w / vb[2]; let c = [vb[0] + vb[2] / 2, vb[1] + vb[3] / 2]; const o = C.obs[sel]; if (o && f < 1) c = [o.x, o.y]; vb = [c[0] - w / 2, c[1] - vb[3] * r / 2, w, vb[3] * r]; drawPlan(); }
  $('zin').onclick = () => zoom(.65); $('zout').onclick = () => zoom(1.5);

  // Tunnel über Anfang, Mitte und Ende formen
  function bend(o, j, p) {
    const l = Models.line(o), c = Math.cos(o.rot), n = Math.sin(o.rot), g = [0, 3, 6].map(k => [o.x + l[k][0] * c - l[k][1] * n, o.y + l[k][0] * n + l[k][1] * c]); g[j / 3] = p;
    const q = [2 * g[1][0] - (g[0][0] + g[2][0]) / 2, 2 * g[1][1] - (g[0][1] + g[2][1]) / 2], w = [0, 1, 2, 3, 4, 5, 6].map(i => { const t = i / 6, u = 1 - t; return [0, 1].map(a => u * u * g[0][a] + 2 * u * t * q[a] + t * t * g[2][a]); });
    o.x = (g[0][0] + g[2][0]) / 2; o.y = (g[0][1] + g[2][1]) / 2; o.rot = Math.atan2(g[2][1] - g[0][1], g[2][0] - g[0][0]); const C1 = Math.cos(o.rot), S1 = Math.sin(o.rot);
    o.line = w.map(([x, y]) => [(x - o.x) * C1 + (y - o.y) * S1, -(x - o.x) * S1 + (y - o.y) * C1]);
  }
  const len = o => { const l = Models.line(o); let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };

  function panel() {
    const P = $('planPanel'), o = C.obs[sel], edit = f => () => { mark(); f(); if (C.obs[sel]) delete C.obs[sel].check; save(); drawPlan(); };
    if (!o) {
      const n = C.obs.filter(x => x.check).length, p = document.createElement('p'), used = C.obs.flatMap(x => x.nums), max = Math.max(0, ...used), miss = []; for (let i = 1; i <= max; i++) if (!used.includes(i)) miss.push(i);
      p.textContent = !C.obs.length ? 'Noch keine Geräte. Füge das erste hinzu.' : `Feld ${de(C.w)} × ${de(C.h)} m, ${C.obs.length} Geräte, Nummern bis ${max}.` + (miss.length ? ` Es fehlt: ${miss.join(', ')}.` : '') + (n ? ` ${n} bitte prüfen (gelb).` : ' Tippe ein Gerät an, um es zu ändern.'); if (miss.length || n) p.className = 'warn';
      P.replaceChildren(p, ...(src && C.id === src.id ? [btn('Feldgröße stimmt nicht', () => go('frame'))] : []), row(btn('Gerät hinzufügen', () => { mark(); const c = [vb[0] + vb[2] / 2, vb[1] + vb[3] / 2]; C.obs.push({ type: 'huerde', nums: [miss[0] || max + 1], x: Math.min(C.w - 1, Math.max(1, c[0])), y: Math.min(C.h - 1, Math.max(1, c[1])), rot: 0 }); sel = C.obs.length - 1; save(); drawPlan(); }), btn('Weiter zum Platz', () => go('field'), 'btn'))); return;
    }
    const t = document.createElement('select'); t.setAttribute('aria-label', 'Gerät'); t.append(...Object.entries(TYPES).map(([k, v]) => new Option(v.name, k, false, k === o.type)));
    t.onchange = edit(() => { o.type = t.value; delete o.line; delete o.unknown; });
    const n = document.createElement('input'); n.value = o.nums.join(', '); n.inputMode = 'text'; n.setAttribute('aria-label', 'Nummern'); n.placeholder = 'Nummer'; n.onchange = edit(() => { o.nums = (n.value.match(/\d+/g) || []).map(Number); });
    const kids = [row(t, n)], turn = d => edit(() => { o.rot += d * deg; });
    kids.push(row(btn('↺ 5°', turn(-5)), btn('5° ↻', turn(5)), btn('Umdrehen', edit(() => { if (o.line) o.line = o.line.slice().reverse().map(p => [-p[0], -p[1]]); o.rot += Math.PI; }))));
    if (o.type === 'tunnel') { const h = document.createElement('p'); h.className = 'hint'; h.textContent = `Länge ${de(len(o))} m. Zieh die drei weißen Punkte, um den Tunnel zu formen.`; kids.push(h); }
    if (o.unknown) { const h = document.createElement('p'); h.className = 'warn'; h.textContent = 'Hier steht eine Nummer, aber das Gerät wurde nicht erkannt. Wähle es aus und zieh es an seinen Platz.'; kids.unshift(h); }
    kids.push(row(btn('Löschen', () => { mark(); C.obs.splice(sel, 1); sel = -1; save(); drawPlan(); }, 'del'), btn(o.check ? 'Stimmt so' : 'Fertig', () => { delete o.check; save(); sel = -1; drawPlan(); }, 'btn')));
    P.replaceChildren(...kids);
  }

  /* ---------- An den Platz anpassen ---------- */
  // Planmeter -> Platzmeter (y noch nach unten). Nur die Abstände wachsen, die Geräte nicht.
  function onField() { const { W, H, s, dx, dy, r } = C.place, c = Math.cos(r * deg), n = Math.sin(r * deg); return C.obs.map(o => { const x = (o.x - C.w / 2) * s, y = (o.y - C.h / 2) * s; return { ...o, check: undefined, x: W / 2 + dx + x * c - y * n, y: H / 2 + dy + x * n + y * c, rot: o.rot + r * deg }; }); }
  // für 3D und AR: y zählt von der vorderen Platzkante weg, Winkel gegen den Uhrzeigersinn
  const placed = () => onField().map(o => ({ ...o, y: C.place.H - o.y, rot: -o.rot })).sort((a, b) => (a.nums[0] || 99) - (b.nums[0] || 99));
  function corners(o) { const c = Math.cos(o.rot), n = Math.sin(o.rot), { L, W } = Models.size(o), l = o.type === 'tunnel' ? Models.line(o).flatMap(p => [[p[0], p[1] - .3], [p[0], p[1] + .3]]) : [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]; return l.map(([u, v]) => [o.x + u * c - v * n, o.y + u * n + v * c]); }
  // Platz, den der Hund am Zaun braucht: Sprünge m Meter in Laufrichtung davor und dahinter (seitlich dürfen sie nah stehen),
  // Steg, A-Wand und Wippe rundum 1 m, falls er herunterspringt, Tunnel und Slalom 1 m vor den Öffnungen.
  const JUMPS = ['huerde', 'doppel', 'mauer', 'reifen', 'weit'], HIGH = ['steg', 'wand', 'wippe'];
  function zone(o, m) {
    const c = Math.cos(o.rot), n = Math.sin(o.rot), { L, W } = Models.size(o), put = l => l.map(([u, v]) => [o.x + u * c - v * n, o.y + u * n + v * c]);
    if (o.type === 'tunnel') { const l = Models.line(o), k = l.length - 1, out = (p, q) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / d, p[1] + (p[1] - q[1]) / d]; }; return corners(o).concat(put([out(l[0], l[1]), out(l[k], l[k - 1])])); }
    const a = L / 2 + (JUMPS.includes(o.type) ? m : 1), b = HIGH.includes(o.type) ? W / 2 + 1 : .3; return corners(o).concat(put([[-a, -b], [a, -b], [a, b], [-a, b]]));
  }
  const bounds = (l, m) => { const p = l.flatMap(m ? o => zone(o, m) : corners); return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]; };

  function drawField() {
    const p = C.place, s = $('fieldSvg'), items = onField(); s.setAttribute('viewBox', `-2.5 -1.5 ${p.W + 5} ${p.H + 4.5}`);
    const kids = [el('rect', { width: p.W, height: p.H, fill: '#cfe8c8', stroke: '#10402a', 'stroke-width': .2 })];
    for (let i = 5; i < Math.max(p.W, p.H); i += 5) { if (i < p.W) kids.push(el('path', { d: `M${i} 0V${p.H}`, stroke: '#fff', 'stroke-width': .08 })); if (i < p.H) kids.push(el('path', { d: `M0 ${p.H - i}H${p.W}`, stroke: '#fff', 'stroke-width': .08 })); }
    const out = [], tight = []; for (const o of items) { const off = l => l.some(c => c[0] < 0 || c[1] < 0 || c[0] > p.W || c[1] > p.H), bad = off(corners(o)), near = !bad && p.fence !== false && off(zone(o, 2)); if (bad || near) (bad ? out : tight).push(o.nums.join('/') || TYPES[o.type].name); kids.push(symbol({ ...o, check: bad || near }, false, Math.max(.6, Math.min(1, p.W / 45)))); }
    for (const k of ['A', 'B']) kids.push(Object.assign(el('circle', { cx: p[k][0], cy: p.H - p[k][1], r: 1.3, fill: k === 'A' ? '#e4002b' : '#1769ff', stroke: '#fff', 'stroke-width': .2 }), { _k: k }), Object.assign(el('text', { x: p[k][0], y: p.H - p[k][1] + .6, 'font-size': 1.7, 'text-anchor': 'middle', fill: '#fff' }), { textContent: k }));
    kids.push(Object.assign(el('text', { x: p.W / 2, y: p.H + 2.3, 'font-size': 1.3, 'text-anchor': 'middle', fill: '#10402a' }), { textContent: 'vorn, hier stehst du' })); s.replaceChildren(...kids);
    const m = $('fieldMsg'); m.className = out.length || tight.length ? 'warn' : ''; m.textContent = out.length || tight.length ? [out.length && `Ragt über den Platz hinaus: ${out.join(', ')}`, tight.length && `Zu nah am Zaun: ${tight.join(', ')} (Sprünge brauchen etwa 2 m Landeplatz, Steg, A-Wand und Wippe 1 m)`].filter(Boolean).join('. ') : `Alles passt auf ${de(p.W)} × ${de(p.H)} m.`;
    if (document.activeElement !== $('pw')) $('pw').value = p.W; if (document.activeElement !== $('ph')) $('ph').value = p.H;
    $('fence').checked = p.fence !== false; $('s').value = p.s * 100; $('sOut').textContent = Math.round(p.s * 100) + ' %'; $('r').value = p.r; $('rOut').textContent = p.r + '°';
  }
  for (const [id, k] of [['pw', 'W'], ['ph', 'H']]) $(id).onchange = e => { const v = num(e.target.value); if (!(v >= 5 && v <= 120)) { e.target.value = C.place[k]; toast('Bitte 5 bis 120 Meter.'); return; } mark(); C.place[k] = v; const p = C.place; for (const q of ['A', 'B']) p[q] = [Math.min(p[q][0], p.W), Math.min(p[q][1], p.H)]; if (Math.hypot(p.A[0] - p.B[0], p.A[1] - p.B[1]) < 3) { p.A = [0, 0]; p.B = [Math.min(p.W, 20), 0]; } e.target.blur(); save(); drawField(); };
  for (const id of ['s', 'r']) { const i = $(id); i.onpointerdown = mark; i.onkeydown = e => { if (/Arrow/.test(e.key) && !e.repeat) mark(); }; i.oninput = () => { C.place[id] = id === 's' ? i.value / 100 : +i.value; drawField(); }; i.onchange = save; }
  $('fence').onchange = e => { mark(); C.place.fence = e.target.checked; save(); drawField(); };
  $('reset').onclick = () => { mark(); Object.assign(C.place, { s: 1, dx: 0, dy: 0, r: 0 }); save(); drawField(); };
  $('fit').onclick = () => {
    if (!C.obs.length) return; mark(); const p = C.place; let b = null;      // größte Dehnung bis 130 %, bei der alle Hunde noch Platz zum Landen haben
    for (let s = 130; s >= 50 && !b; s--) { p.s = s / 100; p.dx = p.dy = 0; const q = bounds(onField(), p.fence === false ? 0 : s > 100 ? 3 : 2); if (q[2] - q[0] <= p.W && q[3] - q[1] <= p.H) b = q; }
    if (!b) b = bounds(onField()); p.dx = p.W / 2 - (b[0] + b[2]) / 2; p.dy = p.H / 2 - (b[1] + b[3]) / 2; save(); drawField();
    if (p.s < .95) toast(`Der Platz ist kleiner als der Plan. Die Abstände sind auf ${Math.round(p.s * 100)} % verkürzt, prüfe, ob das für deinen Hund noch passt.`);
  };
  { const s = $('fieldSvg'); let a = null;
    s.onpointerdown = e => { s.setPointerCapture(e.pointerId); const p = at(s, e), P = C.place; mark(); a = e.target._k ? { k: e.target._k } : { d: [P.dx - p[0], P.dy - p[1]] }; };
    s.onpointermove = e => { if (!a) return; const p = at(s, e), P = C.place, r = v => Math.round(v * 2) / 2; a.m = 1; if (a.k) P[a.k] = [Math.min(P.W, Math.max(0, r(p[0]))), Math.min(P.H, Math.max(0, r(P.H - p[1])))]; else { P.dx = Math.round((p[0] + a.d[0]) * 10) / 10; P.dy = Math.round((p[1] + a.d[1]) * 10) / 10; } drawField(); };
    s.onpointerup = s.onpointercancel = () => { if (!a) return; if (!a.m) { undo.pop(); $('undo').hidden = !undo.length; } a = null; const { A, B } = C.place; if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 5) toast('A und B sollten mindestens 5 m auseinanderliegen, sonst wird AR ungenau.'); save(); };
  }

  /* ---------- Start ---------- */
  $('empty').onclick = () => create({ w: 40, h: 20 });
  $('test').onclick = () => { create({ w: 20, h: 42, name: 'Genauigkeitstest', obs: [10, 20, 30, 40].map((d, i) => ({ type: 'huerde', nums: [i + 1], x: 10, y: 42 - d, rot: -Math.PI / 2 })) }); go('field'); toast('Vier Hürden, 10, 20, 30 und 40 m von der Linie A–B entfernt. Starte AR und miss nach, wo sie wirklich stehen.'); };
  $('arStart').onclick = async () => {
    const { A, B } = C.place; if (!C.obs.length) { toast('Der Plan enthält noch keine Geräte.'); return; }
    if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 2) { toast('A und B liegen zu nah beieinander. Verschiebe sie unter „Platz“.'); return; }
    $('arStart').disabled = true; try { await AR.start({ items: placed(), A, B }); } catch (e) { console.error(e); document.body.classList.remove('ar'); $('arUi').hidden = true; toast(e.message || 'AR konnte nicht starten.'); } $('arStart').disabled = false;
  };
  window.App = { toast, state: () => C, placed };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  go('start');
})();
