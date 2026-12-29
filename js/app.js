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
  const busy = async f => { $('busyText').textContent = 'Plan wird gelesen …'; $('busy').hidden = false; await new Promise(r => setTimeout(r, 60)); try { return await f(); } finally { $('busy').hidden = true; } };
  const at = (svg, e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };

  /* ---------- Speichern ---------- */
  const KEY = 'parcours-v1';
  // Sportart: gilt für neue Pläne und die Liste auf der Startseite; jeder Plan merkt sich seine eigene
  let sport = localStorage.getItem('parcours-sport') === 'rally' ? 'rally' : 'agility';
  // Klassen gibt es in der App nicht, es zählt nur, was im Plan steht. Gemerkt wird das Regelwerk: V = VDH, F = FCI (gleiche Nummern, andere Schilder)
  let klasse = localStorage.getItem('parcours-klasse') === 'F' ? 'F' : 'V';
  const HINT = { agility: $('upHint').textContent, rally: 'Am besten das PDF, sonst Bild, Screenshot oder Foto. Schilder, Hürden, Pylonen, Näpfe, Start und Ziel werden gelesen. Wichtig ist, dass die Tabelle unter dem Feld mit drauf ist. Dein Plan bleibt auf diesem Gerät.' };
  const pick = s => {
    sport = s; localStorage.setItem('parcours-sport', s); for (const b of $('sports').children) b.setAttribute('aria-pressed', b.dataset.s === s);
    $('orig').hidden = s !== 'rally'; $('test').hidden = s === 'rally'; $('upHint').textContent = HINT[s]; list();
  };
  const rally = () => C && C.sport === 'rally';
  $('sports').onclick = e => { if (e.target.dataset.s) pick(e.target.dataset.s); };
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  function save() {
    if (!C) return; const l = all().filter(c => c.id !== C.id); l.unshift(C);
    try { localStorage.setItem(KEY, JSON.stringify(l)); }
    catch { try { localStorage.setItem(KEY, JSON.stringify([C, ...l.slice(1).map(c => ({ ...c, img: null }))])); toast('Der Speicher ist voll. Bei älteren Plänen wurde das Hintergrundbild entfernt, die Geräte bleiben.'); } catch { toast('Der Plan konnte nicht gespeichert werden.'); } }
  }
  const mark = () => { undo.push(JSON.stringify({ obs: C.obs, place: C.place })); if (undo.length > 40) undo.shift(); $('undo').hidden = false; };
  $('undo').onclick = () => { const u = undo.pop(); if (u) Object.assign(C, JSON.parse(u)); sel = -1; $('undo').hidden = !undo.length; save(); render(); };

  function list() {
    const l = all().filter(c => (c.sport || 'agility') === sport); $('saved').hidden = !l.length;
    $('list').replaceChildren(...l.map(c => { const li = document.createElement('li'); let sure = false; const d = btn('Löschen', () => { if (!sure) { sure = true; d.textContent = 'Wirklich?'; return; } localStorage.setItem(KEY, JSON.stringify(all().filter(x => x.id !== c.id))); list(); }, 'del'); li.append(btn(c.name, () => open(c)), d); return li; }));
  }
  function open(c) {
    C = c; undo = []; sel = -1; vb = null; $('undo').hidden = true; $('title').value = c.name;
    // Früher gespeicherte Pläne: 302 mit Zusatz a bis e ist die alte Nummer für 214. Als 302 stellte die App dort zwei Hürden auf, die es nicht gibt
    const old = c.obs.filter(o => o.code === '3-302' && o.add); for (const o of old) { o.code = '2-214'; delete o.bare; }
    go('plan'); if (old.length) { save(); toast(`Plan korrigiert: Station ${old.map(o => o.nums.join('/')).join(', ')} ist jetzt Schild 214, denn 302 ist dort eine alte Nummer. Die zwei Hürden daneben sind weg.`); }
  }
  function create(o) {
    const w = o.w, h = o.h;
    open({ sport, ...(o.ways && o.ways.length && { ways: o.ways }), ...(sport === 'rally' && { klasse: o.klasse || klasse }), id: Date.now().toString(36), name: o.name || 'Neuer Plan', w, h, img: o.img || null, obs: o.obs || [], place: { W: w, H: h, s: 1, dx: 0, dy: 0, r: 0, ...o.place } }); save();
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
    if (view === '3d') end3d = AR.preview(freshCanvas(), placed().concat(lines()), C.place.W, C.place.H);
    if (view === 'ar') { AR.warm(); $('wegeL').hidden = !(C.ways && C.ways.length); $('wege').checked = !!arset().wege; apple(); }
  }
  // Apple-AR: Ecke und Höhe werden vorher eingestellt und für den nächsten Plan gemerkt.
  // Die Datei muss fertig sein, bevor getippt wird, sonst öffnet das iPhone sie nicht.
  const ARSET = 'parcours-ar'; let ready = null, turn = 0;
  const arset = () => { let g = {}; try { g = JSON.parse(localStorage.getItem(ARSET)) || {}; } catch { } return { ecke: 'vl', quer: false, h: 0, gross: false, ...g }; };
  function setAr(p) { const a = { ...arset(), ...p }; try { localStorage.setItem(ARSET, JSON.stringify(a)); } catch { } apple(); }
  async function apple() {
    const on = Usdz.can(); $('apple').hidden = !on; $('own').classList.toggle('second', on); $('own').open = !on; if (!on) return;
    const a = arset(), { W, H } = C.place;
    drawEck(a);
    $('hOut').textContent = a.h ? `${Math.abs(a.h)} cm ${a.h > 0 ? 'höher' : 'tiefer'}` : 'am Boden'; $('gross').checked = a.gross;
    const b = $('appleStart'), my = ++turn; ready = null; b.disabled = true; b.textContent = 'Wird vorbereitet …'; if (!C.obs.length) { b.textContent = 'Der Plan ist noch leer'; return; }
    try { await new Promise(r => setTimeout(r, 250)); if (my !== turn) return; const u = await Usdz.make({ items: inAr(), W, H, ecke: a.ecke, quer: a.quer, hoch: a.h / 100 }); if (my !== turn) return; ready = u; b.disabled = false; b.textContent = 'In AR ansehen'; }
    catch (e) { console.error(e); if (my === turn) { b.textContent = 'Geht gerade nicht'; $('own').open = true; } }
  }
  // Bild zum Antippen: Parcours von oben, in jeder Ecke ein Männchen, der Rand mit dem Zaun ist rot
  function drawEck(a) {
    const { W, H } = C.place, B = 345, k = Math.min((B - 104) / W, 250 / H), w = W * k, h = H * k, x0 = (B - w) / 2, y0 = 34, x1 = x0 + w, y1 = y0 + h, s = $('eck'); s.setAttribute('viewBox', `0 0 ${B} ${h + 72}`);
    const red = '#e4002b', word = (t, y) => Object.assign(el('text', { x: B / 2, y, 'font-size': 15, 'text-anchor': 'middle', fill: '#a3b1c2' }), { textContent: t });
    const items = el('g', { transform: `translate(${x0} ${y0}) scale(${k})`, 'pointer-events': 'none' }); for (const o of onField()) items.append(symbol(o, false, Math.max(.8, 5.2 / k)));
    const tap = (label, on, go, ...kids) => { const g = el('g', { role: 'button', tabindex: 0, 'aria-label': label, 'aria-pressed': on }, ...kids); g.onclick = go; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; return g; };
    // Ein Rand gehört zu zwei Ecken. Liegt die gewählte nicht daran, springt das Männchen an die nächste.
    const edges = [['v', 'vorderer Rand', x0, y1, x1, y1], ['h', 'hinterer Rand', x0, y0, x1, y0], ['l', 'linker Rand', x0, y0, x0, y1], ['r', 'rechter Rand', x1, y0, x1, y1]].map(([e, n, ax, ay, bx, by]) => {
      const quer = e === 'v' || e === 'h', on = a.quer === quer && a.ecke.includes(e), d = `M${ax} ${ay}L${bx} ${by}`, L = Math.hypot(bx - ax, by - ay), m = Math.max(2, Math.round(L / 16)); let posts = ''; for (let i = 0; i <= m; i++) { const px = ax + (bx - ax) * i / m, py = ay + (by - ay) * i / m; posts += quer ? `M${px} ${py - 5}v10` : `M${px - 5} ${py}h10`; }
      return tap('Zaun: ' + n, on, () => setAr({ quer, ecke: quer ? e + a.ecke[1] : a.ecke[0] + e }), el('path', { d, stroke: '#000', 'stroke-opacity': 0, 'stroke-width': 40, 'pointer-events': 'stroke' }), el('path', { class: 'f', d: on ? d + posts : d, stroke: on ? red : '#38d6ff', 'stroke-width': on ? 4 : 2, fill: 'none' }));
    });
    const men = [['vl', 'vorne links', x0 - 24, y1], ['vr', 'vorne rechts', x1 + 24, y1], ['hl', 'hinten links', x0 - 24, y0], ['hr', 'hinten rechts', x1 + 24, y0]].map(([e, n, x, y]) => {
      const on = a.ecke === e; return tap('Ich stehe ' + n, on, () => setAr({ ecke: e }), el('circle', { cx: x, cy: y, r: 27, fill: '#000', 'fill-opacity': 0 }), el('g', { transform: `translate(${x} ${y}) scale(${on ? 1.25 : 1})` }, el('path', { class: 'f', d: 'M0 -20a6 6 0 1 1 0 12a6 6 0 1 1 0 -12ZM-6 -6h12a4 4 0 0 1 4 4v9a2 2 0 0 1 -4 0v-7h-1v18a2.3 2.3 0 0 1 -4.6 0v-9h-.8v9a2.3 2.3 0 0 1 -4.6 0v-18h-1v7a2 2 0 0 1 -4 0v-9a4 4 0 0 1 4 -4Z', fill: on ? red : '#6b7d92' })));
    });
    s.replaceChildren(el('rect', { x: x0, y: y0, width: w, height: h, fill: '#eef3f9' }), items, word('hinten', y0 - 14), word('vorne', y1 + 26), ...edges, ...men);
  }
  $('hoch').onclick = e => { const d = e.target.dataset.h; if (d) setAr({ h: +d ? Math.max(-150, Math.min(150, arset().h + +d)) : 0 }); };
  $('gross').onchange = e => setAr({ gross: e.target.checked });
  $('wege').onchange = e => setAr({ wege: e.target.checked });
  $('appleStart').onclick = () => { if (ready) Usdz.open(ready, arset().gross); };
  const freshCanvas = () => { const o = $('c3d'), n = o.cloneNode(); o.replaceWith(n); return n; };

  /* ---------- Datei laden ---------- */
  $('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); });
  async function reader() {
    if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf/pdf.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF-Leser nicht geladen')); document.head.append(s); });
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf/pdf.worker.min.js'; return pdfjsLib;
  }
  // Originalschilder: PDF wählen, Bilder auf dem Gerät ausschneiden und dort speichern
  function origState() {
    const v = Rally.count('vdh'), f = Rally.count('fci'); $('origDel').hidden = !(v + f);
    $('origText').textContent = v + f ? 'Originalschilder geladen: ' + [v && `VDH ${v}`, f && `FCI ${f}`].filter(Boolean).join(', ') + '. Sie liegen nur auf diesem Gerät.' : 'Du willst die echten Schilder sehen? Wähle das PDF mit dem VDH-Regelwerk ab 2027 oder den FCI-Schildern. Die Bilder bleiben auf diesem Gerät.';
  }
  $('origFile').onchange = async e => {
    const f = e.target.files[0], b = $('busy').firstElementChild, t = b.textContent; e.target.value = ''; if (!f) return;
    try { const r = await busy(async () => Rally.load(await f.arrayBuffer(), await reader(), (i, n) => { b.textContent = `Schilder werden gelesen, Seite ${i} von ${n}`; })); toast(r.vdh || r.fci ? `Geladen: ${[r.vdh && r.vdh + ' VDH-Schilder', r.fci && r.fci + ' FCI-Schilder'].filter(Boolean).join(' und ')}.` : 'In diesem PDF habe ich keine Schilder gefunden. Nimm das ganze VDH-Regelwerk ab 2027 oder das FCI-Dokument mit den Schildern.'); }
    catch (err) { console.error(err); toast('Die Schilder konnten nicht geladen oder gespeichert werden.'); } b.textContent = t; origState();
  };
  $('origDel').onclick = async () => { await Rally.forget().catch(() => {}); origState(); };
  Rally.restore().catch(() => {}).then(() => { origState(); if (view === 'plan') drawPlan(); });
  async function load(f) {
    try {
      await busy(async () => {
        const cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }), extra = {};
        if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
          await reader();
          const p = await (await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise).getPage(1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: (sport === 'rally' ? 2600 : 1800) / Math.max(v0.width, v0.height) });
          cv.width = v.width; cv.height = v.height; await p.render({ canvasContext: x, viewport: v }).promise;
          if (sport === 'rally') { extra.text = await RallyRead.words(p, v.scale); extra.pics = await RallyRead.pics(p, v.scale); }
        } else {
          const im = new Image(), u = URL.createObjectURL(f); im.src = u; await im.decode(); URL.revokeObjectURL(u);
          const big = Math.max(im.naturalWidth, im.naturalHeight), k = sport === 'rally' ? Math.min(2.5, 2600 / big) : Math.min(1, 2200 / big); extra.k = k; cv.width = im.naturalWidth * k; cv.height = im.naturalHeight * k; x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
        }
        src = { pdf: !!(extra.text && extra.text.length), data: x.getImageData(0, 0, cv.width, cv.height), url: cv.toDataURL('image/jpeg', .85), k: extra.k || 1, name: f.name.replace(/\.[^.]+$/, '') };
        if (sport === 'rally') {
          await RallyRead.ready();
          // erst wie einen sauberen Ausdruck lesen, sonst wie ein abfotografiertes Blatt: glattziehen, Schatten raus, Tabelle zuerst
          const bad = r => r.obs.filter(o => o.check).length + r.miss.length, num = r => r ? r.obs.filter(o => o.nums.length).length : 0; let r = RallyRead.run(src.data, extra), p = null; const fine = r && r.obs.length && bad(r) < r.obs.length * .4;
          if (!fine && !(extra.text && extra.text.length)) { p = await fromPhoto(); if (p && num(p) > 4 && num(p) - bad(p) * .5 > (r ? num(r) - bad(r) * .5 : 0)) { signs(p); return; } }
          if (fine) { const f = r.f; quad = [[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1]]; $('fw').value = f.w; $('fh').value = f.h; $('frameGo').textContent = 'Schilder erkennen'; signs(r); return; }
          // Schilder nicht lesbar, aber das Feld ist gefunden: der Plan liegt gerade und maßstäblich als Vorlage da
          if (p) { signs(p); return; }
        }                       // Kein Rahmen: der Bildinhalt gilt als Feld in üblicher Größe. Von Hand zieht man die Ecken nur auf Wunsch
        const w = cv.width, h = cv.height, q = Detect.findFrame(src.data), box = q ? null : Detect.contentBox(src.data), s = q ? Detect.guessSize(src.data, q, glyph) : box;
        quad = q || (box && box.q) || [[w * .05, h * .08], [w * .95, h * .08], [w * .95, h * .92], [w * .05, h * .92]];
        $('frameGo').textContent = sport === 'rally' ? 'Schilder erkennen' : 'Geräte erkennen'; $('fw').value = s ? s.w : ''; $('fh').value = s ? s.h : '';
        if (sport === 'rally') { const long = Math.max(...quad.map(p => p[0])) - Math.min(...quad.map(p => p[0])) >= Math.max(...quad.map(p => p[1])) - Math.min(...quad.map(p => p[1])); $('fw').value = long ? 30 : 20; $('fh').value = long ? 20 : 30; recognize(+$('fw').value, +$('fh').value, `Kein Feldrand auf dem Bild gefunden, ich nehme ${long ? '30 × 20' : '20 × 30'} m an.`); return; }
        if (!s) { $('fw').value = 40; $('fh').value = 20; recognize(40, 20, 'Kein Feldrand gefunden, ich nehme 40 × 20 m an, Sicherheitsabstand inklusive.'); return; }
        recognize(s.w, s.h, q ? s.est && `Keine Meterzahlen gelesen, ich nehme ${s.w} × ${s.h} m an.` : `Kein Feldrand gefunden, ich nehme ${s.w} × ${s.h} m an, Sicherheitsabstand inklusive.`);
      });
    } catch (err) { console.error(err); toast('Diese Datei konnte nicht gelesen werden. Versuche ein Bild (JPG, PNG) oder ein PDF.'); }
  }

  function glyph(n, S, z) {     // Zahl als kleines Graubild, Vergleichsmuster für die Erkennung
    const g = document.createElement('canvas'), B = S * 4; g.width = g.height = B; const k = g.getContext('2d', { willReadFrequently: true });
    k.fillStyle = '#000'; k.fillRect(0, 0, B, B); k.fillStyle = '#fff'; k.font = `${12.2 * z * 4}px Arial,Helvetica,sans-serif`; k.textAlign = 'center'; k.fillText(n, S * 2, S * 2 + 4.4 * z * 4);
    const a = k.getImageData(0, 0, B, B).data, o = []; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v += a[((y * 4 + j) * B + x * 4 + i) * 4]; o.push(v); } return o;
  }
  const fotoLeser = () => window.RallyFoto ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/rallyfoto.js'; s.onload = ok; s.onerror = no; document.head.append(s); });      // wird erst geladen, wenn der normale Weg nicht reicht
  async function fromPhoto(q, size) {        // abfotografierter Rally-Plan
    $('busyText').textContent = 'Foto wird gelesen, das kann bis zu einer Minute dauern …'; await new Promise(r => setTimeout(r, 60));
    try { await fotoLeser(); await RallyFoto.ready(); const z = RallyFoto.photo(src.data, q, size); if (!z) return null; if (!q) { quad = z.q; $('fw').value = z.f.w; $('fh').value = z.f.h; $('frameGo').textContent = 'Schilder erkennen'; } 
      // Flach und sauber (Scan, Bildschirmfoto): wie einen Ausdruck lesen. Zerknittert oder schattig: wie ein Foto. Der bessere Durchgang zählt
      const px = z.q ? Math.hypot(z.q[1][0] - z.q[0][0], z.q[1][1] - z.q[0][1]) / z.f.w / src.k : 99, vote = !z.world && Object.values(z.t).some(a => a.text), rows = Object.values(z.t).some(a => a.rows), go = photo => RallyFoto.run(z.im, { f: z.f, table: { ...z.t }, world: z.world, photo, ...(!photo && vote && { soft: 1 }) }), val = r => r ? r.obs.filter(o => o.nums.length).length - r.obs.filter(o => o.check).length * .5 - r.miss.length * .5 : -1; let r = vote ? null : go(!rows); if (vote) { r = RallyFoto.unite([go(true), go(false)], px > 30); } else if (Object.keys(z.t).length > 4 && val(r) < Object.keys(z.t).length * .6) { const s = go(rows); if (val(s) > val(r)) r = s; } if (r && px < (r.obs.length ? 25 : 40)) r.tiny = Math.round(px * z.f.w / 10) * 10; return r; } catch (e) { console.error(e); return null; }
  }
  function signs(r, note) {        // gelesener Rally-Plan
    const cv = document.createElement('canvas'); cv.width = r.F.width; cv.height = r.F.height; cv.getContext('2d').putImageData(new ImageData(r.F.data, cv.width, cv.height), 0, 0);
    create({ w: r.f.w, h: r.f.h, img: cv.toDataURL('image/jpeg', .72), obs: r.obs, ways: r.ways, name: src.name, ...(r.obs.length && { klasse: r.klasse === 'F' ? 'F' : 'V' }) }); src.id = C.id; render();
    const n = r.obs.filter(o => o.nums.length).length, c = r.obs.filter(o => o.check).length, m = r.miss, lack = ['start', 'ziel'].filter(k => !r.obs.some(o => o.code === k || o.code === k + 'r')).map(k => k === 'start' ? 'Start' : 'Ziel');
    const num2 = (k, a, b) => { const z = r.obs.filter(o => o.type === k).length; return z ? [`${z} ${z > 1 ? b : a}`] : []; }, gear = [...num2('sprung', 'Hürde', 'Hürden'), ...num2('pylone', 'Pylone', 'Pylonen'), ...num2('kegel', 'große Pylone', 'große Pylonen'), ...num2('schale', 'Napf', 'Näpfe'), ...num2('linie', 'Bodenlinie', 'Bodenlinien'), ...num2('kreis', 'Kreis', 'Kreise')].join(', ');
    toast((note ? note + ' ' : '') + (n ? `${n} Schilder erkannt${r.klasse === 'F' ? ' (FCI)' : ''}, Feld ${de(r.f.w)} × ${de(r.f.h)} m.` + ((r.hard || r.good < .6) && r.klasse !== 'F' && src.pdf ? ' Achtung: Die Schildnummern sind in diesem Plan schwer zu lesen, vergleiche bitte jede Station mit deinem Plan.' : '') + (gear ? ` Dazu ${gear}.` : '') + (r.obs.some(o => o.code === 'startr') ? ' Start rechts geführt (R).' : '') + (c ? ` ${c} ${c > 1 ? "Schilder" : "Schild"} bitte prüfen (gelb).` : '') + (r.tiny ? ` Achtung, das Foto ist sehr klein: Das Feld ist nur etwa ${r.tiny} Bildpunkte breit. Viele Schilder können an der falschen Stelle stehen. Nimm wenn möglich das PDF oder das Originalfoto, beim Verschicken werden Fotos oft verkleinert.` : r.small ? ' Das Bild ist klein oder unscharf. Mit dem PDF oder dem Bild in voller Größe wird es genauer.' : '') + (r.guess ? ' Die Blickrichtung ist bei diesem Plan geschätzt, bitte prüfen.' : '') + (r.old ? ` Der Plan nutzt alte Schildnummern: ${r.old.map(([n, a, b]) => `Station ${n} ist jetzt ${b} statt ${a}`).join(', ')}.` : '') + (m.length || lack.length ? ` Bitte ergänzen: ${[...lack, ...m.map(k => 'Station ' + k)].join(', ')}.` : ' Wirf trotzdem einen Blick darauf.') + (r.need && r.need.length ? ` Im Plan nicht gefunden: ${r.need.map(([n, g]) => `${g} für Station ${n}`).join(', ')}.` : '') : `${note ? '' : `Das Feld habe ich gefunden (${de(r.f.w)} × ${de(r.f.h)} m), aber k`}${note ? 'K' : ''}eine Schilder gelesen. ${r.tiny ? `Das Foto ist zu klein: Das Feld ist darauf nur etwa ${r.tiny} Bildpunkte breit. Nimm wenn möglich das PDF oder das Originalfoto, beim Verschicken werden Fotos oft verkleinert. ` : ''}Ist die Tabelle mit Station und Schildnummer ganz auf dem Bild und scharf? Sonst liegt der Plan als Vorlage da und du setzt die Schilder selbst.`));
  }
  function recognize(w, h, note) {
    if (sport === 'rally') { const q = RallyRead.straighten(src.data, quad, w, h); signs(RallyRead.run(q.im, { f: q.f }), note); return; }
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
    const poly = el('polygon', { points: quad.join(' '), fill: '#0077ff1c', stroke: '#0077ff', 'stroke-width': w / 260 });
    s.replaceChildren(el('image', { href: src.url, width: w, height: h }), poly, ...quad.map((q, i) => { const c = el('circle', { cx: q[0], cy: q[1], r, fill: '#0077ff44', stroke: '#0077ff', 'stroke-width': w / 260 }); c.onpointerdown = e => { s.setPointerCapture(e.pointerId); s.onpointermove = m => { const p = at(s, m); quad[i] = [Math.min(w, Math.max(0, p[0])), Math.min(h, Math.max(0, p[1]))]; c.setAttribute('cx', quad[i][0]); c.setAttribute('cy', quad[i][1]); poly.setAttribute('points', quad.join(' ')); }; s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; }; }; return c; }));
  }
  $('frameGo').onclick = async () => {
    if (!$('fw').value && !$('fh').value) {
      const s = await busy(async () => Detect.guessSize(src.data, quad, glyph)).catch(() => null);
      if (s) { $('fw').value = s.w; $('fh').value = s.h; toast(`Vermutlich ${de(s.w)} × ${de(s.h)} m. Wenn das stimmt, tippe noch einmal auf „${$('frameGo').textContent}“.`); } else toast('Gib Breite und Tiefe des Feldes in Metern ein.');
      return;
    }
    const w = num($('fw').value), h = num($('fh').value); if (!(w >= 5 && w <= 100 && h >= 5 && h <= 100)) { toast('Gib Breite und Tiefe des Feldes in Metern ein.'); return; }
    try { await busy(async () => {
        if (sport === 'rally' && !src.pdf) { const p = await fromPhoto(quad, [w, h]); if (p && p.obs.filter(o => o.nums.length).length > 4) { signs(p); return; } } recognize(w, h); }); } catch (e) { console.error(e); toast('Das hat nicht geklappt. Prüfe die vier Ecken.'); }
  };

  /* ---------- Gerätesymbole ---------- */
  function symbol(o, on, k = 1, lim = 1e3) {   // k: Vergrößerung der Schrift, lim: rechter Rand für das Schild
    if (TYPES[o.type].rally) return sign(o, on, k, lim);
    const { L, W } = Models.size(o), col = on ? '#e0106a' : o.check ? '#a86400' : '#0068d6', g = el('g', { transform: `translate(${o.x} ${o.y}) rotate(${o.rot / deg})` });
    const st = { fill: 'none', stroke: col, 'stroke-width': .16, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }; let s0 = [-L / 2, 0];
    if (o.type === 'tunnel') { const l = Models.line(o); s0 = l[0]; g.append(el('polyline', { points: l.join(' '), ...st, 'stroke-width': .7, 'stroke-opacity': .45, 'stroke-linecap': 'butt' }), el('polyline', { points: l.join(' '), ...st })); }
    else { g.append(el('rect', { x: -L / 2, y: -W / 2, width: L, height: W, ...st, fill: col, 'fill-opacity': .25 })); if (o.type === 'slalom') for (let i = 0; i < 12; i++) g.append(el('circle', { cx: -3.3 + i * .6, cy: 0, r: .13, fill: col })); }
    g.append(el('path', { d: `M${s0[0] - 1.1} ${s0[1]}h.6m-.25-.25l.3.25-.3.25`, ...st, 'stroke-width': .12 }));
    g.append(el('rect', { x: -L / 2 - .7, y: -W / 2 - .7, width: L + 1.4, height: W + 1.4, fill: 'transparent' }));
    const c = Math.cos(o.rot), s = Math.sin(o.rot), rows = []; for (let i = 0; i < o.nums.length; i += 2) rows.push(o.nums.slice(i, i + 2).join('/'));    // höchstens zwei Nummern je Zeile
    const tw = (.95 + Math.max(0, Math.max(0, ...rows.map(r => r.length)) - 2) * .32) * k, th = (.3 + rows.length * 1.1) * k + .3 * k * (rows.length < 2), u = s0[0] - .75 * k - Math.abs(c) * tw - Math.abs(s) * th / 2, tx = Math.min(lim + 1 - tw, Math.max(tw - 1, o.x + u * c - s0[1] * s)), ty = o.y + u * s + s0[1] * c;
    const G = el('g', {}, g); if (rows.length) G.append(el('rect', { x: tx - tw, y: ty - th / 2, width: 2 * tw, height: th, rx: .85 * k, fill: col }), ...rows.map((t, i) => Object.assign(el('text', { x: tx, y: ty + (.42 + (i - (rows.length - 1) / 2) * 1.1) * k, 'font-size': 1.15 * k, 'text-anchor': 'middle', fill: '#fff' }), { textContent: t })));
    return G;
  }

  // Rally: Schild als Balken quer zur Laufrichtung, dazu seine Geräte in echter Größe
  function sign(o, on, k, lim) {
    const col = on ? '#e0106a' : o.check ? '#a86400' : '#0068d6', g = el('g', { transform: `translate(${o.x} ${o.y}) rotate(${o.rot / deg})` }), G = el('g', {}, g);
    const put = (t, x, y) => { if (TYPES[t].flat) g.append(t === 'kreis' ? el('circle', { r: 1, fill: 'none', stroke: on ? col : '#e4002b', 'stroke-width': .1 }) : el('path', { d: `M${-o.len / 2 || -.7} 0H${o.len / 2 || .7}`, stroke: on ? col : '#e4002b', 'stroke-width': .12, 'stroke-linecap': 'round' })); else if (t === 'sprung') g.append(el('path', { d: `M${x} ${y - .6}V${y + .6}M${x - .3} ${y - .6}h.6M${x - .3} ${y + .6}h.6`, fill: 'none', stroke: col, 'stroke-width': .13, 'stroke-linecap': 'round' })); else g.append(el('circle', { cx: x, cy: y, r: t === 'kegel' ? .28 : .2, fill: t === 'schale' ? '#ffc928' : '#f0501a', stroke: col, 'stroke-width': .06 })); };
    if (o.type !== 'schild') { put(o.type, 0, 0); if (o.auto) return G; g.append(o.type === 'linie' ? el('rect', { x: -(o.len || 1.4) / 2, y: -.5, width: o.len || 1.4, height: 1, fill: 'transparent' }) : el('circle', { r: 1, fill: 'transparent' })); return G; }
    for (const [t, x, y] of Rally.kit(o)) put(t, x, y);
    g.append(el('rect', { x: -.16, y: -.5, width: .32, height: 1, rx: .08, fill: col }), el('path', { d: 'M-1.3 0h.75m-.28-.28l.32.28-.32.28', fill: 'none', stroke: col, 'stroke-width': .13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), el('circle', { r: 1.1, fill: 'transparent' }));
    const s = Rally.get(o), N = o.nums.map(String), c = Math.cos(o.rot), q = Math.sin(o.rot), text = s.short, z = s.set && o.add ? 'Z' + o.add : '', f = 1.15 * k, A = N.map(n => Math.max(1.3, .4 + n.length * .62) * k), gap = .14 * k, a = A.reduce((m, v) => m + v, 0) + gap * Math.max(0, N.length - 1), b = (.5 + text.length * .58) * k, e = z ? 1.75 * k : 0, w = a + b + e, h = 1.45 * k, y = o.y + c * (.75 + h / 2) + Math.abs(q) * .1, x = Math.min(lim + 1 - w / 2, Math.max(w / 2 - 1, o.x - q * (.75 + w / 2)));
    G.append(el('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: .3 * k, fill: s.set === 'fci' ? '#12328f' : '#ffc928', stroke: col, 'stroke-width': .1 }));
    // Wird ein Schild zweimal gelaufen, bekommt jede Station ihre eigene Zahl
    N.reduce((u, n, i) => { G.append(el('rect', { x: u, y: y - h / 2, width: A[i], height: h, rx: .3 * k, fill: col }), Object.assign(el('text', { x: u + A[i] / 2, y: y + .41 * k, 'font-size': f, 'text-anchor': 'middle', fill: '#fff' }), { textContent: n })); return u + A[i] + gap; }, x - w / 2);
    G.append(Object.assign(el('text', { x: x - w / 2 + a + b / 2, y: y + .41 * k, 'font-size': f, 'text-anchor': 'middle', fill: s.set === 'fci' ? '#fff' : '#1a1a1a' }), { textContent: text }));
    if (z) G.append(el('rect', { x: x + w / 2 - e, y: y - h / 2, width: e, height: h, rx: .3 * k, fill: '#fff', stroke: col, 'stroke-width': .1 }), Object.assign(el('text', { x: x + w / 2 - e / 2, y: y + .41 * k, 'font-size': f, 'text-anchor': 'middle', fill: '#1a1a1a' }), { textContent: z })); return G;
  }
  // Reihenfolge: Start, Stationen, Ziel. Schilder mit gleicher Nummer bilden eine Station.
  const rank = o => o.type !== 'schild' ? 1e4 : /^start/.test(o.code) ? -1 : o.code === 'ziel' ? 9e3 : (o.zu || o.nums)[0] || 9500;      // zu: Zusatzschild ohne eigene Zahl, steht hinter dieser Station
  const stations = l => l.filter(o => o.type === 'schild' && rank(o) < 9500).sort((a, b) => rank(a) - rank(b));
  // Laufwege des Richters in seinen Farben. Hat der Plan keine, verbindet eine graue Strichellinie die Stationen
  const route = (W, l) => { if (!W || !W.length) return track(l); const g = el('g', { fill: 'none', 'stroke-width': .11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    for (const w of W) { const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], a = Math.atan2(dy, dx); g.append(el('path', { d: `M${w.a.join(' ')}L${w.b.join(' ')}`, stroke: w.c, ...(w.dash && { 'stroke-dasharray': '.3 .28' }) })); for (const t of w.tips) { const x = w.a[0] + dx * t, y = w.a[1] + dy * t, h = d => `${x - .45 * Math.cos(a + d)} ${y - .45 * Math.sin(a + d)}`; g.append(el('path', { d: `M${h(.42)}L${x} ${y}L${h(-.42)}Z`, stroke: 'none', fill: w.c })); } } return g; };
  const track = l => el('polyline', { points: stations(l).map(o => [o.x, o.y]).join(' '), fill: 'none', stroke: '#7f8fa3', 'stroke-width': .09, 'stroke-dasharray': '.45 .35' });
  // Abstände nach PO: 3 m zwischen den Stationen, 5 m vom Sprung bis zum nächsten Schild
  function close(l) {
    const s = stations(l), out = [], team = C.klasse === 'F' ? [] : Rally.groups(C.obs).map(g => g.flatMap(o => o.nums));
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i]; if (rank(a) === rank(b) || team.some(g => g.includes(a.nums[0]) && g.includes(b.nums[0]))) continue; const d = Math.hypot(a.x - b.x, a.y - b.y), nm = o => o.nums.join('/') || Rally.get(o).name; if (d < 2.95) out.push(`${nm(a)} und ${nm(b)} nur ${de(d)} m`);
      else if (Rally.get(a).set === 'vdh') for (const [t, x, y] of Rally.kit(a)) if (t === 'sprung') { const c = Math.cos(a.rot), n = Math.sin(a.rot), e = Math.hypot(a.x + x * c - y * n - b.x, a.y + x * n + y * c - b.y); if (e < 4.95) { out.push(`${nm(b)} nur ${de(e)} m nach dem Sprung (5 m nötig)`); } }
    }
    return out;
  }

  /* ---------- Schild wählen ---------- */
  function choose(done) {
    const L = $('pickList'), Q = $('pickQ'), end = () => { $('pick').hidden = true; L.replaceChildren(); };
    const draw = () => {
      const q = Q.value.trim().toLowerCase(), key = q.replace(/\s/g, ''), num0 = /^\d+$/.test(key) ? +key : null;
      const hit = Rally.signs(C.klasse === 'F').filter(s => !q || (num0 !== null ? s.short.replace(/\D/g, '').startsWith(String(num0)) : s.name.toLowerCase().includes(q) || s.short.toLowerCase().replace(/\s/g, '').startsWith(key)));
      const used = new Set(C.obs.map(o => o.code)); L.replaceChildren(...hit.map(s => { const b = btn('', () => { end(); done({ type: 'schild', code: s.code }); }); b.setAttribute('aria-label', `${s.short} ${s.name}`); b.append(Rally.face({ code: s.code, fci: C.klasse === 'F' }, 300)); if (Rally.count(s.set || 'vdh')) b.append(s.short); if (used.has(s.code)) b.style.opacity = .55; return b; }),
        ...(q ? [] : Object.entries(Rally.NAMES).map(([t, n]) => btn(n, () => { end(); done({ type: t }); }, 'wide')))); if (!L.children.length) L.textContent = `Kein Schild gefunden. Diese Nummer gibt es ${C.klasse === 'F' ? 'bei der FCI' : 'beim VDH'} nicht, umstellen kannst du das im Plan.`; L.scrollTop = 0;
    };
    Q.value = ''; Q.oninput = draw; $('pickX').onclick = end; $('pick').hidden = false; draw();
  }
  // Neues Schild 4 m hinter dem letzten oder mit nötigem Abstand hinter dessen Geräten, sonst in die Bildmitte
  function addSign(s) {
    mark(); const l = stations(C.obs).filter(o => o.code !== 'ziel'), a = C.obs[sel] || l[l.length - 1], real = s.type === 'schild' && Rally.get(s).set, used = Math.max(0, ...C.obs.flatMap(o => o.nums)); let x = vb[0] + vb[2] / 2, y = vb[1] + vb[3] / 2, rot = 0;
    if (!C.obs.length) { x = 2; y = C.h - 3; }
    if (a) { rot = a.rot; const far = Math.max(4, ...(a.type === 'schild' ? Rally.kit(a) : []).map(([t, d]) => d + (t === 'sprung' ? 5 : 3))), u = a.x + Math.cos(rot) * far, v = a.y + Math.sin(rot) * far; if (u > 1 && v > 1 && u < C.w - 1 && v < C.h - 1) { x = u; y = v; } }
    C.obs.push({ ...s, nums: real ? [used + 1] : [], x: Math.min(C.w - 1, Math.max(1, x)), y: Math.min(C.h - 1, Math.max(1, y)), rot, ...(real && Rally.get(s).add && { add: 'a' }) }); sel = C.obs.length - 1; save(); drawPlan();
  }
  function rallyPanel(P, o, edit) {
    const hint = (t, c = 'hint') => { const p = document.createElement('p'); p.className = c; p.textContent = t; return p; };
    if (!o) {
      const st = stations(C.obs).filter(x => Rally.get(x).set), wrong = st.filter(x => (Rally.get(x).set === 'fci') !== (C.klasse === 'F')).map(x => Rally.get(x).short), used = C.obs.flatMap(x => x.nums), max = Math.max(0, ...used), miss = []; for (let i = 1; i <= max; i++) if (!used.includes(i)) miss.push(i);
      const c = document.createElement('select'); c.setAttribute('aria-label', 'Regelwerk'); c.append(...[['V', 'Schilder VDH'], ['F', 'Schilder FCI international']].map(([k, t]) => new Option(t, k, false, k === (C.klasse === 'F' ? 'F' : 'V')))); c.onchange = () => { C.klasse = klasse = c.value; localStorage.setItem('parcours-klasse', klasse); save(); drawPlan(); };
      const plus = st.filter(x => Rally.get(x).add && !x.add).map(x => x.nums.join('/') || Rally.get(x).short);
      const bad = [plus.length && `Zusatzschild fehlt bei Station ${plus.join(', ')}. Tippe das Schild an und wähle es aus.`, miss.length && `Es fehlt: ${miss.join(', ')}.`, wrong.length && `Aus dem anderen Regelwerk: ${wrong.join(', ')}.`, ...close(C.obs).slice(0, 3).map(t => 'Abstand: ' + t + '.')].filter(Boolean);
      P.replaceChildren(row(c), hint(st.length ? `${st.reduce((m, x) => m + Math.max(1, x.nums.length), 0)} Stationen. Feld ${de(C.w)} × ${de(C.h)} m.` : 'Noch keine Schilder. Beginne mit Start.'), ...(bad.length ? [hint(bad.join(' '), 'warn')] : []), ...(src && C.id === src.id ? [btn('Feldgröße stimmt nicht', () => go('frame'))] : []), row(btn('Schild hinzufügen', () => choose(addSign)), btn('Weiter zum Platz', () => go('field'), 'btn'))); return;
    }
    const turn = d => edit(() => { o.rot += d * deg; }), kids = [], S = o.type === 'schild' && Rally.get(o);
    if (S) {
      const n = document.createElement('input'); n.value = o.nums.join(', '); n.inputMode = 'numeric'; n.placeholder = 'Station'; n.setAttribute('aria-label', 'Nummer der Station'); n.onchange = edit(() => { o.nums = (n.value.match(/\d+/g) || []).map(Number); });
      const sw = btn('Anderes Schild', () => choose(s => { mark(); delete o.add; delete o.bare; Object.assign(o, s); if (s.type === 'schild' && Rally.get(s).add) o.add = 'a'; if (s.type !== 'schild') { delete o.code; o.nums = []; } save(); drawPlan(); })); kids.push(row(Rally.face({ ...o, add: undefined }, 300), ...(S.set ? [n] : []), sw));
      if (S.add) { const a = document.createElement('select'); a.setAttribute('aria-label', 'Zusatzschild'); a.append(...(o.add ? [] : [new Option('Zusatzschild wählen …', '', true, true)]), ...Object.entries(Rally.ADD).map(([k, t]) => new Option(`Z${k}: ${t}`, k, false, k === o.add))); a.onchange = edit(() => { o.add = a.value; }); kids.push(row(...(o.add ? [Rally.face({ code: 'Z-' + o.add }, 300)] : []), a)); }
    } else kids.push(hint(TYPES[o.type].name));
    kids.push(row(btn('↺ 15°', turn(-15)), btn('15° ↻', turn(15)), btn('90° ↻', turn(90))));
    if (Rally.kit(o).length) kids.push(row(btn('Hund ' + (o.side === 1 ? 'rechts' : 'links'), edit(() => { o.side = o.side === 1 ? -1 : 1; })), btn('Geräte einzeln verschieben', edit(() => { const c = Math.cos(o.rot), n = Math.sin(o.rot); for (const [t, x, y] of Rally.kit(o)) C.obs.push({ type: t, nums: [], x: o.x + x * c - y * n, y: o.y + x * n + y * c, rot: o.rot }); o.bare = true; }))));
    if (o.type === 'linie') { const L = o.len || 1.4, by = d => edit(() => { o.len = Math.min(15, Math.max(.5, Math.round((L + d) * 10) / 10)); }); kids.push(row(btn('Kürzer', by(-.5)), hint(`${de(L)} m`), btn('Länger', by(.5)))); }
    if (S && Rally.MARKED.includes(o.code)) kids.push(row(btn(o.nomark ? 'Bodenlinien einschalten' : 'Bodenlinien ausschalten', edit(() => { if (o.nomark) delete o.nomark; else o.nomark = true; }))));
    kids.push(row(btn('Löschen', () => { mark(); C.obs.splice(sel, 1); sel = -1; save(); drawPlan(); }, 'del'), btn('Schild hinzufügen', () => choose(addSign)), btn('Fertig', () => { sel = -1; drawPlan(); }, 'btn'))); P.replaceChildren(...kids);
  }

  /* ---------- Plan prüfen ---------- */
  function drawPlan() {
    const s = $('planSvg'), pad = 1.2; vb = vb || [-pad, -pad, C.w + 2 * pad, C.h + 2 * pad]; s.setAttribute('viewBox', vb.join(' '));
    const k = Math.max(.45, Math.min(1, vb[2] / 40)), kids = [el('rect', { width: C.w, height: C.h, fill: '#fff' })];
    if (C.img) kids.push(el('image', { href: C.img, width: C.w, height: C.h, preserveAspectRatio: 'none', opacity: .75 }));
    else for (let i = 0; i <= Math.max(C.w, C.h); i += 5) { if (i <= C.w) kids.push(el('path', { d: `M${i} 0V${C.h}`, stroke: '#d3dbe4', 'stroke-width': .05 })); if (i <= C.h) kids.push(el('path', { d: `M0 ${i}H${C.w}`, stroke: '#d3dbe4', 'stroke-width': .05 })); }
    if (rally()) kids.push(...(C.img && C.ways ? [] : [route(C.ways, C.obs)]), ...Rally.marks(C.obs).map(o => symbol(o, false, k, C.w)));
    const low = C.obs.map((o, i) => [o, i]).sort((a, b) => !TYPES[a[0].type].flat - !TYPES[b[0].type].flat);      // Linien und Kreise zuunterst, damit Geräte antippbar bleiben
    low.forEach(([o, i]) => { const g = symbol(o, i === sel, k, C.w); g.dataset.i = i; kids.push(g); });
    const o = C.obs[sel];
    if (o && o.type === 'tunnel') { const l = Models.line(o), c = Math.cos(o.rot), n = Math.sin(o.rot); [0, 3, 6].forEach(j => kids.push(Object.assign(el('circle', { cx: o.x + l[j][0] * c - l[j][1] * n, cy: o.y + l[j][0] * n + l[j][1] * c, r: .8 * k, fill: '#fff', stroke: '#e0106a', 'stroke-width': .2 }), { _h: j }))); }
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
    if (rally()) { rallyPanel(P, o, edit); return; }
    if (!o) {
      const n = C.obs.filter(x => x.check).length, p = document.createElement('p'), used = C.obs.flatMap(x => x.nums), max = Math.max(0, ...used), miss = []; for (let i = 1; i <= max; i++) if (!used.includes(i)) miss.push(i);
      p.textContent = !C.obs.length ? 'Noch keine Geräte. Füge das erste hinzu.' : `Feld ${de(C.w)} × ${de(C.h)} m, ${C.obs.length} Geräte, Nummern bis ${max}.` + (miss.length ? ` Es fehlt: ${miss.join(', ')}.` : '') + (n ? ` ${n} bitte prüfen (gelb).` : ' Tippe ein Gerät an, um es zu ändern.'); if (miss.length || n) p.className = 'warn';
      P.replaceChildren(p, ...(src && C.id === src.id ? [btn('Feldgröße stimmt nicht', () => go('frame'))] : []), row(btn('Gerät hinzufügen', () => { mark(); const c = [vb[0] + vb[2] / 2, vb[1] + vb[3] / 2]; C.obs.push({ type: 'huerde', nums: [miss[0] || max + 1], x: Math.min(C.w - 1, Math.max(1, c[0])), y: Math.min(C.h - 1, Math.max(1, c[1])), rot: 0 }); sel = C.obs.length - 1; save(); drawPlan(); }), btn('Weiter zum Platz', () => go('field'), 'btn'))); return;
    }
    const t = document.createElement('select'); t.setAttribute('aria-label', 'Gerät'); t.append(...Object.entries(TYPES).filter(([, v]) => !v.rally).map(([k, v]) => new Option(v.name, k, false, k === o.type)));
    t.onchange = edit(() => { o.type = t.value; delete o.line; delete o.unknown; });
    const n = document.createElement('input'); n.value = o.nums.join(', '); n.inputMode = 'text'; n.setAttribute('aria-label', 'Nummern'); n.placeholder = 'Nummer'; n.onchange = edit(() => { o.nums = (n.value.match(/\d+/g) || []).map(Number); });
    const kids = [row(t, n)], turn = d => edit(() => { o.rot += d * deg; });
    kids.push(row(btn('↺ 5°', turn(-5)), btn('5° ↻', turn(5)), btn('Umdrehen', edit(() => { if (o.line) o.line = o.line.slice().reverse().map(p => [-p[0], -p[1]]); o.rot += Math.PI; }))));
    if (o.type === 'tunnel') { const h = document.createElement('p'); h.className = 'hint'; h.textContent = `Länge ${de(len(o))} m. Zieh die drei weißen Punkte, um den Tunnel zu formen.`; kids.push(h); }
    if (o.unknown) { const h = document.createElement('p'); h.className = 'warn'; h.textContent = o.nums.length > 1 ? 'Diese Nummern stehen dicht beieinander und gehören vermutlich zu einer Hürde, die mehrfach gesprungen wird. Zieh sie an ihren Platz und dreh sie passend.' : 'Hier steht eine Nummer, aber das Gerät wurde nicht erkannt. Wähle es aus und zieh es an seinen Platz.'; kids.unshift(h); }
    kids.push(row(btn('Löschen', () => { mark(); C.obs.splice(sel, 1); sel = -1; save(); drawPlan(); }, 'del'), btn(o.check ? 'Stimmt so' : 'Fertig', () => { delete o.check; save(); sel = -1; drawPlan(); }, 'btn')));
    P.replaceChildren(...kids);
  }

  /* ---------- An den Platz anpassen ---------- */
  // Planmeter -> Platzmeter (y noch nach unten). Nur die Abstände wachsen, die Geräte nicht.
  const lanes = () => { const { W, H, s, dx, dy, r } = C.place, c = Math.cos(r * deg), n = Math.sin(r * deg), f = p => { const x = (p[0] - C.w / 2) * s, y = (p[1] - C.h / 2) * s; return [W / 2 + dx + x * c - y * n, H / 2 + dy + x * n + y * c]; }; return (C.ways || []).map(w => ({ ...w, a: f(w.a), b: f(w.b) })); };
  function onField() { const { W, H, s, dx, dy, r } = C.place, c = Math.cos(r * deg), n = Math.sin(r * deg); return C.obs.map(o => { const x = (o.x - C.w / 2) * s, y = (o.y - C.h / 2) * s; return { ...o, check: undefined, x: W / 2 + dx + x * c - y * n, y: H / 2 + dy + x * n + y * c, rot: o.rot + r * deg }; }); }
  // für 3D und AR: y zählt von der vorderen Platzkante weg, Winkel gegen den Uhrzeigersinn
  // Mehrschildübungen rücken in echt zusammen. In der Zeichnung bleiben sie auseinander, sonst wären sie nicht lesbar
  function tight() {
    const l = onField(); if (!rally() || C.klasse === 'F') return l;
    const G = Rally.groups(C.obs), extra = []; for (const o of C.obs) if (o.type === 'schild' && o.add && !G.some(g => g.includes(o))) G.push([o]);
    for (const g of G) {
      const m = g.map(o => l[C.obs.indexOf(o)]), rot = m[0].rot, c = Math.cos(rot), n = Math.sin(rot), x = m.reduce((s, o) => s + o.x, 0) / m.length, y = m.reduce((s, o) => s + o.y, 0) / m.length;
      Rally.slots(g).forEach((p, i, all) => {
        const put = { rot, x: x + p.along * c - p.right * n, y: y + p.along * n + p.right * c, group: { i, n: all.length, along: -p.along, right: -p.right, deep: p.deep } };
        if (p.add) extra.push([m[p.of], { type: 'schild', code: 'Z-' + p.add, nums: [], zu: m[p.of].nums, ...put }]); else { delete m[p.of].add; Object.assign(m[p.of], put); }
      });
    }
    for (const [o, z] of extra) l.splice(l.indexOf(o) + 1, 0, z);      // Zusatzschild direkt nach seinem Hauptschild
    return l;
  }
  // Bodenlinien nach dem Regelwerk für die Schilder auf dem Platz, und zwar dieselben, die auch der Plan zeigt
  const ground = l => { if (!rally()) return []; const has = new Set(Rally.marks(C.obs).map(m => m.key)); return Rally.marks(l).filter(m => has.has(m.key)); };
  const everything = () => { const l = tight(); return l.concat(ground(l)); };
  // Laufwege flach am Boden: in 3D immer, in AR nur auf Wunsch
  const lines = () => lanes().map(w => ({ type: 'weg', nums: [], dash: w.dash, tips: w.tips, c: w.c, len: Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), x: (w.a[0] + w.b[0]) / 2, y: C.place.H - (w.a[1] + w.b[1]) / 2, rot: -Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) }));
  const inAr = () => placed().concat(arset().wege ? lines() : []);
  const placed = () => everything().map(o => ({ ...o, ...(C.klasse === 'F' && { fci: true }), y: C.place.H - o.y, rot: -o.rot })).sort((a, b) => rally() ? rank(a) - rank(b) : (a.nums[0] || 99) - (b.nums[0] || 99));
  function corners(o) { const c = Math.cos(o.rot), n = Math.sin(o.rot), { L, W } = Models.size(o), l = o.type === 'tunnel' ? Models.line(o).flatMap(p => [[p[0], p[1] - .3], [p[0], p[1] + .3]]) : [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]; for (const [t, x, y] of Rally.kit(o)) for (const a of [-1, 1]) for (const b of [-1, 1]) l.push([x + a * TYPES[t].L / 2, y + b * TYPES[t].W / 2]); return l.map(([u, v]) => [o.x + u * c - v * n, o.y + u * n + v * c]); }
  // Platz, den der Hund am Zaun braucht: Sprünge m Meter in Laufrichtung davor und dahinter (seitlich dürfen sie nah stehen),
  // Steg, A-Wand und Wippe rundum 1 m, falls er herunterspringt, Tunnel und Slalom 1 m vor den Öffnungen.
  const JUMPS = ['huerde', 'doppel', 'mauer', 'reifen', 'weit'], HIGH = ['steg', 'wand', 'wippe'];
  function zone(o, m) {
    const c = Math.cos(o.rot), n = Math.sin(o.rot), { L, W } = Models.size(o), put = l => l.map(([u, v]) => [o.x + u * c - v * n, o.y + u * n + v * c]);
    // Rally: 1,2 m Arbeitsbereich vor und neben dem Schild, 2 m Landeplatz am Sprung, 1 m um Pylonen herum
    if (TYPES[o.type].flat) return corners(o);
    if (TYPES[o.type].rally) { const s = o.side === 1 ? 1 : -1, l = o.type === 'schild' ? [[-1.2, 0], [0, s * 1.2]] : []; for (const [t, x, y] of o.type === 'schild' ? Rally.kit(o) : [[o.type, 0, 0]]) { const a = t === 'sprung' ? m : 1, b = t === 'sprung' ? .6 : 1; l.push([x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]); } return corners(o).concat(put(l)); }
    if (o.type === 'tunnel') { const l = Models.line(o), k = l.length - 1, out = (p, q) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / d, p[1] + (p[1] - q[1]) / d]; }; return corners(o).concat(put([out(l[0], l[1]), out(l[k], l[k - 1])])); }
    const a = L / 2 + (JUMPS.includes(o.type) ? m : 1), b = HIGH.includes(o.type) ? W / 2 + 1 : .3; return corners(o).concat(put([[-a, -b], [a, -b], [a, b], [-a, b]]));
  }
  const bounds = (l, m) => { const p = l.flatMap(m ? o => zone(o, m) : corners); return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]; };

  function drawField() {
    const p = C.place, s = $('fieldSvg'), items = onField(); s.setAttribute('viewBox', `-2.5 -1.5 ${p.W + 5} ${p.H + 4.5}`);
    const kids = [el('rect', { width: p.W, height: p.H, fill: '#eef3f9', stroke: '#38d6ff', 'stroke-width': .2 })];
    for (let i = 5; i < Math.max(p.W, p.H); i += 5) { if (i < p.W) kids.push(el('path', { d: `M${i} 0V${p.H}`, stroke: '#c9d4e0', 'stroke-width': .08 })); if (i < p.H) kids.push(el('path', { d: `M0 ${p.H - i}H${p.W}`, stroke: '#c9d4e0', 'stroke-width': .08 })); }
    if (rally()) kids.push(route(lanes(), items), ...ground(items).map(o => symbol(o, false, 1, p.W)));
    const out = [], tight = []; for (const o of items) { if (TYPES[o.type].flat) { kids.push(symbol(o, false, 1, p.W)); continue; } const off = l => l.some(c => c[0] < 0 || c[1] < 0 || c[0] > p.W || c[1] > p.H), bad = off(corners(o)), near = !bad && p.fence !== false && off(zone(o, 2)); if (bad || near) (bad ? out : tight).push(o.nums.join('/') || (o.type === 'schild' ? Rally.get(o).name : TYPES[o.type].name)); kids.push(symbol({ ...o, check: bad || near }, false, Math.max(.6, Math.min(1, p.W / 45)))); }
    kids.push(Object.assign(el('text', { x: p.W / 2, y: p.H + 2.3, 'font-size': 1.3, 'text-anchor': 'middle', fill: '#a3b1c2' }), { textContent: 'vorn, hier stehst du' })); s.replaceChildren(...kids);
    const m = $('fieldMsg'), gap = rally() ? close(items) : []; m.className = out.length || tight.length || gap.length ? 'warn' : ''; m.textContent = out.length || tight.length || gap.length ? [out.length && `Ragt über den Platz hinaus: ${out.join(', ')}`, tight.length && `Zu nah am Zaun: ${tight.join(', ')} ${rally() ? '(am Schild etwa 1,20 m Platz, am Sprung 2 m)' : '(Sprünge brauchen etwa 2 m Landeplatz, Steg, A-Wand und Wippe 1 m)'}`, gap.length && 'Zu dicht: ' + gap.slice(0, 4).join(', ')].filter(Boolean).join('. ') : `Alles passt auf ${de(p.W)} × ${de(p.H)} m.`;
    if (document.activeElement !== $('pw')) $('pw').value = p.W; if (document.activeElement !== $('ph')) $('ph').value = p.H;
    $('fence').checked = p.fence !== false; $('s').value = p.s * 100; $('sOut').textContent = Math.round(p.s * 100) + ' %'; $('r').value = p.r; $('rOut').textContent = p.r + '°';
  }
  for (const [id, k] of [['pw', 'W'], ['ph', 'H']]) $(id).onchange = e => { const v = num(e.target.value); if (!(v >= 5 && v <= 120)) { e.target.value = C.place[k]; toast('Bitte 5 bis 120 Meter.'); return; } mark(); C.place[k] = v; e.target.blur(); save(); drawField(); };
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
    s.onpointerdown = e => { s.setPointerCapture(e.pointerId); const p = at(s, e), P = C.place; mark(); a = { d: [P.dx - p[0], P.dy - p[1]] }; };
    s.onpointermove = e => { if (!a) return; const p = at(s, e), P = C.place; a.m = 1; P.dx = Math.round((p[0] + a.d[0]) * 10) / 10; P.dy = Math.round((p[1] + a.d[1]) * 10) / 10; drawField(); };
    s.onpointerup = s.onpointercancel = () => { if (!a) return; if (!a.m) { undo.pop(); $('undo').hidden = !undo.length; } a = null; save(); };
  }

  /* ---------- Start ---------- */
  $('empty').onclick = () => create(sport === 'rally' ? { w: 30, h: 20 } : { w: 40, h: 20 });
  $('test').onclick = () => { create({ w: 5, h: 42, name: 'Genauigkeitstest', obs: [2, 5, 10, 20, 30, 40].map((d, i) => ({ type: 'huerde', nums: [i + 1], x: 2.5, y: 42 - d, rot: -Math.PI / 2 })) }); go('field'); toast('Sechs Hürden, 2, 5, 10, 20, 30 und 40 m von der Linie A–B entfernt. Starte AR, setze A und B, tippe ohne zu schieben auf „Plan hier festlegen“ und miss nach.'); };
  $('arStart').onclick = async () => {
    if (!C.obs.length) { toast(rally() ? 'Der Plan enthält noch keine Schilder.' : 'Der Plan enthält noch keine Geräte.'); return; }
    $('arStart').disabled = true; try { await AR.start({ items: inAr(), W: C.place.W, H: C.place.H }); } catch (e) { console.error(e); document.body.classList.remove('ar'); $('arUi').hidden = true; toast(e.message || 'AR konnte nicht starten.'); } $('arStart').disabled = false;
  };
  window.App = { toast, state: () => C, placed };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  go('start'); pick(sport);
})();
