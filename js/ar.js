/* AR: Android über WebXR (ARCore), iPhone über die 8th-Wall-Engine.
 * Beide Wege liefern nur: eine Kamera im Raum und den Punkt am Boden unter dem Fadenkreuz.
 * Der Maßstab kommt aus zwei beliebigen Punkten A und B, deren Abstand der Nutzer eingibt. Danach schiebt er den Plan mit den Fingern zurecht. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let S = null;                                            // laufende Sitzung

  // Baut den Parcours. Feldkoordinaten: x nach rechts, y vom Betrachter der Grundlinie weg.
  // Größe der Tafel. Rally-Tafeln sind breiter als hoch, in einer Gruppe stehen sie wie die Schilder: nebeneinander von links nach rechts, hintereinander übereinander mit der ersten Übung oben
  function big(lab, o, v) {
    if (o.type !== 'schild') { lab.scale.setScalar(v); return; }
    const img = lab.material.map.image, k = img.height / img.width, g = o.group, row = g && !g.deep, w = row ? (v > 1 ? .9 : v > .6 ? .66 : .54) : v * (g ? 1.25 : 1.5); lab.scale.set(w, w * k, 1);
    if (row) { lab.position.z = g.right + (g.i - (g.n - 1) / 2) * (v > 1 ? .93 : .57); lab.position.y = .55 + lab.center.y * w * k; lab.renderOrder = v > .6 ? 11 : 10; }
    else if (g) { const h = (v > 1 ? v : .6) * 1.25 * k; lab.position.y = .8 + lab.center.y * h + (g.n - 1 - g.i) * (h + .04); lab.renderOrder = v > .6 ? 11 : 10; }
  }
  function world(course, live) {
    const T = THREE, root = new T.Group(), items = [], lanes = [];
    course.forEach(o => {
      const g = new T.Group(); g.position.set(o.x, 0, -o.y); g.rotation.y = o.rot;
      const solid = Models.build(o), foot = Models.footprint(o, '#00e5ff'), lab = o.type === 'schild' ? Rally.label(o) : Models.TYPES[o.type].rally ? new T.Group() : Models.label(o.nums.join('/') || '•');
      lab.position.set(o.type === 'tunnel' ? Models.line(o)[0][0] : Models.TYPES[o.type].long ? -Models.size(o).L / 2 : 0, o.type === 'wand' ? 2.1 : o.type === 'schild' ? .85 : 1.75, o.type === 'tunnel' ? Models.line(o)[0][1] : 0);
      if (o.group) { lab.position.x = o.group.along; lab.position.z = o.group.right; }
      g.add(solid, foot, lab); root.add(g); (o.type === 'weg' ? lanes : items).push({ o, g, solid, foot, lab, done: false });
    });
    root.visible = !live; return { root, items, lanes };
  }
  const lights = scene => { scene.add(new THREE.HemisphereLight(0xffffff, 0x99a088, 1)); const d = new THREE.DirectionalLight(0xffffff, .6); d.position.set(3, 8, 4); scene.add(d); };

  function ringMesh() {
    const T = THREE, g = new T.Group(), m = new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide, depthTest: false, transparent: true });
    for (const [a, b] of [[.1, .125], [0, .015]]) { const r = new T.Mesh(new T.RingGeometry(a, b, 40), m); r.rotation.x = -Math.PI / 2; g.add(r); }
    g.renderOrder = 9; g.visible = false; return g;
  }
  const cone = c => { const T = THREE, m = new T.Mesh(new T.ConeGeometry(.08, .28, 16), new T.MeshLambertMaterial({ color: c })); m.geometry.translate(0, .14, 0); m.visible = false; return m; };

  // Umriss des Platzes, nur beim Verschieben zu sehen
  function frame(W, H) {
    const T = THREE, g = new T.Group(), m = new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide, transparent: true, opacity: .85 });
    for (const [x, z, l, w] of [[W / 2, 0, W, .12], [W / 2, -H, W, .06], [0, -H / 2, .06, H], [W, -H / 2, .06, H]]) { const q = new T.Mesh(new T.PlaneGeometry(l, w), m); q.rotation.x = -Math.PI / 2; q.position.set(x, .01, z); g.add(q); }
    return g;
  }

  // iPhone: Die Engine schätzt beim Start, wie hoch das Handy über dem Boden ist. Sind dann Möbel im Bild, stimmt die Höhe nicht
  // und alles rutscht beim Gehen. Deshalb wird die Verfolgung neu gestartet, sobald freier Boden im Bild ist.
  const first = kind => kind === 'xr8' ? 'floor' : 'A';

  // plan: {items, W, H} in Feldmetern, die vordere linke Ecke ist (0, 0)
  function begin(scene, plan, kind) {
    lights(scene);
    const w = world(plan.items, true), ring = ringMesh(), ca = cone('#e4002b'), cb = cone('#1769ff'), box = frame(plan.W, plan.H); w.root.add(box); scene.add(w.root, ring, ca, cb);
    S = { ...S, ...w, scene, ring, ca, cb, box, plan, kind, a: null, b: null, D: null, h: 0, la: null, lb: null, s: 1, step: first(kind), sel: 0, ghost: false };
    ui();
  }

  // Legt den Plan so, dass die Planpunkte la und lb auf den angetippten Bodenpunkten a und b liegen.
  // Der Maßstab kommt aus der Strecke, die der Nutzer gemessen und eingegeben hat.
  function align() {
    const { a, b, la, lb, root } = S, ex = b.x - a.x, ez = b.z - a.z, dx = lb.x - la.x, dz = lb.z - la.z, k = Math.hypot(ex, ez) / Math.hypot(dx, dz), th = Math.atan2(dz, dx) - Math.atan2(ez, ex);
    root.scale.setScalar(k); root.rotation.y = th;
    const mid = la.clone().add(lb).multiplyScalar(k / 2).applyAxisAngle(UP(), th);
    root.position.set((a.x + b.x) / 2 - mid.x, (a.y + b.y) / 2 + S.h, (a.z + b.z) / 2 - mid.z); root.updateMatrixWorld(true); S.k = k;
  }
  const UP = () => new THREE.Vector3(0, 1, 0), span = () => Math.hypot(S.b.x - S.a.x, S.b.z - S.a.z);

  function place() {
    if (S && S.step === 'floor') { S.recenter(); S.old = null; S.mute = performance.now() + 1500; S.step = 'A'; ui(); return; }
    if (!S || !S.ring.visible) return;
    const p = S.ring.position.clone();
    if (S.step === 'A') { S.a = p; S.ca.position.copy(p); S.ca.visible = true; S.step = 'B'; }
    else if (S.step === 'B') {
      if (p.distanceTo(S.a) < .3) { say('B liegt fast auf A. Geh zu Punkt B und setze ihn dort.'); return; }
      S.b = p; S.cb.position.copy(p); S.cb.visible = true;
      if (S.lb) { align(); S.root.visible = true; S.step = 'go'; } else ask();             // beide neu gesetzt: Plan bleibt, wo er auf dem Platz lag
    } else if (S.step === 'fixA' || S.step === 'fixB') {        // nur verschieben, Drehung und Maßstab bleiben
      const cur = S.root.localToWorld((S.step === 'fixA' ? S.la : S.lb).clone()), d = p.clone().sub(cur);
      S.root.position.add(d); S.a.add(d); S.b.add(d); S.ca.position.copy(S.a); S.cb.position.copy(S.b);
      S.moved = Math.hypot(d.x, d.z) / S.k; S.step = 'go';
    }
    ui();
  }

  /* ---------- Strecke A–B eingeben (eigene Tasten, die Handytastatur stört in AR) ---------- */
  const KEY = 'parcours-ab', de = (v, n) => String(+v.toFixed(n)).replace('.', ','), val = () => parseFloat(S.txt.replace(',', '.')) || 0;
  function ask() { let t = ''; try { t = localStorage.getItem(KEY) || ''; } catch { } S.txt = S.D ? de(S.D, 2) : t; S.fresh = true; S.step = 'dist'; }
  // Beim Zielen liegt man leicht 5 cm daneben. Je kürzer die Strecke, desto stärker wächst das über den Platz.
  function quality(D) {
    if (!(D >= .5 && D <= 200)) return ['', 'Miss die Strecke zwischen A und B mit dem Maßband und tippe sie ein.'];
    const f = .05 * 20 / D, w = f >= 1 ? `${de(f, 1)} m` : `${Math.round(f * 100)} cm`, t = `5 cm daneben gezielt sind auf 20 m schon ${w}.`;
    // Android misst selbst in Metern, das iPhone schätzt grob über die Höhe, in der man es hält. Passt das gar nicht zusammen, ist die Zahl vertippt oder die Kamera hat den Halt verloren.
    const e = span() / D, [lo, hi] = S.kind === 'webxr' ? [.8, 1.25] : [.62, 1.5];
    if (e < lo || e > hi) return ['bad', `Das Handy schätzt etwa ${de(span(), 1)} m. Stimmt deine Zahl? Wenn ja, ist die Messung verrutscht: AR beenden und mit ruhigen Bewegungen neu messen.`];
    return D < 5 ? ['bad', `Sehr kurz, das wird ungenau: ${t} Nimm möglichst 10 m oder mehr.`] : D < 10 ? ['mid', `Geht, aber länger ist besser: ${t}`] : ['ok', `Gute Strecke. ${t}`];
  }
  function key(c) {
    if (S.fresh && c !== '⌫') S.txt = ''; S.fresh = false; let t = S.txt;
    if (c === '⌫') t = t.slice(0, -1); else if (c === ',') { if (!t.includes(',')) t = (t || '0') + ','; } else if (!/,\d\d$/.test(t) && t.replace(/,.*/, '').length < (t.includes(',') ? 9 : 3)) t = (t === '0' ? '' : t) + c;
    S.txt = t; dist();
  }
  function dist() { const D = val(), [c, t] = quality(D); $('arNum').textContent = (S.txt || '–') + ' m'; $('arNote').textContent = t; $('arNote').className = c; $('arOk').disabled = !(D >= .5 && D <= 200); }
  function distOk() {
    const D = val(); try { localStorage.setItem(KEY, S.txt); } catch { }
    if (S.lb) { S.b = S.root.localToWorld(S.lb.clone()); S.a = S.root.localToWorld(S.la.clone()); S.lb = S.la.clone().add(S.lb.sub(S.la).setLength(D)); }     // Strecke berichtigt, Plan bleibt an A–B
    else { S.la = new THREE.Vector3(0, 0, 0); S.lb = new THREE.Vector3(D, 0, 0); }                    // zu Beginn liegt die vordere Platzkante auf A–B
    S.D = D; align(); S.root.visible = true; S.step = 'move'; ui();
  }

  /* ---------- Plan mit den Fingern legen ---------- */
  // Abstände zwischen den Geräten dehnen, die Geräte selbst behalten ihre echte Größe
  function spread() { const { W, H } = S.plan; for (const { g } of S.lanes) g.scale.x = S.s; for (const { o, g } of S.items.concat(S.lanes)) g.position.set(W / 2 + (o.x - W / 2) * S.s, 0, -(H / 2 + (o.y - H / 2) * S.s)); }
  function ground(x, y) {                                      // Punkt am Boden unter dem Finger
    const c = S.view(), r = $('arPad').getBoundingClientRect(), inv = c.projectionMatrix.clone().invert(), o = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
    const d = new THREE.Vector3((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, .5).applyMatrix4(inv).applyMatrix4(c.matrixWorld).sub(o).normalize(), t = (S.root.position.y - o.y) / d.y;
    return d.y < -.03 && t > 0 && t < 60 * S.k ? o.addScaledVector(d, t) : null;
  }
  const moveText = () => say(`Ein Finger schiebt den Plan. Zwei Finger drehen ihn und ändern die Abstände: ${Math.round(S.s * 100)} %.`);
  {
    const pad = $('arPad'), pts = new Map(); let g = null;
    const grab = () => { const p = [...pts.values()]; if (!p.length || !S || S.step !== 'move') { g = null; return; } const [a, b = a] = p; return { n: p.length, at: ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), len: Math.hypot(b[0] - a[0], b[1] - a[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
    pad.onpointerdown = e => { if (pts.size > 1) return; try { pad.setPointerCapture(e.pointerId); } catch { } pts.set(e.pointerId, [e.clientX, e.clientY]); g = grab(); };
    pad.onpointermove = e => {
      if (!pts.has(e.pointerId) || !S || S.step !== 'move') return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      const h = grab(), R = S.root; if (!g || !h || g.n !== h.n) { g = h; return; }
      if (g.at && h.at) { R.position.x += h.at.x - g.at.x; R.position.z += h.at.z - g.at.z; }
      if (h.n === 2 && g.len > 20 && h.len > 20) {
        const { W, H } = S.plan; R.updateMatrixWorld(true); const mid = R.localToWorld(new THREE.Vector3(W / 2, 0, -H / 2)), P = h.at || mid, th = -Math.atan2(Math.sin(h.ang - g.ang), Math.cos(h.ang - g.ang));
        const s = Math.min(1.5, Math.max(.5, S.s * h.len / g.len)), q = s / S.s; S.s = s; spread();
        R.position.addScaledVector(mid.clone().sub(P), q - 1);                                            // was unter den Fingern liegt, bleibt dort
        R.position.sub(P).applyAxisAngle(UP(), th).add(P); R.rotation.y += th; moveText();
      }
      R.updateMatrixWorld(true); g = h;
    };
    pad.onpointerup = pad.onpointercancel = e => { pts.delete(e.pointerId); g = grab(); };
    for (const t of ['gesturestart', 'touchmove']) pad.addEventListener(t, e => e.preventDefault(), { passive: false });
    pad.clear = () => { pts.clear(); g = null; };
  }
  function fixed() {                                           // Plan liegt: merken, wo A und B jetzt im Plan sind
    S.root.updateMatrixWorld(true); S.la = S.root.worldToLocal(S.a.clone()); S.lb = S.root.worldToLocal(S.b.clone()); S.moved = null; S.step = 'go'; ui();
  }
  // Vollbild: nur Kamera und Parcours, dazu ein kleiner Knopf zurück
  const full = on => { $('arUi').classList.toggle('full', on); $('arBack').hidden = !on; $('arPad').clear(); };
  function lift(d) { S.h += d * S.k; S.root.position.y += d * S.k; S.root.updateMatrixWorld(true); say(`Höhe ${S.h < -1e-6 ? '−' : '+'}${Math.round(Math.abs(S.h / S.k) * 100)} cm. Tippe, bis die Geräte auf dem Boden stehen.`); }
  function reset() { S.h = 0; S.la = new THREE.Vector3(0, 0, 0); S.lb = new THREE.Vector3(S.D, 0, 0); S.s = 1; spread(); align(); ui(); }

  const say = t => { $('arText').textContent = t; };
  function ui() {
    const { step } = S, go = step === 'go', aim = /^(floor|A|B|fixA|fixB)$/.test(step);
    $('arGo').hidden = !go; $('arPlace').hidden = !aim; $('arDist').hidden = step !== 'dist'; $('arMove').hidden = $('arPad').hidden = step !== 'move'; $('arCross').hidden = !aim; full(false); S.box.visible = step === 'move'; $('arPad').clear();
    if (step === 'floor') { say('Such freien Boden ohne Möbel und halte das Handy schräg darauf, etwa 2 m vor dich. Dann tippe und beweg dich ruhig.'); $('arPlace').textContent = 'Boden erfassen'; }
    if (step === 'A') { say('Such dir zwei feste Punkte, zum Beispiel Laterne und Pfosten. Ziele am Boden auf den ersten (A) und tippe.'); $('arPlace').textContent = 'Punkt A setzen'; }
    if (step === 'B') { say(`Geh langsam zum zweiten Punkt (B)${S.D ? `, ${de(S.D, 2)} m weiter` : ', je weiter weg, desto genauer'}. Ziele am Boden darauf und tippe.`); $('arPlace').textContent = 'Punkt B setzen'; }
    if (step === 'dist') { say('Wie weit sind A und B auseinander?'); dist(); }
    if (step === 'move') { S.items.forEach(it => { big(it.lab, it.o, .6); it.solid.visible = !it.done; }); moveText(); }
    if (step === 'fixA' || step === 'fixB') { const n = step.slice(3); say(`Stell dich an Punkt ${n}, ziele darauf und tippe.`); $('arPlace').textContent = `Punkt ${n} neu setzen`; }
    if (go) pick(S.sel);
  }
  function pick(i) {
    const n = S.items.length; if (!n) { say('Der Plan enthält keine Geräte.'); return; }
    S.sel = (i + n) % n;
    S.items.forEach((it, k) => { big(it.lab, it.o, k === S.sel ? .95 : .6); it.lab.material.opacity = it.done && k !== S.sel ? .35 : 1; it.solid.visible = !S.ghost && !it.done; });
    $('arDone').textContent = S.items[S.sel].done ? 'Doch nicht' : 'Steht';
    $('arDone').classList.toggle('on', S.items[S.sel].done); tick(true);
  }

  let last = 0;
  function tick(force) {                                       // Text mit Entfernung, viermal pro Sekunde
    const now = performance.now(); if (!S || S.step !== 'go' || !S.cam || (!force && now - last < 250)) return; last = now;
    const it = S.items[S.sel]; if (!it) return;
    const p = it.g.getWorldPosition(new THREE.Vector3()), d = Math.hypot(p.x - S.cam.x, p.z - S.cam.z) / S.k, all = S.items.filter(i => !i.o.zu), done = all.filter(i => i.done).length;
    const sg = it.o.type === 'schild' && Rally.get(it.o);
    let t = `${it.o.nums.join('/') || (sg ? '' : '•')}${sg && !it.o.nums.length ? '' : ' '}${sg ? (sg.set ? `${sg.plus ? 'Zusatzschild' : 'Schild'} ${sg.short}: ${sg.name}` : sg.name) : Models.TYPES[it.o.type].name}, ${d.toFixed(1).replace('.', ',')} m entfernt. ${done} von ${all.length} stehen.`;
    if (S.moved != null) t += ` Letzte Korrektur: ${Math.round(S.moved * 100)} cm.`;
    say(t);
  }

  // Zu schnelle Bewegung oder ein Sprung der Kamera: Dann verliert das iPhone den Halt
  let quiet = 0;
  function motion(p, q) {
    const now = performance.now(), o = S.old; if (S.step === 'floor' || now < S.mute) { S.old = null; return; } if (!o) { S.old = { p: p.clone(), q: q.clone(), t: now, hot: 0 }; return; }
    const dt = (now - o.t) / 1000; if (dt < .1) return;
    const turn = o.q.angleTo(q) / dt, move = o.p.distanceTo(p) / dt, jump = o.p.distanceTo(p) > .5 && dt < .4;
    o.hot = turn > 1.5 || move > 1.8 ? o.hot + dt : 0; o.p.copy(p); o.q.copy(q); o.t = now;
    if (jump || o.hot > .25) { $('arWarn').textContent = jump && S.root.visible ? 'Die Kamera ist gesprungen. Prüfe an Punkt A, ob der Plan noch stimmt.' : 'Langsamer bewegen, sonst verrutscht der Plan.'; $('arWarn').hidden = false; quiet = now + (jump ? 5000 : 2000); }
    else if (quiet && now > quiet) { quiet = 0; $('arWarn').hidden = true; }
  }

  function wire() {
    $('arPlace').onclick = place; $('arPrev').onclick = () => pick(S.sel - 1); $('arNext').onclick = () => pick(S.sel + 1);
    $('arDone').onclick = () => { const it = S.items[S.sel]; it.done = !it.done; if (it.done) { let k = S.sel; do k = (k + 1) % S.items.length; while (S.items[k].done && k !== S.sel); pick(k); } else pick(S.sel); };
    $('arGhost').onclick = () => { S.ghost = !S.ghost; $('arGhost').textContent = S.ghost ? 'Geräte zeigen' : 'Nur Boden'; pick(S.sel); };
    $('arFixA').onclick = () => { S.step = 'fixA'; ui(); }; $('arFixB').onclick = () => { S.step = 'fixB'; ui(); };
    $('arAll').onclick = () => { S.step = first(S.kind); S.moved = null; S.root.visible = S.ca.visible = S.cb.visible = false; ui(); };
    $('arShift').onclick = () => { S.step = 'move'; ui(); }; $('arFix').onclick = () => { fixed(); full(true); }; $('arFull').onclick = $('arFull2').onclick = () => full(true); $('arBack').onclick = () => full(false); $('arReset').onclick = reset; $('arUp').onclick = () => lift(.02); $('arDown').onclick = () => lift(-.02); $('arLen').onclick = () => { fixed(); ask(); ui(); };
    $('arOk').onclick = distOk; $('arKeys').onclick = e => { const b = e.target.closest('button'); if (b) key(b.textContent); };
    $('arEnd').onclick = () => stop();                         // stop wird erst beim Start gesetzt
  }
  let stop = () => {};
  const show = on => { document.body.classList.toggle('ar', on); $('arUi').hidden = !on; if (on) $('toast').hidden = true; };

  /* ---------- Android: WebXR ---------- */
  async function startWebXR(plan) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local');
    const session = await navigator.xr.requestSession('immersive-ar', { // Android meldet Fehler nur auf Englisch
      requiredFeatures: ['hit-test', 'dom-overlay'], optionalFeatures: ['anchors'], domOverlay: { root: $('arUi') } }).catch(e => { console.error(e); renderer.dispose(); throw new Error(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'Erlaube Kamera und AR für diese Seite: auf das Schloss neben der Adresse tippen, dann Berechtigungen.' : 'AR konnte nicht starten. Aktualisiere im Play Store „Google Play-Dienste für AR“ und Chrome, dann versuche es noch einmal.'); });
    try { show(true); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 120);
    S = { view: () => renderer.xr.getCamera().cameras[0] || camera }; begin(scene, plan, 'webxr'); await renderer.xr.setSession(session);
    const viewer = await session.requestReferenceSpace('viewer'), src = await session.requestHitTestSource({ space: viewer });
    $('arUi').addEventListener('beforexrselect', e => e.preventDefault());
    let floor = null;
    stop = () => session.end();
    session.addEventListener('end', () => { renderer.setAnimationLoop(null); renderer.dispose(); S = null; show(false); });
    renderer.setAnimationLoop((t, frame) => {
      if (!frame || !S) return;
      const ref = renderer.xr.getReferenceSpace(), vp = frame.getViewerPose(ref); if (vp) S.cam = vp.transform.position;
      const hit = frame.getHitTestResults(src)[0], pose = hit && hit.getPose(ref);
      if (pose) { // nur waagerechte Flächen
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().copy(pose.transform.orientation));
        S.ring.visible = up.y > .9 && !$('arPlace').hidden; if (up.y > .9) { S.ring.position.copy(pose.transform.position); floor = S.ring.position.y; }
      } else S.ring.visible = false;
      tick(); renderer.render(scene, camera);
    }); } catch (e) { S = null; show(false); await session.end().catch(() => {}); renderer.dispose(); throw e; }
  }

  /* ---------- iPhone: 8th Wall ---------- */
  let engine = null;
  function loadEngine() {
    return engine = engine || new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'vendor/xr/xr.js'; s.dataset.preloadChunks = 'slam';
      const t = setTimeout(() => no(new Error('Die AR-Engine lädt zu lange. Prüfe die Internetverbindung.')), 60000);
      const ready = () => { clearTimeout(t); ok(window.XR8); };
      if (window.XR8) ready(); else window.addEventListener('xrloaded', ready, { once: true });
      s.onerror = () => { clearTimeout(t); engine = null; no(new Error('Die AR-Engine konnte nicht geladen werden.')); };
      document.head.appendChild(s);
    });
  }
  const SENSOR = 'Ohne Bewegungssensoren geht AR nicht. Schließe Safari ganz, öffne die Seite neu und tippe bei der Abfrage auf „Erlauben“.';
  async function startXR8(plan) {
    const XR8 = await loadEngine(); if (!XR8.XrController) await XR8.loadChunk('slam');
    show(true);
    const cv = document.createElement('canvas'); cv.id = 'arCanvas'; document.body.prepend(cv);
    const fit = () => { const r = Math.min(devicePixelRatio, 2), w = Math.round((cv.clientWidth || innerWidth) * r), h = Math.round((cv.clientHeight || innerHeight) * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }; fit();
    const ro = new ResizeObserver(fit), turn = () => { fit(); setTimeout(fit, 300); setTimeout(fit, 900); }; ro.observe(cv); addEventListener('resize', turn);   // das iPhone meldet die neue Größe nach dem Drehen verspätet
    const v = new THREE.Vector3(), o = new THREE.Vector3(); S = { view: () => XR8.Threejs.xrScene().camera, recenter: () => XR8.XrController.recenter() }; $('arWarn').hidden = true;
    stop = () => { XR8.stop(); XR8.clearCameraPipelineModules(); ro.disconnect(); removeEventListener('resize', turn); cv.remove(); S = null; stop = () => {}; show(false); };
    say('Kamera startet …'); full(false); for (const k of ['arPlace', 'arGo', 'arDist', 'arMove', 'arPad', 'arCross']) $(k).hidden = true;
    XR8.XrController.configure({ disableWorldTracking: false });
    XR8.addCameraPipelineModules([
      XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(),
      {
        name: 'parcours',
        onStart: () => {
          const { scene, camera } = XR8.Threejs.xrScene(); camera.position.set(0, 1.4, 0);
          XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion }); begin(scene, plan, 'xr8');
        },
        onUpdate: () => {
          if (!S || !S.scene) return; const { camera } = XR8.Threejs.xrScene(); S.cam = camera.position;
          camera.getWorldDirection(v); o.copy(camera.position);          // Strahl durch die Bildmitte auf den Boden (y = 0)
          const t = -o.y / v.y; S.ring.visible = !$('arPlace').hidden && S.step !== 'floor' && v.y < -.15 && t > 0; if (S.ring.visible) S.ring.position.copy(o).addScaledVector(v, t);
          motion(camera.position, camera.quaternion); tick();
        },
        onCameraStatusChange: ({ status }) => { if (status === 'failed') { stop(); App.toast('Kein Zugriff auf die Kamera. Erlaube Kamera und Bewegungssensoren in den Safari-Einstellungen für diese Seite.'); } },
        onException: e => { console.error(e); stop(); App.toast(e && e.type === 'permission' ? (e.permission === 'camera' ? 'Erlaube den Zugriff auf die Kamera und starte AR neu.' : SENSOR) : 'AR ist abgebrochen: ' + (e && e.message || 'unbekannter Fehler')); },
      },
    ]);
    XR8.run({ canvas: cv, allowedDevices: XR8.XrConfig.device().MOBILE });
  }

  async function start(plan) {
    wire();
    // iPhone fragt Bewegungssensoren nur direkt nach dem Antippen ab, deshalb vor allem anderen
    const ask = [window.DeviceMotionEvent, window.DeviceOrientationEvent].filter(E => E && E.requestPermission).map(E => E.requestPermission().catch(() => 'denied'));
    if ((await Promise.all(ask)).includes('denied')) throw new Error(SENSOR);
    const x = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    if (x) return startWebXR(plan);
    if (!/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1)) throw new Error('AR braucht ein Handy. Öffne diese Seite auf dem iPhone oder Android-Handy.');
    return startXR8(plan);
  }

  /* ---------- 3D-Vorschau ohne Kamera ---------- */
  function preview(canvas, items, W, H) {
    const T = THREE, r = new T.WebGLRenderer({ canvas, antialias: true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .1, 300);
    scene.background = new T.Color('#0d1117'); lights(scene);
    const f = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial({ color: '#2b3a4b' })); f.rotation.x = -Math.PI / 2; f.position.set(W / 2, -.01, -H / 2); scene.add(f);
    const box = frame(W, H); box.children.forEach(q => q.material.color.set('#38d6ff')); scene.add(box);
    const w = world(items, false); scene.add(w.root); w.items.forEach(i => { big(i.lab, i.o, 1.1); });
    let az = -.35, el = .75, dist = Math.max(W, H) * 1.15, live = true; const c = new T.Vector3(W / 2, 0, -H / 2);
    const draw = () => { if (!live) return; const a = canvas.clientWidth, b = canvas.clientHeight; if (!a) return; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(a, b, false); cam.aspect = a / b; cam.fov = Math.min(80, 2 * Math.atan(Math.tan(22.5 * Math.PI / 180) * Math.max(1, 1.25 * b / a)) * 180 / Math.PI); cam.updateProjectionMatrix(); cam.position.set(c.x + Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, c.z + Math.cos(az) * Math.cos(el) * dist); cam.lookAt(c); r.render(scene, cam); };
    const pts = new Map(); let pinch = 0;
    canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
    canvas.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; if (pts.size === 1) { az -= (e.clientX - p[0]) * .006; el = Math.min(1.5, Math.max(.06, el + (e.clientY - p[1]) * .006)); } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) dist = Math.min(150, Math.max(3, dist * pinch / d)); pinch = d; } draw(); };
    canvas.onpointerup = canvas.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; };
    canvas.onwheel = e => { e.preventDefault(); dist = Math.min(150, Math.max(3, dist * (1 + e.deltaY * .001))); draw(); };
    draw(); const ro = new ResizeObserver(draw); ro.observe(canvas);
    return () => { live = false; ro.disconnect(); r.dispose(); r.forceContextLoss(); };
  }
  window.AR = { state: () => S, start, end: () => stop(), preview, course: (items, W, H) => ({ ...world(items, false), frame: frame(W, H) }), warm: () => { if (!navigator.xr && navigator.maxTouchPoints) loadEngine().catch(() => {}); } };
})();
