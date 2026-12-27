/* AR: Android über WebXR (ARCore), iPhone über die 8th-Wall-Engine.
 * Beide Wege liefern nur: eine Kamera im Raum und den Punkt am Boden unter dem Fadenkreuz.
 * Ausgerichtet wird über zwei Punkte A und B, deren Abstand auf dem Platz bekannt ist. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let S = null;                                            // laufende Sitzung

  // Baut den Parcours. Feldkoordinaten: x nach rechts, y vom Betrachter der Grundlinie weg.
  function world(course, live) {
    const T = THREE, root = new T.Group(), items = [];
    course.forEach(o => {
      const g = new T.Group(); g.position.set(o.x, 0, -o.y); g.rotation.y = o.rot;
      const solid = Models.build(o), foot = Models.footprint(o, '#00e5ff'), lab = Models.label(o.nums.join('/') || '•');
      lab.position.set(o.type === 'tunnel' ? Models.line(o)[0][0] : Models.TYPES[o.type].long ? -Models.size(o).L / 2 : 0, o.type === 'wand' ? 2.1 : 1.75, o.type === 'tunnel' ? Models.line(o)[0][1] : 0);
      g.add(solid, foot, lab); root.add(g); items.push({ o, g, solid, foot, lab, done: false });
    });
    root.visible = !live; return { root, items };
  }
  const lights = scene => { scene.add(new THREE.HemisphereLight(0xffffff, 0x99a088, 1)); const d = new THREE.DirectionalLight(0xffffff, .6); d.position.set(3, 8, 4); scene.add(d); };

  function ringMesh() {
    const T = THREE, g = new T.Group(), m = new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide, depthTest: false, transparent: true });
    for (const [a, b] of [[.1, .125], [0, .015]]) { const r = new T.Mesh(new T.RingGeometry(a, b, 40), m); r.rotation.x = -Math.PI / 2; g.add(r); }
    g.renderOrder = 9; g.visible = false; return g;
  }
  const cone = c => { const T = THREE, m = new T.Mesh(new T.ConeGeometry(.08, .28, 16), new T.MeshLambertMaterial({ color: c })); m.geometry.translate(0, .14, 0); m.visible = false; return m; };

  // plan: {items, A:[x,y], B:[x,y]} in Feldmetern
  function begin(scene, plan, kind) {
    lights(scene);
    const w = world(plan.items, true), ring = ringMesh(), ca = cone('#e4002b'), cb = cone('#1769ff'); scene.add(w.root, ring, ca, cb);
    S = { ...S, ...w, scene, ring, ca, cb, plan, kind, a: null, b: null, step: 'A', sel: 0, ghost: false };
    ui();
  }

  // Legt den Plan so, dass A und B auf den angetippten Bodenpunkten liegen
  function align() {
    const { plan, a, b, root, kind } = S, dx = plan.B[0] - plan.A[0], dz = -(plan.B[1] - plan.A[1]);
    const ex = b.x - a.x, ez = b.z - a.z, D = Math.hypot(dx, dz), E = Math.hypot(ex, ez);
    // iPhone: Die Engine kennt keinen echten Maßstab, er kommt aus der gemessenen Strecke A–B
    const k = kind === 'xr8' ? E / D : 1, th = Math.atan2(dz, dx) - Math.atan2(ez, ex);
    root.scale.setScalar(k); root.rotation.y = th;
    const mid = new THREE.Vector3((plan.A[0] + plan.B[0]) / 2 * k, 0, -(plan.A[1] + plan.B[1]) / 2 * k).applyAxisAngle(new THREE.Vector3(0, 1, 0), th);
    root.position.set((a.x + b.x) / 2 - mid.x, (a.y + b.y) / 2, (a.z + b.z) / 2 - mid.z); root.visible = true;
    S.k = k; S.err = kind === 'xr8' ? null : E - D;
  }

  function place() {
    if (!S || !S.ring.visible) return;
    const p = S.ring.position.clone();
    if (S.step === 'A') { S.a = p; S.ca.position.copy(p); S.ca.visible = true; S.step = 'B'; }
    else if (S.step === 'B') {
      if (p.distanceTo(S.a) < .8) { say('B liegt zu nah an A. Geh zu Punkt B und setze ihn dort.'); return; }
      S.b = p; S.cb.position.copy(p); S.cb.visible = true; align(); S.step = 'go';
    } else if (S.step === 'fixA' || S.step === 'fixB') {        // nur verschieben, Drehung und Maßstab bleiben
      const q = S.step === 'fixA' ? S.plan.A : S.plan.B, cur = S.root.localToWorld(new THREE.Vector3(q[0], 0, -q[1]));
      S.root.position.x += p.x - cur.x; S.root.position.z += p.z - cur.z; S.root.position.y = p.y;
      S.moved = Math.hypot(p.x - cur.x, p.z - cur.z) / S.k; S.step = 'go';
    }
    ui();
  }

  const say = t => { $('arText').textContent = t; };
  function ui() {
    const { step } = S, go = step === 'go', D = Math.hypot(S.plan.B[0] - S.plan.A[0], S.plan.B[1] - S.plan.A[1]);
    $('arGo').hidden = !go; $('arPlace').hidden = go;
    const m = D.toFixed(1).replace('.', ',');
    if (step === 'A') { say('Geh zu Punkt A (rot). Halte das Handy aufrecht, ziele mit dem Ring auf A und tippe.'); $('arPlace').textContent = 'Punkt A setzen'; }
    if (step === 'B') { say(`Geh langsam zu Punkt B (blau), ${m} m weiter. Dort wieder zielen und tippen.`); $('arPlace').textContent = 'Punkt B setzen'; }
    if (step === 'fixA' || step === 'fixB') { const n = step.slice(3); say(`Stell dich an Punkt ${n}, ziele darauf und tippe.`); $('arPlace').textContent = `Punkt ${n} neu setzen`; }
    if (go) pick(S.sel);
  }
  function pick(i) {
    const n = S.items.length; if (!n) { say('Der Plan enthält keine Geräte.'); return; }
    S.sel = (i + n) % n;
    S.items.forEach((it, k) => { it.lab.scale.setScalar(k === S.sel ? .95 : .6); it.lab.material.opacity = it.done && k !== S.sel ? .35 : 1; it.solid.visible = !S.ghost && !it.done; });
    $('arDone').textContent = S.items[S.sel].done ? 'Doch nicht' : 'Steht';
    $('arDone').classList.toggle('on', S.items[S.sel].done); tick(true);
  }

  let last = 0;
  function tick(force) {                                       // Text mit Entfernung, viermal pro Sekunde
    const now = performance.now(); if (!S || S.step !== 'go' || !S.cam || (!force && now - last < 250)) return; last = now;
    const it = S.items[S.sel]; if (!it) return;
    const p = it.g.getWorldPosition(new THREE.Vector3()), d = Math.hypot(p.x - S.cam.x, p.z - S.cam.z) / S.k, done = S.items.filter(i => i.done).length;
    let t = `${it.o.nums.join('/') || '•'} ${Models.TYPES[it.o.type].name}, ${d.toFixed(1).replace('.', ',')} m entfernt. ${done} von ${S.items.length} stehen.`;
    if (S.moved != null) t += ` Letzte Korrektur: ${Math.round(S.moved * 100)} cm.`;
    else if (S.err != null && Math.abs(S.err) > .15) t += ` Achtung: Das Handy misst A–B um ${Math.round(Math.abs(S.err) * 100)} cm ${S.err > 0 ? 'länger' : 'kürzer'} als eingegeben.`;
    say(t);
  }

  function wire() {
    $('arPlace').onclick = place; $('arPrev').onclick = () => pick(S.sel - 1); $('arNext').onclick = () => pick(S.sel + 1);
    $('arDone').onclick = () => { const it = S.items[S.sel]; it.done = !it.done; if (it.done) { let k = S.sel; do k = (k + 1) % S.items.length; while (S.items[k].done && k !== S.sel); pick(k); } else pick(S.sel); };
    $('arGhost').onclick = () => { S.ghost = !S.ghost; $('arGhost').textContent = S.ghost ? 'Geräte zeigen' : 'Nur Boden'; pick(S.sel); };
    $('arFixA').onclick = () => { S.step = 'fixA'; ui(); }; $('arFixB').onclick = () => { S.step = 'fixB'; ui(); };
    $('arAll').onclick = () => { S.step = 'A'; S.moved = null; S.root.visible = S.ca.visible = S.cb.visible = false; ui(); };
    $('arEnd').onclick = stop;
  }
  let stop = () => {};
  const show = on => { document.body.classList.toggle('ar', on); $('arUi').hidden = !on; };

  /* ---------- Android: WebXR ---------- */
  async function startWebXR(plan) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local');
    const session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], optionalFeatures: ['anchors'], domOverlay: { root: $('arUi') } });
    show(true); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 120);
    S = {}; begin(scene, plan, 'webxr'); await renderer.xr.setSession(session);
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
        S.ring.visible = up.y > .9 && S.step !== 'go'; if (up.y > .9) { S.ring.position.copy(pose.transform.position); floor = S.ring.position.y; }
      } else S.ring.visible = false;
      tick(); renderer.render(scene, camera);
    });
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
    const fit = () => { const r = Math.min(devicePixelRatio, 2); cv.width = innerWidth * r; cv.height = innerHeight * r; }; fit(); addEventListener('resize', fit);
    const v = new THREE.Vector3(), o = new THREE.Vector3(); S = {};
    stop = () => { XR8.stop(); XR8.clearCameraPipelineModules(); removeEventListener('resize', fit); cv.remove(); S = null; show(false); };
    say('Kamera startet …'); $('arPlace').hidden = true; $('arGo').hidden = true;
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
          const t = -o.y / v.y; S.ring.visible = S.step !== 'go' && v.y < -.15 && t > 0; if (S.ring.visible) S.ring.position.copy(o).addScaledVector(v, t);
          tick();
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
    scene.background = new T.Color('#bfe3ff'); lights(scene);
    const f = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial({ color: '#4f9a3d' })); f.rotation.x = -Math.PI / 2; f.position.set(W / 2, -.01, -H / 2); scene.add(f);
    const w = world(items, false); scene.add(w.root); w.items.forEach(i => { i.lab.scale.setScalar(1.1); });
    let az = -.35, el = .75, dist = Math.max(W, H) * 1.15, live = true; const c = new T.Vector3(W / 2, 0, -H / 2);
    const draw = () => { if (!live) return; const a = canvas.clientWidth, b = canvas.clientHeight; if (!a) return; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(a, b, false); cam.aspect = a / b; cam.fov = Math.min(80, 2 * Math.atan(Math.tan(22.5 * Math.PI / 180) * Math.max(1, 1.25 * b / a)) * 180 / Math.PI); cam.updateProjectionMatrix(); cam.position.set(c.x + Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, c.z + Math.cos(az) * Math.cos(el) * dist); cam.lookAt(c); r.render(scene, cam); };
    const pts = new Map(); let pinch = 0;
    canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
    canvas.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; if (pts.size === 1) { az -= (e.clientX - p[0]) * .006; el = Math.min(1.5, Math.max(.06, el + (e.clientY - p[1]) * .006)); } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) dist = Math.min(150, Math.max(3, dist * pinch / d)); pinch = d; } draw(); };
    canvas.onpointerup = canvas.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; };
    canvas.onwheel = e => { e.preventDefault(); dist = Math.min(150, Math.max(3, dist * (1 + e.deltaY * .001))); draw(); };
    draw(); const ro = new ResizeObserver(draw); ro.observe(canvas);
    return () => { live = false; ro.disconnect(); r.dispose(); };
  }
  window.AR = { state: () => S, start, preview, warm: () => { if (!navigator.xr && navigator.maxTouchPoints) loadEngine().catch(() => {}); } };
})();
