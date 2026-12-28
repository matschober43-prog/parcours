/* Geräte: Namen, Maße (Meter) und 3D-Modelle.
 * Lokale Achsen: +x = Laufrichtung, y = oben, z = quer. Maße nach den FCI-Geräterichtlinien vom 1. Juli 2023,
 * bei erlaubten Spannen der Mittelwert, Höhen für Klasse Large. Maße des Vereinsgeräts können innerhalb der Spannen abweichen. */
(function () {
  'use strict';
  const TYPES = {
    huerde: { name: 'Hürde', L: .2, W: 2.24 },
    doppel: { name: 'Doppelsprung', L: .5, W: 2.39 },
    mauer: { name: 'Mauer', L: .3, W: 1.85 },
    reifen: { name: 'Reifen', L: .4, W: 1.2 },
    weit: { name: 'Weitsprung', L: 1.35, W: 1.5 },
    tunnel: { name: 'Tunnel', L: 5, W: .6, long: true },
    slalom: { name: 'Slalom', L: 7.08, W: .2, long: true },
    steg: { name: 'Steg', L: 10.665, W: .3, long: true },
    wand: { name: 'A-Wand', L: 4.2, W: 1.1, long: true },
    wippe: { name: 'Wippe', L: 3.5, W: .3, long: true },
    // Rally Obedience, Bau in rally.js
    schild: { name: 'Schild', L: .24, W: .32, rally: true }, sprung: { name: 'Offene Hürde', L: .6, W: 1.24, rally: true },
    pylone: { name: 'Pylone', L: .25, W: .25, rally: true }, kegel: { name: 'Große Pylone', L: .4, W: .4, rally: true }, schale: { name: 'Futterschale', L: .26, W: .26, rally: true },
    weg: { name: 'Laufweg', L: 1, W: .1, rally: true, flat: true, hide: true }, linie: { name: 'Linie', L: 1.4, W: .07, rally: true, flat: true }, kreis: { name: 'Kreis, 1 m um die Pylone', L: 2, W: 2, rally: true, flat: true },
  };
  const line = o => o.line || (o.type === 'tunnel' ? [0, 1, 2, 3, 4, 5, 6].map(i => [(i / 6 - .5) * (o.len || 5), 0]) : null);
  // Umriss am Boden in lokalen Koordinaten
  const size = o => ({ L: o.type === 'tunnel' ? Math.abs(line(o)[6][0] - line(o)[0][0]) : o.len || TYPES[o.type].L, W: TYPES[o.type].W });

  // Gerätemodelle liegen als schlankes Netz mit Farben in geraete.js. Jedes Gerät wird zu EINEM Netz verschmolzen, das hält AR flüssig.
  let raw = null, mat = null; const parts = {}, cache = {};
  function part(name) {
    if (parts[name]) return parts[name];
    if (!raw) { const s = atob(window.GERAETE.data); raw = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i); window.GERAETE.data = ''; }
    const m = window.GERAETE.meta[name], b = raw.buffer;
    return parts[name] = { p: new Int16Array(b, m.p, m.v * 3), n: new Int8Array(b, m.n, m.v * 3), c: new Uint8Array(b, m.c, m.v * 3), x: new Uint16Array(b, m.x, m.i) };
  }
  // gestreifte Stange: along = 'z' (quer liegend) oder 'y' (stehend), seg = [Länge in m, Farbe]
  function stripes(name, r, along, seg) {
    const p = [], n = [], c = [], x = []; let a = along === 'y' ? 0 : -seg.reduce((t, s) => t + s[0], 0) / 2;
    for (const [len, col] of seg) { const o = p.length / 3; for (const e of [a, a + len]) for (let k = 0; k <= 8; k++) { const u = Math.cos(k * Math.PI / 4), v = Math.sin(k * Math.PI / 4); p.push(...(along === 'y' ? [u * r, e, v * r] : [u * r, v * r, e]).map(q => q * 1000)); n.push(...(along === 'y' ? [u, 0, v] : [u, v, 0]).map(q => q * 127)); c.push(...col); } for (let k = 0; k < 8; k++) x.push(o + k, o + k + 1, o + k + 9, o + k + 1, o + k + 10, o + k + 9); a += len; }
    parts[name] = { p: Int16Array.from(p), n: Int8Array.from(n), c: Uint8Array.from(c), x: Uint16Array.from(x) };
  }
  const WH = [250, 250, 250], RE = [214, 36, 30], BL = [20, 90, 215], YE = [250, 200, 20];
  stripes('bar_red', .018, 'z', [RE, WH, RE, WH, RE, WH, RE].map((c, i) => [i % 2 ? .22 : .15, c]));
  stripes('bar_blue', .018, 'z', [BL, WH, BL, WH, BL, WH, BL].map((c, i) => [i % 2 ? .22 : .15, c]));
  stripes('pole_a', .02, 'y', [[.25, WH], [.2, BL], [.25, WH], [.2, BL], [.2, WH]]); stripes('pole_b', .02, 'y', [[.25, WH], [.2, YE], [.25, WH], [.2, YE], [.2, WH]]);
  // list: [Teil, {x,y,z, a: Drehung um y, t: Neigung um z, sx,sy,sz}] oder [Teil, Funktion(p, n, Farbe) für gebogene und angepasste Teile]
  function merge(list) {
    const T = window.THREE; let v = 0, i = 0; for (const [q] of list) { const g = part(q); v += g.p.length / 3; i += g.x.length; }
    const P = new Float32Array(v * 3), N = new Float32Array(v * 3), C = new Uint8Array(v * 3), X = new Uint32Array(i); let vo = 0, io = 0;
    for (const [q, w = {}] of list) {
      const g = part(q), k = g.p.length / 3, f = typeof w === 'function' ? w : (() => {
        const { x = 0, y = 0, z = 0, a = 0, t = 0, sx = 1, sy = 1, sz = 1 } = w, ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t);
        const r = (u, h, d) => { const e = u * ct - h * st, l = u * st + h * ct; return [e * ca + d * sa, l, -e * sa + d * ca]; };
        return (p, n) => { const e = r(p[0] * sx, p[1] * sy, p[2] * sz); return [[e[0] + x, e[1] + y, e[2] + z], r(n[0] / sx, n[1] / sy, n[2] / sz)]; };
      })();
      for (let j = 0; j < k; j++) { const o = j * 3, [p, n] = f([g.p[o] / 1000, g.p[o + 1] / 1000, g.p[o + 2] / 1000], [g.n[o] / 127, g.n[o + 1] / 127, g.n[o + 2] / 127], [g.c[o], g.c[o + 1], g.c[o + 2]]), l = Math.hypot(...n) || 1; for (let e = 0; e < 3; e++) { P[(vo + j) * 3 + e] = p[e]; N[(vo + j) * 3 + e] = n[e] / l; C[(vo + j) * 3 + e] = g.c[o + e]; } }
      for (let j = 0; j < g.x.length; j++) X[io + j] = g.x[j] + vo; vo += k; io += g.x.length;
    }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(P, 3)); G.setAttribute('normal', new T.BufferAttribute(N, 3)); G.setAttribute('color', new T.BufferAttribute(C, 3, true)); G.setIndex(new T.BufferAttribute(X, 1)); return G;
  }
  // Stückweise gestreckte Achse: tab = [[Maß im Netz, Sollmaß], ...], spiegelgleich um 0
  const pl = (v, tab) => { const u = Math.abs(v); let i = 1; while (i < tab.length - 1 && u > tab[i][0]) i++; const [a, b] = tab[i - 1], [c, d] = tab[i]; return Math.sign(v) * (b + (u - a) * (d - b) / (c - a)); };
  // Rampe: Länge und Kontaktzone auf Sollmaß, die Höhe wandert mit der Schräge mit. k/K = Knick, e/E = Ende am Boden (Netz/Soll), h = Höhe
  const ramp = (tab, k, K, e, E, h, zf) => (p, n) => { const x = pl(p[0], tab), u = Math.abs(p[0]), v = Math.abs(x); return [[x, u >= k ? p[1] * (zf ? .9965 : 1) + h * (E - v) / (E - K) - h * (e - u) / (e - k) : p[1], p[2] * (zf ? zf(p[1]) : 1)], n]; };
  // Ausleger: Pfosten 1,15 m, Schräge von 91 auf 66 cm, Fuß 25 cm je Seite; out = weiter außen
  const wing = (x, out) => (p, n) => [[x + pl(p[0], [[0, 0], [.03, .03], [.33, .25]]), p[1] > .95 ? .95 + (p[1] - .95) * .2 / .429 : p[1], p[2] + Math.sign(p[2]) * out], n];
  const jump = (x, h, bar, out = 0) => [['hurdle_wings', wing(x, out)], ['hurdle_cups', (p, n) => [[x + p[0], h + p[1], p[2] + Math.sign(p[2]) * out], n]], [bar, { x, y: h, sz: 1 + out * 2 / 1.26 }]];
  const TIP = .6 / 1.85;                                       // Wippe: Brett 3,70 m, Oberkante über der Achse 60 cm
  const ring = (p, n) => { const r = Math.hypot(p[1], p[2]), q = (.275 + (r - .29) * .1 / .1917) / r; return [[p[0] * .52, .8 + p[1] * q, p[2] * q], n]; };
  // Weitsprung: 4 Elemente je 15 cm tief auf 1,35 m, vorn 1,20 m und hinten 1,50 m breit; Eckstangen stehen frei daneben
  const long = (p, n, c) => {
    const post = c[2] > c[0] - 40 === c[0] > c[2] - 40 && Math.hypot(Math.abs(p[0]) - .8, Math.abs(p[2]) - (p[0] > 0 ? .9 : .76)) < .2;
    if (post) return [[p[0] - Math.sign(p[0]) * .06, p[1] * 1.015, p[2] + Math.sign(p[2]) * .02], n];
    const i = Math.max(0, Math.min(3, Math.floor((p[0] + .77) / .4))); return [[-.675 + i * .4 + (p[0] + .74 - i * .4) * .15 / .28, p[1] * 1.015, p[2]], n];
  };
  const RECIPE = {
    huerde: () => jump(0, .555, 'bar_red'),
    doppel: () => [...jump(-.23, .405, 'bar_blue'), ...jump(.23, .555, 'bar_blue', .075)],   // hintere Stange 15 cm höher und 15 cm länger
    mauer: () => [['wall_frame', { sz: .925 }], ...[0, 1, 2, 3].map(i => ['wall_top', { z: (.4605 - i * .307) * .925, y: .498, sz: .925 }])],
    reifen: () => [['tyre_frame', (p, n) => [[p[0] * 1.045, p[1] * .97, Math.sign(p[2]) * Math.max(0, Math.abs(p[2]) * .75 - .058)], n]], ['tyre_ring', ring]],
    weit: () => [['long', long]],
    slalom: () => [['weave_base', (p, n) => [[p[0] * .64 / .6 - 3.52, p[1] < .02 ? p[1] * .6 : p[1], p[2]], n]], ...Array.from({ length: 12 }, (_, i) => [i % 2 ? 'pole_b' : 'pole_a', { x: (i - 5.5) * .64 }])],
    steg: () => [['dw', ramp([[0, 0], [1.9, 1.85], [4.844, 4.485], [5.7, 5.3325]], 1.9, 1.85, 5.7, 5.3325, 1.25)]],
    wand: () => [['aframe', ramp([[0, 0], [1.8, 1.2755], [2.7, 2.1]], 0, 0, 2.7, 2.1, 1.7, y => 1.146 - .12 * y)]],
    wippe: () => [['teeter_base'], ['teeter_plank', (p, n) => { const x = pl(p[0], [[0, 0], [1, .95], [1.9, 1.85]]), c = Math.sqrt(1 - TIP * TIP); return [[x * c - p[1] * TIP, .6 + x * TIP + p[1] * c, p[2]], [n[0] * c - n[1] * TIP, n[0] * TIP + n[1] * c, n[2]]]; }]],
  };
  function tunnel(o) {
    const T = window.THREE, curve = new T.CatmullRomCurve3(line(o).map(p => new T.Vector3(p[0], 0, p[1]))), K = 60, S = curve.getSpacedPoints(K), L = curve.getLength(), n = Math.max(3, Math.round(L / .5));
    const at = s => { const k = Math.min(1, Math.max(0, s / L)) * K, i = Math.min(K - 1, k | 0), f = k - i, a = S[i], b = S[i + 1], c = S[Math.max(0, i - 1)], d = S[Math.min(K, i + 2)], u = Math.hypot(d.x - c.x, d.z - c.z) || 1; return [a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, (d.x - c.x) / u, (d.z - c.z) / u]; };
    const list = Array.from({ length: n }, (_, k) => ['tunnel_seg', (p, m) => { const [x, z, dx, dz] = at((k + p[0]) * L / n); return [[x - dz * p[2], p[1] + .31, z + dx * p[2]], [dx * m[0] - dz * m[2], m[1], dz * m[0] + dx * m[2]]]; }]);
    for (const s of [0, L]) { const [x, z, dx, dz] = at(s); list.push(['tunnel_end', { x, z, y: .32, a: -Math.atan2(dz, dx) + (s ? 0 : Math.PI) }]); }
    const h = Math.max(1, Math.ceil(L - .2)); for (let k = 0; k < h; k++) { const s = (k + .5) * L / h;   // eine Befestigung je Meter
      const [x, z, dx, dz] = at(s); list.push(['tunnel_bag', { x, z, a: -Math.atan2(dz, dx) }]); }
    return merge(list);
  }
  function build(o) {
    if (TYPES[o.type].rally) return Rally.build(o);
    const T = window.THREE, g = new T.Group(); mat = mat || new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    g.add(new T.Mesh(o.type === 'tunnel' ? tunnel(o) : cache[o.type] = cache[o.type] || merge(RECIPE[o.type]()), mat)); return g;
  }

  // Nummernschild, das sich immer zur Kamera dreht
  function label(text, color = '#e4002b') {
    const T = window.THREE, c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = color; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill(); x.lineWidth = 10; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff'; const n = text.split('/'), rows = []; while (n.length) rows.push(n.splice(0, 2).join('/'));    // mehrfach gesprungene Geräte: zwei Nummern je Zeile
    const long = Math.max(...rows.map(r => r.length)), fs = Math.min(long > 4 ? 76 : long > 2 ? 100 : 140, 190 / rows.length); x.font = `800 ${fs}px system-ui,Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; rows.forEach((r, i) => x.fillText(r, 128, 134 + (i - (rows.length - 1) / 2) * fs * .95));
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); s.scale.set(.6, .6, 1); s.renderOrder = 10; return s;
  }

  // Bodenmarkierung: Umriss, Mittelkreuz und Pfeil in Laufrichtung
  function footprint(o, color) {
    if (TYPES[o.type].flat) return new window.THREE.Group();
    const T = window.THREE, g = new T.Group(), { L, W } = size(o), m = new T.MeshBasicMaterial({ color, side: T.DoubleSide, transparent: true, opacity: .95 });
    const bar = (x, z, l, w) => { const b = new T.Mesh(new T.PlaneGeometry(l, w), m); b.rotation.x = -Math.PI / 2; b.position.set(x, .012, z); g.add(b); };
    if (o.type === 'tunnel') {
      const c = new T.CatmullRomCurve3(line(o).map(p => new T.Vector3(p[0], .012, p[1])));
      for (const s of [.32, -.32]) { const p = []; for (let i = 0; i <= 40; i++) { const q = c.getPoint(i / 40), t = c.getTangent(i / 40); p.push(new T.Vector3(q.x - t.z * s, .012, q.z + t.x * s)); } g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p), 40, .018, 4), m)); }
    } else { for (const s of [1, -1]) { bar(0, s * W / 2, L, .04); bar(s * L / 2, 0, .04, W); } }
    if (o.type === 'schild') for (const [t, x, z] of Rally.kit(o)) { const k = TYPES[t]; for (const e of [1, -1]) { bar(x, z + e * k.W / 2, k.L, .04); bar(x + e * k.L / 2, z, .04, k.W); } }
    const t = o.group; if (t && t.i) return g;              // Gruppe: ein Pfeil für alle, in der Mitte davor
    const s = new T.Shape(); s.moveTo(.32, 0); s.lineTo(0, .17); s.lineTo(0, -.17); const a = new T.Mesh(new T.ShapeGeometry(s), m); a.rotation.x = -Math.PI / 2;
    const st = o.type === 'tunnel' ? line(o)[0] : t ? [t.along - Math.abs(t.along) - L / 2, t.right] : [-L / 2, 0]; a.position.set(st[0] - .6, .014, st[1]); g.add(a);
    return g;
  }
  window.Models = { TYPES, build, label, footprint, size, line };
})();
