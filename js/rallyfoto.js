/* Leser nur für Fotos. PDF und saubere Bilder liest rallyread.js, das bei Änderungen für Fotos unberührt bleibt */
/* Liest Rally-Pläne: Feld über das Meterraster, Tabelle "Station, Schild", Nummernkreise im Feld, dann Lage und Drehung jedes Schildes.
 * Alles läuft im Browser. Eingabe ist die gerenderte Seite, bei PDFs zusätzlich Text und Bildlagen aus der Datei. */
(function () {
  'use strict';
  const med = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
  function gray(im) { const n = im.width * im.height, d = im.data, g = new Uint8Array(n); for (let i = 0; i < n; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8; return g; }

  // Rasterlinien: dünne Linien, die dunkler sind als beide Nachbarn, in gleichem Abstand. Liefert Lage, Abstand und Anzahl.
  function lines(g, w, h, vert, lo, hi) {
    const n = vert ? w : h, m = vert ? h : w, P = new Float32Array(n), at = vert ? (a, b) => g[b * w + a] : (a, b) => g[a * w + b];
    for (let a = 5; a < n - 5; a++) { let c = 0; for (let b = lo; b < hi; b++) { const v = at(a, b); if (v < 250 && Math.min(at(a - 4, b), at(a + 4, b)) - v > 7 && at(a - 4, b) > 225 && at(a + 4, b) > 225) c++; } P[a] = c; }
    const pk = [], top = Array.from(P).sort((a, b) => b - a)[12] || 1; for (let a = 5; a < n - 5; a++) if (P[a] > top * .3 && P[a] >= P[a - 1] && P[a] > P[a + 1] && P[a] >= Math.max(...P.slice(Math.max(0, a - 4), a + 5))) pk.push(a);
    let best = null; const D = {}; for (let i = 0; i < pk.length; i++) for (let j = i + 1; j < Math.min(pk.length, i + 4); j++) { const d = pk[j] - pk[i]; if (d > w / 90 && d < w / 9) D[d] = (D[d] || 0) + 1; }
    for (const d0 of Object.keys(D).sort((a, b) => D[b] - D[a]).slice(0, 8)) for (const s of pk) {
      let d = +d0, l = [s], miss = 0; for (let p = s; miss < 3;) { const q = p + d * (miss + 1), c = pk.find(k => Math.abs(k - q) < Math.max(2, d * .06)); if (c === undefined) { if (q > n) break; miss++; continue; } p = c; miss = 0; l.push(c); d = (c - s) / Math.round((c - s) / d); }
      const cnt = Math.round((l[l.length - 1] - s) / d), sc = l.length - .7 * (cnt + 1 - l.length); if (!best || sc > best.sc + .01) best = { sc, a: s, b: l[l.length - 1], d, n: cnt };
    }
    return best && best.sc > 6 ? best : null;
  }
  function field(im, g) {
    const w = im.width, h = im.height, X = lines(g, w, h, true, 0, Math.round(h * .8)), Y = X && lines(g, w, h, false, Math.max(0, X.a | 0), Math.min(w, X.b | 0)); if (!X || !Y || X.d / Y.d > 1.7 || X.d / Y.d < .6) return null;   // manche Pläne sind zum Drucken gestaucht
    const q = window.Detect.findFrame(im), snap = (a, b, L, less = 0) => { const n = (b - a) / L.d; return Math.abs(n - Math.round(n)) < .25 && Math.round(n) >= L.n - less && Math.round(n) <= L.n + 3 ? [a, b, Math.round(n)] : null; };
    // sonst vom Raster aus höchstens drei Felder nach außen bis zum durchgezogenen Rand
    const solid = (v, vert) => { const [p, e] = vert ? [Y.a, Y.b] : [X.a, X.b]; let c = 0, n = 0; for (let t = p; t < e; t += 3) { n++; if (g[vert ? Math.round(t) * w + v : v * w + Math.round(t)] < 215) c++; } return c > n * .8; };
    // farbiger dicker Rand (die letzten Kästchen sind manchmal höher als die übrigen)
    const band = (o, s, d, vert) => { const [p, e] = vert ? [Y.a, Y.b] : [X.a, X.b], N = vert ? w : h, D = im.data; let run = 0; for (let k = Math.round(d * .4); k < d * 3.6; k++) { const v = Math.round(o + s * k); if (v < 1 || v > N - 2) break; let c = 0, n = 0; for (let t = p; t < e; t += 5) { const i = (vert ? Math.round(t) * w + v : v * w + Math.round(t)) * 4; n++; if (D[i + 1] - D[i] > 40 && D[i + 1] - D[i + 2] > 30) c++; } if (c > n * .85) { if (++run === 4) return v - s * 2; } else run = 0; } return null; };
    const grow = (L, vert) => { const N = vert ? w : h, end = (o, s) => { let hit = band(o, s, L.d, vert); for (let k = 0; k < 4; k++) for (let e = -Math.round(L.d * .2); e <= L.d * .2; e++) { const v = Math.round(o + s * (k * L.d + e)); if (hit === null && v > 1 && v < N - 1 && solid(v, vert)) hit = v; } return hit === null ? o : hit; }, a = end(L.a, -1), b = end(L.b, 1); return [a, b, Math.round((b - a) / L.d)]; };
    // Liegt zwischen der letzten Rasterlinie und dem gefundenen Rahmen schon ein durchgezogener Rand, ist der Rahmen erst eine Zeile der Tabelle
    const near = (s, L, vert) => { if (!s) return s; const g = grow(L, vert), a = g[0] < L.a - L.d * .5 && g[0] > s[0] + L.d * .5, b = g[1] > L.b + L.d * .5 && g[1] < s[1] - L.d * .5; if (!a && !b) return s; const u = a ? g[0] : s[0], v = b ? g[1] : s[1]; return [u, v, Math.round((v - u) / L.d)]; };
    const fx = near(q && snap((q[0][0] + q[3][0]) / 2, (q[1][0] + q[2][0]) / 2, X), X, true), x = fx || grow(X, true), y = near(q && snap((q[0][1] + q[1][1]) / 2, (q[2][1] + q[3][1]) / 2, Y, fx ? 4 : 0), Y, false) || grow(Y, false);
    return { x0: x[0], x1: x[1], y0: y[0], y1: y[1], w: x[2], h: y[2], framed: !!q };
  }

  /* ---------- Tabelle ---------- */
  const key = (c, fci) => { const m = /^0*(\d{1,3})\s*([a-e])?$/i.exec(c); if (!m) return null; const n = m[1].padStart(3, '0'), k = fci ? 'F' + n : (n < 100 ? 'B-' : n[0] + '-') + n; return Rally.SIGNS[k] ? { code: k, add: m[2] && m[2].toLowerCase() } : null; };
  function tableText(text, f) {
    const all = text.map(t => t.s).join(' '), fci = /FCI/i.test(all), T = text.filter(t => (t.y > f.y1 - 4 || t.x > f.x1 - 4 || t.x < f.x0 - 20) && Math.abs(t.r) < .1), out = {};
    for (const a of T) { const n = /^(\d{1,2})$/.exec(a.s.trim()); if (!n || +n[1] < 1 || +n[1] > 30) continue; const r = T.filter(b => b !== a && Math.abs(b.y - a.y) < a.h * .7 && b.x > a.x + 2 && b.x < a.x + f.w * .11 * (f.x1 - f.x0) / f.w).sort((p, q) => p.x - q.x)[0], k = r && (key(r.s.trim(), fci) || key(r.s.trim().split(/\s/)[0], fci)); if (k && !out[n[1]]) { out[n[1]] = k; if (/^0\d\d/.test(r.s.trim())) k.pad = true; if (k.code === '1-116' && T.some(b => /doppelkehrt/i.test(b.s) && Math.abs(b.y - r.y) < a.h * .7 && b.x >= r.x && b.x < r.x + f.w * .2 * (f.x1 - f.x0) / f.w)) k.old = 'B-036'; } }
    const c = /Klasse:?\s*([B123S])\b/i.exec(all); return { fci, klasse: fci ? 'F' : c ? c[1].toUpperCase() : null, map: out };
  }
  /* ---------- Schilder suchen ---------- */
  // Text Zeichen für Zeichen; die 1 selbst gezeichnet, denn je nach Gerät hat sie in der Ersatzschrift einen Fuß
  function put(x, t, left, base, cap, bold, arial) {
    for (const c of t) { const w = x.measureText(c).width; if (c === '1' && arial) { const b = cap * (bold ? .2 : .125), r = left + w * (bold ? .66 : .62), f = cap * (bold ? .2 : .23); x.beginPath(); x.moveTo(r, base); x.lineTo(r - b, base); x.lineTo(r - b, base - cap * .75); x.lineTo(r - b - f, base - cap * .6); x.lineTo(r - b - f, base - cap * .77); x.lineTo(r - b * .8, base - cap); x.lineTo(r, base - cap); x.fill(); } else x.fillText(c, left, base); left += w; }
  }
  const TX = new Map();
  function word(t, font) {                                    // Text als Punktmuster, Ziffernhöhe 10, Mittelpunkt 0
    const k = t + font; if (TX.has(k)) return TX.get(k); const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), S = 6; x.font = font.replace('$', 140); const m = x.measureText('0'), H = m.actualBoundingBoxAscent, px = 140 * 10 * S / H;
    x.font = font.replace('$', px); const w = x.measureText(t).width / S; c.width = Math.ceil((w + 5) * S); c.height = 15 * S; x.fillStyle = '#fff'; x.font = font.replace('$', px); put(x, t, c.width / 2 - w * S / 2, 12.5 * S, 10 * S, /bold/.test(font), /Arial/.test(font));
    const a = x.getImageData(0, 0, c.width, c.height).data, W = Math.floor(c.width / S), P = []; let s = 0; for (let j = 0; j < 15; j++) for (let i = 0; i < W; i++) { let v = 0; for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) v += a[((j * S + q) * c.width + i * S + p) * 4 + 3]; P.push([i + .5 - c.width / S / 2, j + .5 - 7.5, v]); s += v; }
    s /= P.length; let e = 0; for (const p of P) { p[2] -= s; e += p[2] * p[2]; } e = Math.sqrt(e); for (const p of P) p[2] /= e; const r = { P, w, A: Float32Array.from(P.flat()) }; TX.set(k, r); return r;
  }
  const Kern = window.Kern || { on: false, ready: () => {} }, spot10 = (...a) => Kern.on ? Kern.net(Digits.spot.Q, ...a) : Digits.spot(...a), ring30 = (...a) => Kern.on ? Kern.net(Digits.ring.Q, ...a) : Digits.ring(...a);
  function seek(map, W, H, T, z, a, x, y) {
    const c = Math.cos(a) * z, s = Math.sin(a) * z, A = T.A, L = A.length; let q = 0, m = 0, e = 0; x += .5; y += .5;
    if (T.R === undefined) { let r = 0; for (let k = 0; k < L; k += 3) r = Math.max(r, Math.hypot(A[k], A[k + 1])); T.R = r; }
    if (Kern.on) return Kern.seek(map, W, H, T, z, a, x, y); const r = T.R * z + 1; if (x - r >= 0 && y - r >= 0 && x + r < W && y + r < H) for (let k = 0; k < L; k += 3) { const u = A[k], v = A[k + 1], g = map[(y + u * s + v * c | 0) * W + (x + u * c - v * s | 0)]; if (g !== 0) { q += A[k + 2] * g; m += g; e += g * g; } }      // ganz im Bild: ohne Randprüfung
    else for (let k = 0; k < L; k += 3) { const u = A[k], v = A[k + 1], i = x + u * c - v * s | 0, j = y + u * s + v * c | 0; if (i < 0 || j < 0 || i >= W || j >= H) continue; const g = map[j * W + i]; if (g) { q += A[k + 2] * g; m += g; e += g * g; } }
    const n = L / 3; e -= m * m / n; return e < n * 150 ? 0 : q / Math.sqrt(e);
  }
  // Die Schildnummern sind einfarbig: auf VDH-Plänen dunkelblau (Pfeile reinblau), auf FCI-Plänen reinblau (Zeichnungen dunkelblau)
  let BLUR = 0, FAINT = false, BRIGHT = false, PADDED = false;      // Schildnummern in hellem Blau, mit führender Null
  function codeInk(im, pure) { const n = im.width * im.height, d = im.data, o = new Float32Array(n); for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], v = b - (r + g) / 2, al = (255 - (r + g) / 2) / 255; if (v < 14) continue; const cb = 255 - (255 - b) / al; o[i] = Math.min(150, pure ? v * .75 : v) * Math.max(0, Math.min(1, pure ? (cb - 160) / 22 : BRIGHT ? 1 : (222 - cb) / 25)); } return o; }
  // Lange gerade Striche (Laufpfeile) aus der Ziffernkarte nehmen, sonst verschmelzen sie mit einer Schildnummer daneben
  function unline(map, W, H) {
    const out = map.slice(), D = Array.from({ length: 24 }, (_, k) => [Math.cos(k * Math.PI / 24), Math.sin(k * Math.PI / 24)]);
    const far = (x, y, c, s) => { let n = 0; for (let q = 1; q < 34; q++) { const u = Math.round(x + c * q), v = Math.round(y + s * q); if (u < 0 || v < 0 || u >= W || v >= H || map[v * W + u] < 30) break; n = q; } return n; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y * W + x] >= 12) for (const [c, s] of D) if (far(x, y, c, s) + far(x, y, -c, -s) > 32) { out[y * W + x] = 0; break; }
    return out;
  }
  function clusters(map, W, H) {
    const R = 2, M = new Uint8Array(W * H), out = []; for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (map[y * W + x] > 30) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) M[(y + j) * W + x + i] = 1;
    const st = new Int32Array(W * H); for (let k = 0; k < M.length; k++) { if (M[k] !== 1) continue; let n = 0; st[n++] = k; M[k] = 2; let sx = 0, sy = 0, sw = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0, v = map[q]; sx += x * v; sy += y * v; sw += v; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const p of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (p > 0 && p < M.length && M[p] === 1) { M[p] = 2; st[n++] = p; } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (Math.max(w, h) < 9 || sw < 1100 || Math.min(w, h) > 64 || Math.max(w, h) > 130) continue; out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, big: Math.hypot(w, h) > 38, ink: sw }); }
    return out;
  }
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function read(map, W, H, c, text) {                          // die vier besten Lagen eines Textes an einer Stelle
    const L = [], sx = c.big ? c.w / 2 : 2.5, sy = c.big ? c.h / 2 : 2.5;
    // große Anhäufung: nur dort suchen, wo um die Mitte herum genug Farbe liegt
    if (c.big && !c.spots) { c.spots = []; const l = []; for (let dy = -sy; dy <= sy; dy += 2.5) for (let dx = -sx; dx <= sx; dx += 2.5) { let s = 0; for (let j = -6; j <= 6; j += 2) for (let i = -6; i <= 6; i += 2) { const u = c.x + dx + i | 0, v = c.y + dy + j | 0; if (u >= 0 && v >= 0 && u < W && v < H) s += map[v * W + u]; } l.push([dx, dy, s]); } const m = Math.max(...l.map(q => q[2])); c.spots = l.filter(q => q[2] > m * .4); }
    const spots = c.big ? c.spots : [[-2.5, -2.5], [0, -2.5], [2.5, -2.5], [-2.5, 0], [0, 0], [2.5, 0], [-2.5, 2.5], [0, 2.5], [2.5, 2.5]];
    for (const font of FONTS) { const T = BLUR ? soft(text, font, BLUR) : word(text, font), half = T.half || (T.half = { A: Float32Array.from(T.P.filter((_, i) => i % 2).flat()) }); for (const h of [8.3, 10.4]) for (let a = 0; a < 24; a++) for (const [dx, dy] of spots) { const v = seek(map, W, H, half, h / 10, a * Math.PI / 12, c.x + dx, c.y + dy); if (v > (c.big ? .25 : .12)) L.push({ v, x: c.x + dx, y: c.y + dy, h, a: a * Math.PI / 12, T }); } }
    L.sort((p, q) => q.v - p.v); const top = []; for (const l of L) { if (top.some(t => turn(t.a, l.a) < .5 && Math.hypot(t.x - l.x, t.y - l.y) < 9)) continue; top.push(l); if (top.length > 3) break; }
    return top.filter(l => l.v > Math.max(.2, top[0].v * .7)).map(b => { b.v = seek(map, W, H, b.T, b.h / 10, b.a, b.x, b.y); for (const [d, da, dh] of [[1.2, .1, .8], [.5, .04, .3]]) for (let go = 0; go < 3; go++) { let t = b; for (const dx of [-d, 0, d]) for (const dy of [-d, 0, d]) for (const e of [-da, 0, da]) for (const g of [-dh, 0, dh]) { const v = seek(map, W, H, b.T, (b.h + g) / 10, b.a + e, b.x + dx, b.y + dy); if (v > t.v) t = { v, x: b.x + dx, y: b.y + dy, h: b.h + g, a: b.a + e, T: b.T }; } if (t === b) break; b = t; } return b; });
  }
  // Tabelle und Feld gemeinsam: an der gefundenen Stelle alle Kandidaten einer Station mit geeichter Schrift vergleichen
  function judge(G, k2, found, alts, own, g, wh) {
    const W = G.width, H = G.height, m = new Float32Array(W * H), D = G.data; for (let i = 0; i < m.length; i++) m[i] = Math.max(0, Math.min(150, 200 - D[i * 4]));
    let sq = 1; const at = (r, t, S, n, d, x = r.x * k2, y = r.y * k2, da = [0]) => { const T = soft(t, S[0], S[2], sq), z = r.h * k2 / 10 * S[1]; let b = { v: 0 }; for (const e of da) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const v = seek(m, W, H, T, z, r.a + e, x + i * d * z, y + j * d * z); if (v > b.v) b = { v, x: x + i * d * z, y: y + j * d * z, a: r.a + e }; } return b; };
    const L = Object.entries(found).filter(([n, r]) => alts[n - 1] && alts[n - 1].length > 1 && r.s > .3); if (L.length < 3) return; let S = null, bv = -1;
    for (const f of FONTS) for (const z of [.86, .93, 1, 1.07]) for (const q of [.5, .9, 1.4]) { const v = med(L.map(([n, r]) => at(r, r.t0, [f, z, q], 1, .8).v)); if (v > bv) { bv = v; S = [f, z, q]; } } 
    const rate = (n, r) => { const c = alts[n - 1].map(o => { const a = at(r, o.t, S, 3, .8, undefined, undefined, [-.08, 0, .08]), b = at({ ...r, a: a.a || r.a }, o.t, S, 2, .3, a.x, a.y, [-.04, 0, .04]); return { o, ...(b.v > a.v ? b : a.v ? a : r), v: Math.max(a.v, b.v) }; }), top = Math.max(...c.map(q => q.v)), w = Math.max(0, Math.min(1, (top - .45) / .3)) * 1.5; for (const q of c) q.t = w * (q.v - top) - q.o.p / 1.5; c.sort((a, b) => b.t - a.t); const b = c[0]; return { ...r, x: b.x / k2, y: b.y / k2, a: b.a, k: b.o.k, t0: b.o.t, fit: b.v, unsure: b.v < .84 || c.length > 1 && b.t - c[1].t < .03 }; };
    for (const [n, r] of L) found[n] = rate(n, r);
    // Passt die Nummer an der Fundstelle nicht richtig, hat sie den Platz eines Nachbarn erwischt: rund um den eigenen Stationskreis noch einmal genau suchen
    const P = window.Detect.PPM, h = med(L.map(([, r]) => r.h)), low = alts.map((l, i) => i + 1).filter(n => alts[n - 1] && !(found[n] && found[n].fit > .83)), good = Object.entries(found).filter(([n, r]) => r.fit > .83).map(([, r]) => r), O = [];
    if (low.length > alts.length * .5) { for (const n of low) if (found[n]) found[n].unsure = true; return; }
    const set = {}, z = h * k2 / 10 * S[1], away = (q, l, d) => l.every(o => Math.hypot(q.x - o.x, q.y - o.y) > h * d);
    const scan = (n, cx, cy, RR) => { const st = RR > W / 2 ? 5 : 3;      // alle Lagen im Umkreis, beste zehn Stellen genau bewerten
      const T = [...new Set(alts[n - 1].filter(a => !a.late).map(a => a.t))].map(t => { const q = soft(t, S[0], S[2], sq); return q.half || (q.half = { A: Float32Array.from(q.P.filter((_, i) => i % 2).flat()) }); }), l = [], done = good.concat(Object.values(set)); for (let Y = Math.max(3, cy - RR); Y <= Math.min(H - 4, cy + RR); Y += st) for (let X = Math.max(3, cx - RR); X <= Math.min(W - 4, cx + RR); X += st) {
        let ink = 0; for (let j = -8; j <= 8; j += 4) for (let i = -8; i <= 8; i += 4) { const u = X + i | 0, v = Y + j | 0; if (u >= 0 && v >= 0 && u < W && v < H && m[v * W + u] > 60) ink++; } if (ink < 5 || !away({ x: X / k2, y: Y / k2 }, done, 1.1)) continue;
        for (let a = 0; a < 24; a++) for (const t of T) { const v = seek(m, W, H, t, z, a * Math.PI / 12, X, Y); if (v > .3) l.push({ x: X / k2, y: Y / k2, a: a * Math.PI / 12, h, v, s: v, d: v }); } }
      l.sort((a, b) => b.v - a.v); const top = []; for (const q of l) { if (top.some(t => Math.hypot(t.x - q.x, t.y - q.y) < h * .5 && turn(t.a, q.a) < .4)) continue; top.push(q); if (top.length > 17) break; }
      return top.map(q => { const r = rate(n, q); r.u = under(g, wh[0], wh[1], r); return r; });
    }, best = (n, r) => r.fit + .12 * r.u - alts[n - 1].find(a => a.k === r.k).p * .7, take = () => { O.sort((a, b) => b.t - a.t); for (const o of O) if (!set[o.n] && away(o.r, Object.values(set), 1.1)) set[o.n] = o.r; O.length = 0; };
    for (const n of low) { const o = own[n - 1]; if (o && o.v > .7) for (const r of scan(n, o.x * k2, o.y * k2, 2.4 * P * k2)) if (r.fit > .8) O.push({ n, r, t: best(n, r) - .02 * Math.hypot(r.x - o.x, r.y - o.y) / P }); } take();
    // Kreis nicht gefunden (etwa halb auf dem Feldrand): auf den noch freien Schildern im ganzen Feld suchen, zuletzt halb verdeckte direkt neben einer Nachbarstation
    for (const [min, far] of [[.72, 99], [.6, 2.6]]) { for (sq of far < 9 ? [1, .76] : [1]) for (const n of low) if (!set[n]) { const l = [n - 1, n + 1].map(k => set[k] || found[k] && found[k].fit > .83 && found[k]).filter(Boolean), c = far < 9 ? l : [{ x: W / 2 / k2, y: H / 2 / k2 }]; for (const q of c) for (const r of scan(n, q.x * k2, q.y * k2, far < 9 ? far * P * k2 : W)) if (r.fit > min) O.push({ n, r: { ...r, unsure: r.unsure || r.fit < .8 }, t: best(n, r) - Math.min(.15, l.reduce((s, q) => s + Math.max(0, Math.hypot(q.x - r.x, q.y - r.y) / P - 3), 0) / (l.length || 1) * .02) }); } take(); } sq = 1;
    for (const n of low) if (set[n]) found[n] = { ...set[n], s: set[n].fit, v: set[n].fit, t: set[n].fit, d: set[n].fit }; else if (found[n]) { found[n].unsure = true; if (Object.values(set).some(r => Math.hypot(r.x - found[n].x, r.y - found[n].y) < h)) delete found[n]; }
    // Zusatzbuchstabe in der Tabelle unklar: das Zusatzschild daneben im Feld lesen
    for (const [n, r] of Object.entries(found)) { const l = r.k && r.k.add && alts[n - 1] && alts[n - 1].filter(a => a.k.code === r.k.code && a.k.add); if (!l || l.length < 2) continue; let b = null; const RR = 2.6 * P * k2, X = r.x * k2, Y = r.y * k2, z = r.h * k2 / 10 * S[1]; for (const o of l) for (let y = -RR; y <= RR; y += 4) for (let x = -RR; x <= RR; x += 4) { if (Math.hypot(x, y) > RR || Math.hypot(x, y) < h * k2 || m[Math.min(H - 1, Math.max(0, Y + y | 0)) * W + Math.min(W - 1, Math.max(0, X + x | 0))] < 20) continue; for (let e = -1; e <= 1; e++) { const v = seek(m, W, H, soft('Z' + o.k.add, S[0], S[2]), z, r.a + e * .15, X + x, Y + y); const t = v - o.p; if (!b || t > b.t) b = { v, t, k: o.k }; } } if (b && b.v > .62) r.k = b.k; }
  }
  // Zweiter Blick in doppelter Auflösung: jede Ziffer einzeln, damit 408 und 409 oder 121 und 421 nicht verwechselt werden
  function digits(map, W, H, r, text, font) {
    const n = text.length, z = r.h / 10, c = Math.cos(r.a), s = Math.sin(r.a), adv = word(text, font).w / n; let sum = 0, low = 1;
    for (let i = 0; i < n; i++) { const T = BLUR ? soft(text[i], font, BLUR) : word(text[i], font), u0 = (i - (n - 1) / 2) * adv; let b = -1; for (let du = -2; du <= 2; du += .5) for (let dv = -1; dv <= 1; dv += .5) { const u = (u0 + du) * z, v = dv * z, q = seek(map, W, H, T, z, r.a, r.x + u * c - v * s, r.y + u * s + v * c); if (q > b) b = q; } sum += b; low = Math.min(low, b); }
    return sum / n * .6 + low * .4;
  }
  // Wo liegt das Schildbild zur Nummer? VDH-Pläne: darunter. FCI-Pläne: darüber. Trennt 01 von einer auf dem Kopf stehenden 10
  function under(g, W, H, r) { const c = Math.cos(r.a), s = Math.sin(r.a); let a = 0, b = 0; for (let v = r.h * .9; v < 34; v += 2) for (let u = -14; u <= 14; u += 2) for (const q of [-v, v]) { const x = Math.round(r.x + u * c - q * s), y = Math.round(r.y + u * s + q * c), k = x < 0 || y < 0 || x >= W || y >= H ? 0 : Math.max(0, 235 - g[y * W + x]); if (q > 0) b += k; else a += k; } return (b - a) / (a + b + 1500); }
  // FCI-Pläne: die Nummer steht dicht über dem unteren Rand des Schildkastens
  function edge(g, W, H, r) { const c = Math.cos(r.a), s = Math.sin(r.a), row = v => { let t = 0; for (let u = -20; u <= 20; u++) { const x = Math.round(r.x + u * c - v * s), y = Math.round(r.y + u * s + v * c); t += x < 0 || y < 0 || x >= W || y >= H ? 0 : Math.min(120, 255 - g[y * W + x]); } return t / 41 / 120; }; let a = 0, b = 0; for (let v = r.h * .62; v < r.h * 1.4; v += .7) { a = Math.max(a, row(-v)); b = Math.max(b, row(v)); } return b - a; }
  // Schildmitte zur Lage der Nummer
  const mid = (r, pure) => { const up = pure ? 18 : r.u < -.25 ? 13 : -13; return { x: r.x + Math.sin(r.a) * up, y: r.y - Math.cos(r.a) * up }; };
  // Stationskreise: dünner Ring, innen und außen hell. Darin steht die Stationsnummer immer aufrecht
  // Im PDF sind Stationsnummern schwarz auf weiß. Bunte Striche (Pfeile, Rahmen) und die blauen Schildnummern zählen dort nicht als Ziffern
  function black(im) { const g = gray(im), D = im.data; for (let i = 0; i < g.length; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; if (Math.max(a, b, c) - Math.min(a, b, c) > 45) g[i] = 255; } return g; }
  function rings(F, g, W, H, need = 17, wide = 1) {
    const D = F.data, sat = c => { let t = 0; for (const [a, b] of C) { let v = 0, w = 255; for (const r of [c.r, c.r + .6]) { const i = (Math.round(c.y + b * r) * W + Math.round(c.x + a * r * (c.e || 1))) * 4, q = Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2]); v = Math.max(v, q); } t += v; } return t / N; };
    const N = 24, C = Array.from({ length: N }, (_, k) => { const a = (k * 7 % N) / N * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; }), all = [];
    for (const e of Math.abs(wide - 1) > .25 ? [1, (1 + wide) / 2, wide] : Math.abs(wide - 1) > .1 ? [1, wide] : [1]) for (let r = 5.5; r < 10.5; r += .5) { const O = q => Int32Array.from(C, ([c, s]) => Math.round(s * q) * W + Math.round(c * q * e)), A = O(r), B = O(r + .6), E = O(r + 3); const fast = Kern.on && Kern.rings(g, W, H, Int32Array.from([...A, ...B, ...E]), N, need); if (fast) { for (let i = 0; i < fast.length; i += 3) all.push({ x: fast[i] % W, y: fast[i] / W | 0, r, e, s: fast[i + 1] * 20 + fast[i + 2] / N }); continue; } for (let y = 13; y < H - 13; y++) for (let x = 13; x < W - 13; x++) { let ok = 0, sum = 0; const o = y * W + x; for (let k = 0; k < N; k++) { const p = g[o + A[k]], q = g[o + B[k]], d = g[o + E[k]] - (p < q ? p : q); if (d > 14) { ok++; sum += Math.min(d, 90); } if (k - ok > 24 - need) break; } if (ok >= need) all.push({ x, y, r, e, s: ok * 20 + sum / N }); } }
    all.sort((a, b) => b.s - a.s); const K = need < 17 && black(F), text = c => { let n = 0, k = 0, u = 0, sx = 0, sy = 0; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { if (i * i + j * j > 36 || Math.hypot(i, j) > c.r - 1) continue; const z = (c.y + j) * W + c.x + i; k++; if (K[z] < 175) { n++; sx += i; sy += j; if (Math.abs(i) < 5 && Math.abs(j) < 4) u++; } } return n > k * .05 && n < k * .6 && u > n * .7 && Math.abs(sx) < n * 1.7 && Math.abs(sy) < n * 1.7; };
    const out = []; for (const c of all) { if (out.length > (K ? 220 : 140)) break; if ((!K || text(c)) && !out.some(o => Math.hypot(o.x - c.x, o.y - c.y) < (K ? 2.9 : 9)) && sat(c) < 60) out.push(c); } return out;
  }
  function numbers(g, W, H, rs, max, rough) {      // rough: nur grob, zum Aussortieren
    const m = new Float32Array(g.length); for (let i = 0; i < g.length; i++) m[i] = Math.max(0, 215 - g[i]);
    const font = 'normal $px Ziffern A,Arial,Helvetica,sans-serif', sc = rs.map(c => { const l = [0], RR = (c.r - 1.2) ** 2; for (let n = 1; n <= max; n++) { const T = word(String(n), font), D = T.D || (T.D = Float64Array.from(T.P.flat())), DL = D.length; let b = 0; for (const z of rough ? [.78] : [.68, .78, .9]) for (let dy = -1.5; dy <= 1.5; dy += rough ? 1.5 : .75) for (let dx = -1.5; dx <= 1.5; dx += rough ? 1.5 : .75) { let q = 0, a = 0, e = 0, k = 0, ta = 0, te = 0; for (let i = 0; i < DL; i += 3) { const u = D[i], v = D[i + 1], t = D[i + 2], U = u * z, V = v * z; if (U * U + V * V > RR) continue; const w = m[Math.floor(c.y + V + dy + .5) * W + Math.floor(c.x + U + dx + .5)]; q += t * w; a += w; e += w * w; ta += t; te += t * t; k++; } e -= a * a / k; te -= ta * ta / k; if (e > k * 200) b = Math.max(b, (q - ta * a / k) / Math.sqrt(e * te)); } l.push(b); } return l; });
    return sc;
  }
  // Jede Nummer der Tabelle bekommt genau eine Fundstelle, jede Fundstelle höchstens eine Nummer
  function locate(F, G, list, pure, near, alts = []) {      // alts: je Station weitere mögliche Nummern mit Abzug
    const W = F.width, H = F.height, P = window.Detect.PPM, k2 = G.width / W, raw = codeInk(F, pure), map = unline(raw, W, H), fine = codeInk(G, pure), whole = clusters(raw, W, H), cs = whole.concat(clusters(map, W, H).filter(c => c.ink > 2500 && !whole.some(o => Math.abs(o.x - c.x) < (o.w + c.w) / 2 && Math.abs(o.y - c.y) < (o.h + c.h) / 2)).map(c => ({ ...c, cut: true }))), g = gray(F), T = list, N = T.length, aux = T.map(t => t[0] === 'Z'), U = [...new Set(T.concat(...alts.map(l => (l || []).filter(o => !o.late).map(o => o.t))))];
    const spots = []; cs.forEach((c, i) => { for (let k = Math.max(1, Math.round(Math.hypot(c.w, c.h) / 34 + .38)); k > 0; k--) spots.push(i); });
    const want = (t, c) => T.some((q, i) => { const l = alts[i]; if (!l) return q === t; if (!l.some(o => o.t === t)) return false; const o = near && near.own && near.own[i]; return !o || o.v < .6 || Math.hypot(o.x - c.x, o.y - c.y) < P * 3.4 + Math.hypot(c.w, c.h) / 2; }), QU = U.map(t => cs.map(c => alts.length && !want(t, c) ? [] : read(c.cut ? map : raw, W, H, c, t))), h = med(QU.flatMap(r => { const b = r.flat().reduce((p, q) => q.v > p.v ? q : p, { v: -1 }); return b.v > .6 ? [b.h] : []; }).concat(10));
    if (!near) return { h };      // nur die Schriftgröße war gefragt
    QU.forEach((l, i) => l.forEach(o => o.forEach(r => {
      const at = { x: r.x * k2, y: r.y * k2, h: r.h * k2, a: r.a }; r.d = r.v < .4 ? r.v * .8 : Math.max(...FONTS.map(f => digits(fine, G.width, G.height, at, U[i], f)));
      r.s = r.v * .4 + r.d * .6 - Math.min(.3, Math.abs(r.h / h - 1) * .6) + (pure ? -.12 : U[i].length > 2 ? .04 : .12) * (r.u = under(g, W, H, r)) + (pure ? .2 * edge(g, W, H, r) : 0);
    })));
    // „23“ steht auch in „123“: eine zweistellige Nummer zählt weniger, wenn links direkt noch eine Ziffer anschließt
    if (!pure) QU.forEach((l, i) => { if (U[i].length !== 2 || U[i][0] === 'Z') return; const adv = word(U[i], FONTS[0]).w / 2; l.forEach(o => o.forEach(r => { if (r.v < .3) return; const z = r.h / 10, c = Math.cos(r.a), s = Math.sin(r.a), ink = k => { let q = 0; for (let v = -4; v <= 4; v++) for (let u = -adv * .42; u <= adv * .42; u += .6) { const x = Math.round(r.x + (k * adv + u) * z * c - v * z * s), y = Math.round(r.y + (k * adv + u) * z * s + v * z * c); if (x >= 0 && y >= 0 && x < W && y < H) q += raw[y * W + x]; } return q; }; const own = (ink(-.5) + ink(.5)) / 2; r.more = ink(-1.5) / (own + 1); if (r.more > .3) r.s -= .3; })); });
    // Jede Station sucht ihr eigenes Schild nah an ihrem Nummernkreis, auch wenn dasselbe Schild im Plan zweimal vorkommt
    const lift = (n, s) => n * .6 * (n > 0 ? Math.max(0, Math.min(1, (s - .12) / .28)) : 1);      // Nähe hilft nur, wo auch etwas Passendes steht
    const R = T.map((t, i) => cs.map((_, j) => (alts[i] ? alts[i].filter(o => !o.late) : [{ t, p: 0 }]).flatMap(a => QU[U.indexOf(a.t)][j].map(r => ({ ...r, k: a.k, t0: a.t, t: r.s - a.p + (aux[i] ? 0 : lift(near(i + 1, mid(r, pure)), r.s)) }))).reduce((p, q) => q.t > p.t ? q : p, { s: 0, t: 0, v: 0, x: 0, y: 0, h, a: 0 })));
    // Jede Nummer der Tabelle bekommt höchstens eine Fundstelle und umgekehrt
    const none = i => aux[i] ? .42 : .9, cols = Math.max(N, spots.length) + N, M = T.map((_, i) => Array.from({ length: cols }, (_, j) => j >= spots.length ? none(i) : 1 - R[i][spots[j]].t)); while (M.length < cols) M.push(new Array(cols).fill(0));
    const as = window.Detect.hungarian(M).slice(0, N).map(j => j < spots.length ? j : -1);
    // Aufeinanderfolgende Stationen stehen nah beieinander: letzte Verwechslungen durch Umstecken auflösen
    // Berühren sich zwei Kreise fast, stehen ihre Schilder in derselben Reihenfolge
    const duo = T.map((_, i) => { const a = near.own && near.own[i], b = near.own && near.own[i + 1]; if (aux[i] || aux[i + 1] || !a || !b || a.v < .6 || b.v < .6) return null; const d = Math.hypot(b.x - a.x, b.y - a.y); return d > 3 && d < P * 1.6 ? [(b.x - a.x) / d, (b.y - a.y) / d] : null; }), turned = () => { let e = 0; duo.forEach((q, i) => { if (!q || as[i] < 0 || as[i + 1] < 0) return; const a = R[i][spots[as[i]]], b = R[i + 1][spots[as[i + 1]]], x = b.x - a.x, y = b.y - a.y; if (Math.hypot(x, y) < P * 3.5 && x * q[0] + y * q[1] < -P * .4) e += .3; }); return e; };
    const seq = T.map((t, i) => i).filter(i => !aux[i]), way = () => { let e = 0, l = null; for (const i of seq) { if (as[i] < 0) { l = null; continue; } const c = R[i][spots[as[i]]]; if (l) e += Math.min(.3, Math.max(0, Math.hypot(c.x - l.x, c.y - l.y) / P - 6) * .012); l = c; } return e; };
    const cost = () => as.reduce((t, j, i) => t + (j < 0 ? none(i) + .3 : 1 - R[i][spots[j]].t), 0) + way() + turned(); let cur = cost();
    for (let go = 0, on = true; on && go < 12; go++) { on = false; for (let i = 0; i < N; i++) for (let j = -1; j < spots.length; j++) { const old = as[i]; if (j === old) continue; const k = j < 0 ? -1 : as.indexOf(j), free = k < 0 ? [null] : [old, -1, ...spots.map((_, q) => q).filter(q => !as.includes(q))]; for (const q of free) { const o = as[i]; as[i] = j; if (k >= 0) as[k] = q; const e = cost(); if (e < cur - 1e-6) { cur = e; on = true; break; } as[i] = o; if (k >= 0) as[k] = j; } } }
    const out = {}; T.forEach((t, i) => { const r = as[i] >= 0 ? R[i][spots[as[i]]] : null; if (r && r.t > (aux[i] ? .5 : .2)) out[aux[i] ? t + i : i + 1] = r; }); if (alts.length) judge(G, k2, out, alts, near.own || [], g, [W, H]);
    return { found: out, h };
  }
  /* Foto: Schildnummern über den Rotkanal suchen. Gelbe und rote Schildbilder sind darin hell, nur die dunklen Ziffern bleiben.
   * Jede Station der Tabelle sucht ihre Nummer im Umkreis ihres Kreises, jede Stelle zählt nur einmal */
  const redInk = im => { const n = im.width * im.height, d = im.data, o = new Float32Array(n); for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; o[i] = Math.max(0, Math.min(150, 190 - r)) * Math.max(0, Math.min(1, (215 - b) / 40)) * Math.max(0, Math.min(1, (135 - Math.max(g, b)) / 40 + 1)); } return o; };
  // Zahl im Stationskreis auf einem Foto lesen und falsche Kreise aussortieren
  function ringNumbers(G, rs, g = gray(G)) {
    const W = G.width, H = G.height, m = new Float32Array(g.length); for (let i = 0; i < g.length; i++) m[i] = Math.max(0, Math.min(150, 250 - g[i])); const r = [], c = [];
    const look = (o, D) => { const l = []; for (const R of [11.5, 13, 14.5]) for (const i of D) for (const j of D) if (D.length > 3 || !i || !j) l.push(ring30(m, W, H, o.x * 2 + .5 + i, o.y * 2 + .5 + j, R, 0)); l.sort((a, b) => a[0] - b[0]); return { none: l[2][0], z: Array.from({ length: 31 }, (_, k) => k ? (l[0][k] + l[1][k] + l[2][k]) / 3 : 0) }; };
    for (const o of rs) { let l = look(o, [-1.5, 0, 1.5]); if (Math.max(...l.z) < .7) { const t = look(o, [-3, -1.5, 0, 1.5, 3]); if (Math.max(...t.z) > Math.max(...l.z)) l = t; } if (l.none > .6) continue; r.push(o); c.push(l.z); } return { r, c };
  }
  function plates(G, rs) {                                           // alle Schildnummern im Feld: { x, y, a, h, p: je Stelle die Wahrscheinlichkeiten }
    const W = G.width, H = G.height, P = window.Detect.PPM * 2, map = redInk(G), ST = 4, I = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += map[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + r; } }
    const box = (x, y, r) => { const a = Math.max(0, x - r), b = Math.min(W, x + r), c = Math.max(0, y - r), d = Math.min(H, y + r); return (I[d * (W + 1) + b] - I[c * (W + 1) + b] - I[d * (W + 1) + a] + I[c * (W + 1) + a]) / (4 * r * r); }, S = []; for (let y = 6; y < H - 6; y += ST) for (let x = 6; x < W - 6; x += ST) if (box(x, y, 9) > 22) S.push([x, y]);
    const top = z => { let k = 0; for (let i = 1; i < 10; i++) if (z[i] > z[k]) k = i; return k; }, scan = (a, h, S) => { const L = []; for (const [x, y] of S) { const z = spot10(map, W, H, x, y, h, a), v = 1 - z[10]; if (v > .5) L.push({ x, y, z, k: top(z), v: z[top(z)] }); } L.sort((p, q) => q.v - p.v); const o = []; for (const l of L) if (!o.some(q => Math.hypot(q.x - l.x, q.y - l.y) < h * .5)) o.push(l); return o; };
    const best = (x, y, h, a) => { let b = null; for (const [i, j] of [[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]]) { const z = spot10(map, W, H, x + i, y + j, h, a); if (!b || z[10] < b.z[10]) b = { x: x + i, y: y + j, z }; } return b; };
    const join = (D, a, h) => { const c = Math.cos(a), s = Math.sin(a), out = [], next = (d, q) => { const l = D.filter(e => { const u = (e.x - d.x) * c + (e.y - d.y) * s, v = (e.y - d.y) * c - (e.x - d.x) * s; return q * u > h * .5 && q * u < h * 1.05 && Math.abs(v) < h * .28; }).sort((p, r) => r.v - p.v)[0]; if (l) return l; const b = best(d.x + q * c * h * .78, d.y + q * s * h * .78, h, a); return b.z[10] < .55 ? { ...b, k: top(b.z), v: b.z[top(b.z)] } : null; };
      for (const d of D) { const w = [d]; for (let e = d; w.length < 5 && (e = next(e, 1));) w.push(e); for (let e = d; w.length < 5 && (e = next(e, -1));) w.unshift(e); if (w.length < 2 || w.length > 3) continue; const x = w.reduce((t, e) => t + e.x, 0) / w.length, y = w.reduce((t, e) => t + e.y, 0) / w.length; if (!out.some(o => Math.hypot(o.x - x, o.y - y) < h * .4)) out.push({ x, y, a, h, p: w.map(e => e.z), v: w.reduce((t, e) => t + 1 - e.z[10], 0) / w.length }); } return out; };
    const A = [0, 1, 2, 3].map(k => k * Math.PI / 2), T = []; for (const h of [18, 22]) { T.push((h => { const l = A.flatMap(a => join(scan(a, h, S), a, h)); return { h, l, n: l.reduce((t, w) => t + (w.p.length === 3 ? w.v - .5 : 0), 0) }; })(h)); } const t = !T[1] || T[0].n > T[1].n ? T[0] : T[1], h = t.h; let l = t.l.concat(T.filter(q => q !== t).flatMap(q => q.l));
    // schräg stehende Schilder: nur dort, wo noch nichts gefunden ist
    const free = rs.filter(([x, y]) => !l.some(w => w.v > .9 && w.p.length === 3 && Math.hypot(w.x - x, w.y - y) < P * 1.7)), R = S.filter(([x, y]) => free.some(c => Math.hypot(c[0] - x, c[1] - y) < P * 2.6) && !l.some(w => w.v > .8 && Math.hypot(w.x - x, w.y - y) < h * 1.6)); for (let k = 0; k < 24; k++) if (k % 6) l = l.concat(join(scan(k * Math.PI / 12, h, R), k * Math.PI / 12, h).filter(w => w.v > .85 && w.p.length === 3));
    const o = l.map(w => ({ ...w, x: w.x / 2, y: w.y / 2, h: w.h / 2 })); o.hunt = (S2, A, t) => hunt(map, W, H, S2, A, h, t); o.spots = S; return o;
  }
  // Gezielt nach einer bekannten Nummer suchen: jede Stelle in S, jede Richtung in A
  function hunt(map, W, H, S, A, h, t) {
    const n = t.length, L = [], at = (x, y, a, i) => { const u = (i - (n - 1) / 2) * h * .78; return spot10(map, W, H, x + Math.cos(a) * u, y + Math.sin(a) * u, h, a)[+t[i]]; };
    for (const a of A) for (const [x, y] of S) { let v = 0; for (let i = 0; i < n; i++) { const p = at(x, y, a, i); if (p < .08) { v = -9; break; } v += Math.log(p); } if (v > -2.6) L.push({ x, y, a, v }); }
    L.sort((p, q) => q.v - p.v); let b = null; for (const l of L.slice(0, 12)) for (const i of [-3, -1.5, 0, 1.5, 3]) for (const j of [-3, -1.5, 0, 1.5, 3]) { let v = 0; for (let k = 0; k < n; k++) v += Math.log(Math.max(.01, at(l.x + i, l.y + j, l.a, k))); if (!b || v > b.v) b = { x: l.x + i, y: l.y + j, a: l.a, v }; }
    return b && b.v / n > -.4 ? { ...b, f: b.v / n } : null;
  }
  const says = (w, t) => t.length !== w.p.length ? 0 : [...t].reduce((s, d, i) => s + Math.log(Math.max(.02, w.p[i][+d])), 0) / t.length;      // 0 = sicher, -3.9 = passt gar nicht
  const PAD = .9;                                                // Schilder ragen am Rand über das Feld hinaus
  function locatePhoto(F, G, list, rs, sc, fci, firm) {
    const P = window.Detect.PPM, N = list.length, g = gray(F), sure = rs.filter((c, j) => Math.max(...sc[j]) > .7), L0 = plates(G, rs.filter((c, j) => Math.max(...sc[j]) > .25).map(c => [(c.x + PAD * P) * 2, (c.y + PAD * P) * 2])), L = L0.filter(w => w.p.length > 2 || !sure.some(c => Math.hypot(c.x + PAD * P - w.x, c.y + PAD * P - w.y) < 9)); for (const w of L) { w.u = under(g, F.width, F.height, w); w.x -= PAD * P; w.y -= PAD * P; }
    // Zweistelliges mitten in einem klar gelesenen Schild ist dessen Kleintext
    const big = L.filter(w => w.p.length > 2 && w.v > .97), inside = (b, w, both) => { const c = Math.cos(b.a), s = Math.sin(b.a), dx = w.x - b.x, dy = w.y - b.y, v = (dy * c - dx * s) / P * (both && b.u < -.1 ? -1 : 1); return Math.abs(dx * c + dy * s) < P && v > -.35 && v < 1.2; }; for (let j = L.length - 1; j >= 0; j--) { const w = L[j]; if (w.p.length < 3 && (w.v < .9 || big.some(b => inside(b, w) && b.u > -.25 || inside(b, w, true)))) L.splice(j, 1); }
    // jeder Kreis trägt eine Zahl, jede Zahl steht in einem Kreis
    // alle zugelassenen Nummern, falls die Tabellenzeile fehlt; Drittkleinste Unsicherheit zählt mit
    const all = Object.keys(Rally.SIGNS).filter(k => fci ? /^F\d{3}$/.test(k) : /^(B-|\d-)\d{3}$/.test(k)).map(k => fci ? k.slice(1) : k[0] === 'B' ? k.slice(-2) : k.slice(-3)), open = L.map(w => { let b = { t: '?', f: -9 }, s = -9; for (const t of all) { const f = says(w, t) || (t.length === w.p.length ? 0 : -9); if (f > b.f) { s = b.f; b = { t, f }; } else if (f > s) s = f; } return { ...b, d: b.f - s }; });
    sc = sc.map((l, j) => l.map((v, n) => { if (!n || v < .15) return v; const q = rs.some((c, k) => k !== j && Math.hypot(c.x - rs[j].x, c.y - rs[j].y) < P * 1.1 && (sc[k][n - 1] > .7 || sc[k][n + 1] > .7)); return v + (q ? .3 : 0); }));
    const Z = Math.max(N, rs.length) + N, as = window.Detect.hungarian(Array.from({ length: Z }, (_, i) => Array.from({ length: Z }, (_, j) => i >= N ? 0 : j < rs.length ? 1 - sc[j][i + 1] : .5))).slice(0, N), own = list.map((_, i) => as[i] < rs.length ? sc[as[i]][i + 1] : 0);
    const near = (n, w) => { let b = 0; const m = mid(w); rs.forEach((c, j) => { const v = j === as[n - 1] ? sc[j][n] : as.includes(j) || own[n - 1] > .85 ? 0 : sc[j][n] * .8; if (v > .5) b = Math.max(b, Math.min(1, v + .15) * (1 - Math.max(0, Math.hypot(c.x - m.x, c.y - m.y) / P - 1.6) / 4.5)); }); return own[n - 1] > .55 ? b * .9 - .45 : b * .5; };
    const NO = .75, C = list.map((t, i) => { const l = [{ j: -1, c: NO }]; L.forEach((w, j) => { const f = t === '?' ? open[j].f - .2 : t.length === w.p.length ? says(w, t) : -9; if (f < -1.35 || t === '?' && (w.v < .85 || open[j].f < -.5 || own[i] < .55)) return; const c = -f * .8 - near(i + 1, w) - .12 * Math.max(-1, Math.min(1, w.u * 2)) + (1 - w.v) * .5 + .3 + (w.p.length === 3 ? -.1 : t === '?' ? .4 : 0); if (c < NO) l.push({ j, c }); }); return l.sort((p, q) => p.c - q.c).slice(0, 14); });
    // Kreise, die sich berühren, und ihre Schilder stehen in derselben Reihenfolge und dicht beisammen
    const row = list.map((_, i) => { const a = own[i] > .55 && rs[as[i]], b = own[i + 1] > .55 && rs[as[i + 1]]; if (!a || !b) return null; const d = Math.hypot(b.x - a.x, b.y - a.y); return d < P * 1.1 ? [(b.x - a.x) / d, (b.y - a.y) / d] : null; }), pick = list.map(() => ({ j: -1, c: NO })), clash = (p, q) => p.j >= 0 && q.j >= 0 && (p.j === q.j || Math.hypot(L[p.j].x - L[q.j].x, L[p.j].y - L[q.j].y) < 8);
    const pair = i => { const r = row[i], a = pick[i], b = pick[i + 1]; if (!r || a.j < 0 || b.j < 0) return 0; const x = L[b.j].x - L[a.j].x, y = L[b.j].y - L[a.j].y, d = Math.hypot(x, y) / P, u = (x * r[0] + y * r[1]) / P, v = Math.abs(y * r[0] - x * r[1]) / P; return (v > .9 && v > u ? .35 : 0) + (d > 2.9 ? .5 : 0) + (u < -.35 ? .6 : 0) + (turn(L[a.j].a, L[b.j].a) > .5 ? .15 : 0); }, cost = () => { let t = 0; for (let i = 0; i < N; i++) { t += pick[i].c + pair(i); } return t; };
    let cur = cost(); for (let go = 0, on = true; on && go < 15; go++) { on = false; for (let i = 0; i < N; i++) { const nb = [null, ...(row[i] ? [i + 1] : [])]; for (const k of nb) for (const c of C[i]) for (const e of k === null ? [null] : C[k]) { const old = pick.slice(); pick[i] = c; if (k !== null) { if (clash(c, e)) { pick[i] = old[i]; continue; } pick[k] = e; }
      for (let q = 0; q < N; q++) if (q !== i && q !== k && (clash(pick[q], c) || e && clash(pick[q], e))) pick[q] = C[q].find(z => !pick.some((p, o) => o !== q && clash(p, z))) || { j: -1, c: NO }; const t = cost(); if (t < cur - 1e-6) { cur = t; on = true; } else old.forEach((p, q) => { pick[q] = p; }); } } }
    const found = {}; pick.forEach(({ j, c }, i) => { if (j >= 0) found[i + 1] = { ...L[j], j, n: i + 1, c, text: list[i] === '?' ? open[j].t : list[i], s: Math.exp(list[i] === '?' ? open[j].f : says(L[j], list[i])), guess: list[i] === '?' }; });
    // Nummer steht in der Tabelle, wurde aber noch nicht gefunden: rund um den Kreis noch einmal genau suchen
    const over = (x, y, r) => Object.values(found).some(o => Math.hypot(o.x - x, o.y - y) < r), A4 = [0, 1, 2, 3].map(k => k * Math.PI / 2);
    list.forEach((t, i) => { if (t === '?' || t.length < 3 || found[i + 1]) return; const c = own[i] > .55 && rs[as[i]]; if (!c) return; const nb = [i, i + 2].filter(n => row[Math.min(i, n - 1)]).map(n => found[n]).filter(Boolean), S = L0.spots.filter(([x, y]) => { x = x / 2 - PAD * P; y = y / 2 - PAD * P; return !over(x, y, 16) && (Math.hypot(c.x - x, c.y - y) < 3.6 * P || nb.some(o => Math.hypot(o.x - x, o.y - y) < 2.6 * P)); }), b = L0.hunt(S, A4, t); if (!b) return; const w = { x: b.x / 2 - PAD * P, y: b.y / 2 - PAD * P, a: b.a, h: 9, p: [], n: i + 1, text: t, c: .3, s: Math.exp(b.f) }; w.u = under(g, F.width, F.height, { ...w, x: w.x + PAD * P, y: w.y + PAD * P }); found[i + 1] = w; });
    // Stationen ganz ohne Kreis und Tabellenzeile bekommen die übrig gebliebenen klaren Schilder zwischen ihren Nachbarn
    const gone = list.map((t, i) => i + 1).filter(n => list[n - 1] === '?' && !found[n]), rest = L.filter((w, j) => w.p.length > 2 && w.v > .97 && w.u > 0 && open[j].f > -.12 && !Object.values(found).some(o => Math.hypot(o.x - w.x, o.y - w.y) < 12)).filter((w, i, l) => l.findIndex(o => Math.hypot(o.x - w.x, o.y - w.y) < 12) === i);
    if (gone.length && rest.length) { const Z = gone.length + rest.length, way = (n, w) => { const l = [found[n - 1], found[n + 1]].filter(Boolean); return l.length ? l.reduce((t, o) => t + Math.hypot(o.x - w.x, o.y - w.y), 0) / l.length / P : 99; }, a = window.Detect.hungarian(Array.from({ length: Z }, (_, i) => Array.from({ length: Z }, (_, j) => i >= gone.length ? 0 : j < rest.length ? way(gone[i], rest[j]) : 14))); gone.forEach((n, i) => { const w = rest[a[i]]; if (w && way(n, w) < 14) found[n] = { ...w, n, c: 1, text: open[L.indexOf(w)].t, s: 0, guess: true }; }); }
    // Tabelle falsch gelesen? Steht am Kreis eine andere, sehr klare Nummer, gilt die
    list.forEach((t, i) => { if (t === '?' || found[i + 1] || own[i] < .55 || firm(i + 1)) return; let b = null; L.forEach((w, j) => { const q = near(i + 1, w); if (w.v < .93 || w.p.length < 3 || open[j].f < -.2 || q < .25 || Object.values(found).some(o => Math.hypot(o.x - w.x, o.y - w.y) < 8)) return; const v = q + open[j].f + .1 * w.u; if (!b || v > b.v) b = { ...w, v, text: open[j].t, n: i + 1, s: Math.exp(open[j].f), guess: true, c: -v }; }); if (b) found[i + 1] = b; });
    return { found, all: L, own, at: as.map(j => rs[j]) };
  }
  const FONTS = ['bold $px Ziffern A,Arial,Helvetica,sans-serif', 'bold $px Ziffern C,Calibri,Carlito,Verdana,sans-serif'];
  const flat = (im, f, k = 1) => { const P = window.Detect.PPM * k; return window.Detect.warp(im, [[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1]], Math.round(f.w * P), Math.round(f.h * P)); };
  /* ---------- Tabelle aus dem Bild lesen (Foto, Screenshot, gescanntes PDF) ---------- */
  const BW = 10, BH = 14; let DT = null;
  function shape(get, x0, y0, x1, y1) { const v = [], w = x1 - x0, h = y1 - y0; for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) { let t = 0; for (const p of [.25, .75]) for (const q of [.25, .75]) { const x = x0 + (i + p) / BW * w - .5, y = y0 + (j + q) / BH * h - .5, a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b; t += get(a, b) * (1 - f) * (1 - g) + get(a + 1, b) * f * (1 - g) + get(a, b + 1) * (1 - f) * g + get(a + 1, b + 1) * f * g; } v.push(t); } const m = v.reduce((a, b) => a + b, 0) / v.length; let e = 0; for (let i = 0; i < v.length; i++) { v[i] -= m; e += v[i] * v[i]; } e = Math.sqrt(e) || 1; return { v: v.map(q => q / e), r: Math.log(w / h) }; }
  function digitForms() {
    if (DT) return DT; DT = []; const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 90;
    for (const f of ['$px Ziffern A,Arial,Helvetica,sans-serif', 'bold $px Ziffern A,Arial,Helvetica,sans-serif', '$px Ziffern C,Calibri,Carlito,Verdana,sans-serif', 'bold $px Ziffern C,Calibri,Carlito,Verdana,sans-serif']) for (const d of '0123456789abcde') { x.clearRect(0, 0, 90, 90); x.font = f.replace('$', 60); put(x, d, 20, 70, x.measureText('0').actualBoundingBoxAscent, /bold/.test(f), /Arial/.test(f)); const a = x.getImageData(0, 0, 90, 90).data; let x0 = 90, x1 = 0, y0 = 90, y1 = 0; for (let j = 0; j < 90; j++) for (let i = 0; i < 90; i++) if (a[(j * 90 + i) * 4 + 3] > 127) { x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); y0 = Math.min(y0, j); y1 = Math.max(y1, j + 1); } DT.push({ d, ...shape((p, q) => p < 0 || q < 0 || p > 89 || q > 89 ? 0 : a[(q * 90 + p) * 4 + 3], x0, y0, x1, y1) }); }
    return DT;
  }
  function tableImage(im, f) {
    if (f.ink) return tableGrid(im, f);
    // Fotos sind blasser: mehrere Schwellen, die mit den meisten Treffern zählt
    const all = (f.cuts || [85, 70, 55, 40, 28, 115]).map(c => tableAt(im, f, c)), size = o => Object.keys(o).length, q = o => { const v = Object.values(o); return v.length + (v.length ? v.reduce((t, a) => t + a.s + a.cs, 0) / v.length : 0); }, b = { ...all.reduce((p, o) => q(o) > q(p) + .02 ? o : p) };
    if (size(b) < 5) return b; const xs = Object.values(b).map(a => a.x), hs = med(Object.values(b).map(a => a.h));      // Lücken aus den anderen Schwellen füllen, nur in denselben Spalten
    for (const o of all) for (const n in o) { const a = o[n]; if (xs.some(x => Math.abs(x - a.x) < hs * 1.4) && (!b[n] || b[n].extra && a.s + a.cs > b[n].s + b[n].cs)) b[n] = { ...a, extra: true }; } return b;
  }
  const NUM = (w, t) => t.length === w.length ? [...t].reduce((s, d, i) => s + (w[i].v[d] || 0), 0) / t.length : -1;
  let WORLD = null;      // null: beides möglich, sonst ob der Plan international ist
  const codeList = () => { const codes = new Set(Object.keys(Rally.SIGNS).filter(k => /\d{3}$/.test(k) && (WORLD === null || (k[0] === 'F') === WORLD)).map(k => k.slice(-3))); return new Map([...codes].flatMap(k => { const e = Object.keys(Rally.SIGNS).some(q => /^\d-|^B-/.test(q) && q.endsWith(k) && Rally.SIGNS[q].add) || k === '302' ? ['', ...'abcde'] : ['']; return k[0] === '0' ? [[String(+k), e], [k.slice(1), e], [k, e]] : [[k, e]]; }).concat([['000', ['']]])); };
  /* Tabelle auf einem Foto: Schrift ist weich, einzelne Ziffern sind unsicher. Deshalb als Ganzes lesen: gleiche Zelle in mehreren
   * Helligkeitsstufen mitteln, Zellen zu Spalten ordnen, Stationsnummern laufen in jeder Spalte lückenlos nach unten */
  function tableGrid(im, f) {
    const cells = []; for (const cut of [115, 85, 70, 55, 40, 28]) { const l = tableAt(im, f, cut); if (Array.isArray(l)) for (const a of l) { if (a.w.length > 4) continue; const c = cells.find(c => c.w.length === a.w.length && Math.abs(c.x0 - a.x0) < a.h * .5 && Math.abs(c.x1 - a.x1) < a.h * .5 && Math.abs(c.y - a.y) < a.h * .35); if (c) { c.n++; a.w.forEach((q, i) => { for (const d in q.v) c.w[i].v[d] = (c.w[i].v[d] || 0) + q.v[d]; }); } else cells.push({ ...a, n: 1, w: a.w.map(q => ({ v: { ...q.v } })) }); } }
    for (const c of cells) for (const q of c.w) for (const d in q.v) q.v[d] /= c.n;
    const alt = codeList(), code = b => { if (b.r) return b.r; let c = null, cs = -1, c2 = -1; for (const [t, E] of alt) for (const e of E) { const v = NUM(b.w, t + e) - (e ? .03 : 0) - (t[0] === '0' ? .08 : 0); if (v > cs) { c2 = cs; cs = v; c = t + e; } else if (v > c2) c2 = v; } return b.r = { c, cs, d: cs - c2 }; };
    const good = (c, s) => s + Math.min(3, c.n) * .06, rows = [];
    for (const a of cells) { if (a.w.length > 2) continue; const s = [0]; let m = 0; for (let n = 1; n <= 30; n++) { s[n] = NUM(a.w, String(n)); m = Math.max(m, s[n]); } if (m < .4) continue; let b = null, v = 0; for (const q of cells) { if (q === a || q.w.length < 1 || Math.abs(q.y - a.y) > a.h * .55 || Math.abs(q.h - a.h) > a.h * .4 || q.x0 < a.x1 + a.h * .9 || q.x0 - a.x1 > a.h * 9) continue; const u = good(q, code(q).cs) + (q.w.length > 1 ? .08 : 0) - (q.x0 - a.x1) / a.h * .015; if (u > v) { v = u; b = q; } } if (!b || code(b).cs < .42) continue; rows.push({ a, b, s, m, x: a.x0, y: a.y, h: a.h, cx: (b.x0 + b.x1) / 2 }); }
    const cols = []; for (const r of rows.sort((p, q) => p.cx - q.cx)) { const c = cols.find(c => Math.abs(med(c.map(q => q.cx)) - r.cx) < r.h * 1.3); if (c) c.push(r); else cols.push([r]); }
    const out = {}; let runs = []; for (const c of cols) {
      c.sort((p, q) => p.y - q.y); const h = med(c.map(r => r.h)), gaps = []; for (let i = 1; i < c.length; i++) { const g = c[i].y - c[i - 1].y; if (g > h * 1.2) gaps.push(g); } const p = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length * .3)] : h * 2.4;
      const best = c.map(r => r.s.map(v => ({ t: v - .3, from: null }))); let top = null;           // beste aufsteigende Folge durch die Spalte
      c.forEach((r, i) => { for (let n = 1; n <= 30; n++) { if (r.s[n] < .1) continue; for (let j = 0; j < i; j++) { const g = r.y - c[j].y; if (g < h * .8) continue; for (let m = 1; m < n; m++) { if (!best[j][m] || c[j].s[m] < .1) continue; const k = n - m, w = g / p, t = best[j][m].t + r.s[n] - .3 - (k === 1 ? Math.max(0, w - 2.3) * .3 : (k - 1) * .06 + Math.abs(w - k) * .3 + (w < k - .4 ? .5 : 0)); if (t > best[i][n].t) best[i][n] = { t, from: [j, m] }; } } if (!top || best[i][n].t > top.t) top = { t: best[i][n].t, i, n }; } });
      if (!top) continue; const l = []; for (let q = [top.i, top.n]; q; q = best[q[0]][q[1]].from) l.push([q[1], c[q[0]]]); if (l.length > 1 || top.t > .45) runs.push({ t: top.t, l });
    }
    for (const { l } of runs.sort((p, q) => q.t - p.t)) for (const [n, r] of l) { const k = code(r.b), s = r.s[n]; if (!out[n] || s + k.cs > out[n].s + out[n].cs + .25) out[n] = { n, s, c: k.c, cs: k.cs, d: k.d, h: r.h, x: r.x, y: r.y }; }
    if (f.y1 < 9 && Object.keys(out).length > 5) return out; const n = Object.keys(out).length, o = ordered(cells, code, im, f), O = Object.values(o); if (O.length && O[0].sure > .62 && O.length > n * .75 && O.reduce((s, a) => s + a.v, 0) / O.length > .78) return o; return n < 15 && O.length > Math.max(5, n * 1.4) ? o : out;
  }
  // dasselbe Punktmuster weichgezeichnet, so wie kleine Schrift auf einem Scan aussieht
  const SOFT = new Map();
  function soft(t, font, q, sq = 1) {      // sq: in der Breite gestaucht
    const k = t + font + q + sq; if (SOFT.has(k)) return SOFT.get(k); const T = word(t, font), W = Math.round(T.P.length / 15), a = T.P.map(p => p[2]), lo = Math.min(...a), R = Math.ceil(q * 2.5), K = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / 2 / q / q)), ks = K.reduce((x, y) => x + y, 0), go = (b, dx, dy) => b.map((_, i) => { const x = i % W, y = i / W | 0; let v = 0; K.forEach((w, j) => { const u = x + dx * (j - R), z = y + dy * (j - R); if (u >= 0 && z >= 0 && u < W && z < 15) v += w * b[z * W + u]; }); return v / ks; });
    let b = go(go(a.map(v => v - lo), 1, 0), 0, 1); const m = b.reduce((x, y) => x + y, 0) / b.length; b = b.map(v => v - m); const e = Math.sqrt(b.reduce((x, y) => x + y * y, 0)), P = T.P.map((p, i) => [p[0] * sq, p[1], b[i] / e]), r = { P, w: T.w, A: Float32Array.from(P.flat()) }; SOFT.set(k, r); return r;
  }
  // Schildnummer an bekannter Stelle: gegen gedruckte Nummern vergleichen, auch wenn die Ziffern unscharf zerfallen. Liefert die besten Kandidaten
  const THIN = ['$px Ziffern C,Calibri,Carlito,Verdana,sans-serif', '$px Ziffern A,Arial,Helvetica,sans-serif'];
  // je Ziffer einzeln verglichen: so fällt der Unterschied zwischen 1 und 3 oder 0 und 8 mehr ins Gewicht als beim ganzen Wort
  const PART = new Map();
  function parts(im, f, o, S) {
    const c = o.c, id = c + S.join(); if (!PART.has(id)) { const T = soft(c, S[0], S[2]), w = [...c].map((_, i) => word(c.slice(0, i + 1), S[0]).w), all = w[w.length - 1], xs = T.P.map(p => p[0]), lo = -all / 2, L = []; let a = lo; for (const v of w) { const b = lo + v, P = T.P.filter(p => p[0] >= a - .6 && p[0] <= b + .6), m = P.reduce((s, p) => s + p[2], 0) / P.length, e = Math.sqrt(P.reduce((s, p) => s + (p[2] - m) ** 2, 0)) || 1, Q = P.map(p => [p[0], p[1], (p[2] - m) / e]); L.push({ P: Q, w: T.w, A: Float32Array.from(Q.flat()) }); a = b; } PART.set(id, L); }
    const cy = Math.max(0, Math.round(f.y1 - 2)) + o.y; return PART.get(id).map(T => { let v = 0; for (const j of [-.05, 0, .05]) for (const i of [-.06, 0, .06]) v = Math.max(v, seek(f.ink, im.width, im.height, T, h0(S) , 0, o.x + i * f.th, cy + j * f.th)); return v; });
    function h0(S) { return f.th / 10 * S[1]; }
  }
  function near1(im, f, x, y, h, t, S, n, d) { const cy = Math.max(0, Math.round(f.y1 - 2)) + y; let v = { v: 0 }; for (const [font, z, q] of S) { const T = soft(t, font, q); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const e = seek(f.ink, im.width, im.height, T, h / 10 * z, 0, x + i * d * h, cy + j * d * h); if (e > v.v) v = { v: e, x: x + i * d * h, y: y + j * d * h }; } } return v; }
  // S: Schrift, Größe und Unschärfe, wie sie zu dieser Tabelle passen
  function match(im, f, x, y, h, S, exact) {
    let l = []; for (const [t, E] of codeList()) if (WORLD || t[0] !== '4' || t.length < 3) for (const e of E) l.push({ c: t + e, ...near1(im, f, x, y, h, t + e, [S], 1, .14) });
    if (exact) { l = l.sort((a, b) => b.v - a.v).slice(0, 45); for (const o of l) Object.assign(o, near1(im, f, x, y, h, o.c, [S], 2, .12)); }
    l = l.sort((a, b) => b.v - a.v).slice(0, exact ? 16 : 1); if (exact) for (const o of l) o.v = Math.max(near1(im, f, o.x, o.y, h, o.c, [S, [S[0], S[1] * 1.04, S[2]], [S[0], S[1] * .96, S[2]]], 3, .03).v, o.v); if (exact) { f.th = h; for (const o of l) { const p = parts(im, f, o, S); o.v = o.v * .5 - [...o.c].filter(d => d === '1').length * .02 + (p.reduce((a, b) => a + b, 0) / p.length * .5 + Math.min(...p) * .5) * .5; } } return l.sort((a, b) => b.v - a.v);
  }
  // Schrift der Tabelle bestimmen: erst grob mit den ersten Zeilen, dann an deren besten Nummern fein
  function tune(im, f, rows, h) {
    let S = null, bv = 0, L = null; for (const z of [.6, .7, .8, .9, 1]) { const l = rows.map(r => match(im, f, r.x, r.y, h, [THIN[1], z, 1])[0]), v = l.reduce((s, o) => s + o.v, 0); if (v > bv) { bv = v; S = [THIN[1], z, 1]; L = l; } }
    const z0 = S[1], top = L.map((o, i) => ({ ...o, i })); bv = 0; for (const font of THIN.concat(FONTS)) for (const q of [.5, .8, 1.1, 1.5, 2]) for (const e of [.88, .94, 1, 1.06, 1.12]) { const v = top.reduce((s, o) => s + near1(im, f, o.x, o.y, h, o.c, [[font, z0 * e, q]], 2, .05).v, 0); if (v > bv) { bv = v; S = [font, z0 * e, q]; } } return S;
  }
  // Blau gedruckte Nummernspalten: schmaler blauer Streifen, rechts daneben mit Abstand die Übung, ebenfalls blau
  function blueCols(im, f) {
    const W = im.width, Y = Math.max(0, Math.round(f.y1 - 2)), k = (f.x1 - f.x0) / f.w, y0 = Math.round(k * .3), n = Math.min(im.height - Y, Math.round(k * f.h * .4)), D = im.data, blue = (x, y) => { const q = ((y + Y) * W + x) * 4; return D[q + 2] - (D[q] + D[q + 1]) / 2 > 22 && D[q + 2] - D[q] > 34; }, h0 = k * .2, runs = (N, on) => { const o = []; for (let i = 0, s = -1; i <= N; i++) { const v = i < N && on(i); if (v && s < 0) s = i; if (!v && s >= 0) { o.push([s, i]); s = -1; } } return o; };
    const C = new Uint16Array(W); for (let x = 0; x < W; x++) for (let y = y0; y < n; y++) if (blue(x, y)) C[x]++; const X = runs(W, x => C[x] > 1).reduce((o, r) => { const l = o[o.length - 1]; if (l && r[0] - l[1] < h0 * .7) l[1] = r[1]; else o.push([...r]); return o; }, []), good = [];
    X.forEach(([a, b], i) => { const nx = X[i + 1]; if (!nx || b - a < h0 * .5 || b - a > h0 * 4.6 || nx[0] - b > h0 * 6 || nx[1] - nx[0] < h0 * 5) return; const need = Math.max(1, h0 * .15), r = runs(n - y0, y => { let c = 0; for (let x = a; x < b; x++) if (blue(x, y + y0)) c++; return c >= need; }).filter(q => q[1] - q[0] > h0 * .6 && q[1] - q[0] < h0 * 1.9); if (r.length < 3) return; good.push({ r: r.map(q => ({ y: (q[0] + q[1]) / 2 + y0 })), h: med(r.map(q => q[1] - q[0])), x: b, m: (a + b) / 2, s: r.length }); });
    return good;
  }
  // Stationsnummern verblasst oder zu klein: Die Schildnummern stehen trotzdem in sauberen Spalten, gezählt wird Spalte für Spalte von oben nach unten
  function ordered(cells, code, im, f) {
    const mid = c => (c.x0 + c.x1) / 2, out = {}, text = (x, y, h) => cells.some(q => Math.abs(q.y - y) < h * .5 && q.x0 > x + h * .9 && q.x0 - x < h * 5.5), best = l => l.reduce((a, b) => code(b).cs + b.n * .05 > code(a).cs + a.n * .05 ? b : a); let S = blueCols(im, f);
    if (!S.length) {
      const cols = [], good = []; for (const c of cells.filter(c => c.w.length <= 4 && code(c).cs > .2).sort((a, b) => code(b).cs + b.n * .05 - code(a).cs - a.n * .05)) { const k = cols.find(k => Math.abs(med(k.map(mid)) - mid(c)) < c.h * .7); if (k) k.push(c); else cols.push([c]); }
      for (const k of cols) {
        const h = med(k.filter(c => code(c).cs > .4).map(c => c.h).concat(k[0].h)), rows = []; for (const c of k.filter(c => c.h > h * .6 && c.h < h * 1.35).sort((a, b) => a.y - b.y)) { const r = rows[rows.length - 1]; if (r && c.y - r[0].y < h * .8) r.push(c); else rows.push([c]); }
        const r = rows.map(best); if (r.length > 2 && r.filter(c => text(c.x1, c.y, h)).length > r.length * .5 && r.filter(c => code(c).cs > .45).length > r.length * .4) good.push({ r: r.map(c => ({ y: c.y - c.h / 2 })), h, x: med(r.map(c => c.x1)), m: med(r.map(mid)), s: r.reduce((s, c) => s + code(c).cs, 0) });
      }
      S = good.sort((a, b) => a.x - b.x).filter(g => !good.some(q => q !== g && Math.abs(q.x - g.x) < g.h * 7 && q.s > g.s));
    }
    // Schildnummern zu unscharf, Stationsnummern aber klar: die zweite Spalte aus der ersten ableiten
    if (!S.length) {
      const cols = []; for (const c of cells.filter(c => c.w.length < 3 && c.n > 2)) { const k = cols.find(k => Math.abs(med(k.map(mid)) - mid(c)) < c.h * .8 && Math.abs(med(k.map(q => q.h)) - c.h) < c.h * .3); if (k) { if (!k.some(q => Math.abs(q.y - c.y) < c.h * .8)) k.push(c); } else cols.push([c]); }
      for (const k of cols) { if (k.length < 7) continue; k.sort((a, b) => a.y - b.y); const g = k.slice(1).map((c, i) => c.y - k[i].y), p = med(g); if (g.filter(v => Math.abs(v / p - Math.round(v / p)) < .12).length < g.length * .85) continue; let v = 0; for (let q = 0; q < 4; q++) v = Math.max(v, k.reduce((s, c) => { const n = Math.round((c.y - k[0].y) / p) + 1 + q; return s + (n < 31 ? NUM(c.w, String(n)) : 0); }, 0) / k.length); if (v < .5) continue;
        const l = cells.filter(c => c.w.length === 3 && k.some(q => Math.abs(q.y - c.y) < q.h * .5 && c.x0 > q.x1 + q.h * .7 && c.x0 < q.x1 + q.h * 6)), z = l.filter(c => l.filter(q => Math.abs(mid(q) - mid(c)) < c.h).length > 2); if (z.length < 3) continue; const x = Math.min(...z.map(mid)), n = z.filter(c => mid(c) < x + c.h); S.push({ r: k.map(c => ({ y: c.y - c.h / 2 })), h: med(n.map(c => c.h)), x: med(n.map(c => c.x1)), m: med(n.map(mid)), s: v }); }
    }
    if (!S.length) return out;
    // Die Zeilen liegen in allen Spalten auf gleicher Höhe
    const h = med(S.map(g => g.h)), gaps = S.flatMap(g => g.r.slice(1).map((c, i) => c.y - g.r[i].y)).filter(v => v > h * 1.1).sort((a, b) => a - b); if (!gaps.length) return out; const p0 = gaps[Math.floor(gaps.length * .3)], y0 = Math.min(...S.flatMap(g => g.r.map(c => c.y))), all = S.flatMap(g => g.r.map(c => [Math.round((c.y - y0) / p0), c.y])), top = Math.max(...all.map(a => a[0])); if (!top || top > 29) return out;
    const p = all.filter(a => a[0]).reduce((s, a) => s + a[1] - y0, 0) / all.reduce((s, a) => s + a[0], 0); let n = 0; if (S.length * (top + 1) > 45) return out;
    const S1 = tune(im, f, S.flatMap(g => g.r.slice(1, 5).map(c => ({ x: g.m, y: c.y }))).slice(0, 9), h), all1 = [], x1 = Math.max(...S.map(g => g.r.length)); let head = 0, at0 = 0, per = 0, sure = 0;
    // Zwei Spalten gefunden, die dritte nicht: im gleichen Abstand daneben nachsehen
    if (S.length === 2 && f.y1 > 9 && S[1].r.length > 3) { const d = S[1].m - S[0].m, g = { r: Array.from({ length: top + 1 }, (_, i) => ({ y: y0 + i * p })), h: S[1].h, x: S[1].x + d, m: S[1].m + d, s: 0 }; if (g.x < im.width - 9) { let v = [], top = 0, at = g.m; for (let e = -1.5; e <= 1.5; e += .25) { const w = g.r.map(c => match(im, f, g.m + e * h, c.y, h, S1, true)[0].v), s = w.reduce((a, b) => a + Math.max(0, b - .5), 0); if (s > top) { top = s; v = w; at = g.m + e * h; } } if (window.DBG) console.log('RW dritte', Math.round(g.m), Math.round(at), v.map(q => q.toFixed(2)).join()); g.m = at; g.r = g.r.filter((_, i) => v[i] > .75); if (g.r.length) S.push(g); } }
    { const sx = S.map(g => { const l = cells.filter(c => c.w.length < 3 && c.x1 < g.m - h && c.x0 > g.m - h * 11 && g.r.some(r => Math.abs(c.y - c.h / 2 - r.y) < h * .5)).map(mid).sort((a, b) => a - b); let b = null, n = 0; for (const v of l) { const k = l.filter(q => Math.abs(q - v) < h * .8); if (k.length > n) { n = k.length; b = med(k); } } return n > 1 ? b : null; }), use = S.map((g, j) => j).filter(j => sx[j] !== null);
      if (use.length) { const V = new Map(), val = (j, i, m) => { const k = j * 1e4 + (i + 9) * 100 + m; if (!V.has(k)) V.set(k, near1(im, f, sx[j], y0 + i * p, h, String(m), [S1], 2, .16).v); return V.get(k); };
        let b = 0, b2 = 0; for (const e of [0, 1]) for (let r = -3; r < 4; r++) for (let q = Math.max(3, top - 3); q <= (S.length > 1 ? top + 4 : 30); q++) { if (S.length < 2 && q !== 30) q = 30; let s = 0, n = 0; for (const j of use) for (let i = Math.max(j ? r : r + e, -3); i < r + q && i <= top + 1; i++) { const m = j * q + i - r + 1 - e; if (m > 30 || y0 + i * p < h * .4) continue; const v = val(j, i, m); if (j && v < .35) continue; s += v; n++; } if (n < 3) continue; const v = s / n * Math.min(1, n / (use.length * 3)) + Math.min(n, 30) * .002 - e * .02; if (v > b) { if (at0 !== r || per !== q) b2 = b; b = v; at0 = r; per = q; head = e; } else b2 = Math.max(b2, v); }
        sure = b; if (window.DBG) console.log('RW zeilen', at0, per, b.toFixed(2), b2.toFixed(2), 'top', top, 'S', S.length, 'x', sx.map(v => v && Math.round(v)).join()); if (b < .5) at0 = per = 0; } }
    for (const g of S) { const last = g === S[S.length - 1] ? Math.max(...g.r.map(c => Math.round((c.y - y0) / p))) : top; for (let i = at0; per ? i < at0 + per && i <= Math.max(top, 0) + 1 : i <= last; i++) {
      if (per) { n = S.indexOf(g) * per + i - at0 + 1 - head; if (n < 1) continue; } else ++n; if (n > 30) { if (per) continue; return {}; } const row = g.r.find(c => Math.abs(c.y - y0 - i * p) < p * .4), y = row ? row.y : y0 + i * p, l = match(im, f, g.m, y, h, S1, true); { const z = l.findIndex(o => o.c.length > l[0].c.length && o.c.includes(l[0].c) && /^\d+$/.test(o.c) && o.v > l[0].v - .03); if (z > 0) l.unshift(...l.splice(z, 1).map(o => ({ ...o, v: l[0].v + .001 }))); } if (window.DBG) console.log('RW', n, l.slice(0, 4).map(o => o.c + ' ' + o.v.toFixed(3)).join(' ')); if (l[0].v < .55) continue;
      all1.push({ n, l, x: g.m, y });
    } }
    // Klasse-3-Schilder nur, wenn sie sich klar abheben: kleine 2 und 3 sehen sich ähnlich
    const best3 = (l, no) => l.find(o => !no || o.c[0] !== '3' || o.c.length < 3), three = all1.filter(r => best3(r.l).c.length > 2 && best3(r.l).c[0] === '3'), no3 = three.length && three.every(r => best3(r.l, 1)) && three.reduce((s, r) => s + r.l[0].v - best3(r.l, 1).v, 0) / three.length < .02;
    for (const r of all1) { if (r.l[0].c === '000') continue; const l = r.l.filter(o => !no3 || o.c[0] !== '3' || o.c.length < 3); if (l.length) out[r.n] = { n: r.n, s: 1, sure, v: l[0].v, c: l[0].c, cs: .6, d: l[1] ? l[0].v - l[1].v : 1, h, x: r.x, y: r.y, rows: true, alt: l.filter((o, i) => l[0].v - o.v < (i < 4 ? .12 : .06)).slice(0, 7).map(o => ({ c: o.c, p: (l[0].v - o.v) * 1.5 })) }; }
    return out;
  }
  /* ---------- Tabelle über den Text lesen ----------
   * Neben jeder Schildnummer steht ihre Übung. Der ganze Satz bleibt auch dann erkennbar, wenn die Ziffern längst verschwimmen.
   * Die Tabelle sitzt im Planvordruck immer an derselben Stelle: Nummer 1 m rechts der Station, der Text gleich daneben,
   * die nächste Spalte 10 m (drei Spalten) oder 11 m (zwei Spalten) weiter */
  const TEXTE = `1|Halt
2|Halt - Platz
3|Halt - Platz - Sitz
4|Halt - Um Hd herum
5|Halt - Platz - Um Hd herum
6|Nach rechts
7|Nach links
8|Rechts kehrt
9|Links kehrt
10|Kehrt - HF nach links, Hund nach rechts|B: Kehrtwendung
11|270° rechts
12|270° links
13|360° rechts|B: 360° rechtsum
14*|Vor - %|Vorsitz + %
15|Tempo langsam
16|Tempo schnell
17|Tempo normal
18|Spirale rechts - Hund außen
19|Spirale links - Hund innen
20|Slalom einfach
21|Slalom hin und zurück
22|Figur 8 ohne Ablenkung
23|Halt-Hund umrundet HF-Halt
24|Halt- 1 Schritt vorwärts Halt
25*|Vorsitz - 1 Schritt rückwärts Vors - %|Vorsitz - 1 Schritt rückwärts + %
26|Kreisspirale - Hund außen
27|Kreisspirale - Hund innen
28|Loop rechts|B: 210° rechts
29|Loop links|B: 210° links
30|Sitz - Bogen nach rechts - Sitz|A: Sitz - Bogen rechts - Sitz
31|Sitz - Bogen nach links - Sitz|A: Sitz - Bogen links - Sitz
32*|Vorsitz - 1 Schritt rückwärts Platz - #|A: Vorsitz - 1 Schritt - Vorplatz + %
33|Zickzack rechts - links
34|Zickzack links - rechts
35|Halt - 1 Schritt vorwärts - Platz
36|Doppelkehrt - HF links, Hund rechts 2x|Doppelte Kehrtwendung
101|360° links|B: 360° linksum
102|In Bewegung - Schritt zur Seite - rechts|B: seitw. rechts
103|Halt - 90° rechts - vorw.
104|Halt - 90° links - vorw.
105|Halt - 90° rechts - Halt
106|Halt - 90° links - Halt
107|Sitz - 1 vw. Steh - 2 vw. Sitz - 3 vw. Platz|A: Halt - 1 Steh + 2 Sitz + 3 Platz
108*|Vor -1 Schr rw Vorst -2 Schr rw Vor -3 Schr rw Vorpl - %|B: Vorsitz - 1 Vorsteh, 2 Vorsitz, 3 Vorplatz + %
109|Anhalten - Platz
110|Halt - Schnell vorw. aus Sitz
111|Slalom einfach mit Ablenkung
112|180° Drehung rechts
113|180° Drehung links
114*|Vor - Schr seitw. rechts Vor - %|A: Vorsitz - seitw. rechts + %
115*|Vor - Schr seitw. links Vor - %|A: Vorsitz - seitw. links + %
116|Doppelkehrt - HF links, Hund rechts 2x|B: Doppelte Kehrtwendung
116|Anhalten Steh - 1 Schritt vorwärts - Steh|Steh - 1 Schritt vorwärts - Steh
117|Figur 8 mit Ablenkung
118|Anhalten Steh
119|Steh - 90° Drehung rechts - vorwärts
120|Steh - 90° Drehung links - vorwärts
121|180° Drehung rechts, 180° Drehung links|B: 180° rechts - 180° links - vorwärts
122|180° Drehung links, 180° Drehung rechts|B: 180° links - 180° rechts - vorwärts
123|Wechsel hinter HF in Bewegung
124|Sitz - Wechsel hinter HF - Sitz
125|Sitz - Wechsel vor HF - Sitz
126|Um die Pylone - Wechsel hinter HF|Pylone umrunden - Seitenwechsel hinter HF
127|90° rechts - 2 Schritte - Platz
128|90° links - 2 Schritte - Platz
129|90° rechts - 2 Schritte - Steh
130|90° links - 2 Schritte - Steh
201|Halt - 90° rechts - 1 Schritt - Halt|A: Halt - 90° rechts - Schritt - Halt
202|Halt - 90° links - 1 Schritt - Halt|A: Halt - 90° links - Schritt - Halt
203|Halt - 180° rechts - Halt
204|Halt - 180° links - Halt
205|Halt - 180° rechts - vorw.
206|Halt - 180° links - vorw.
207|Halt - Schritt zur Seite - rechts - Halt|A: Halt - seitw. rechts - Halt
208|Hund umrundet HF in Bewegung|B: Hd umrundet HF in Bewegung
209|Halt - Steh|A: Halt - Steh*
210|Halt - Steh - Sitz
211|Halt - Weggehen|Z: Halt - Weggehen +
212|Anhalten - Platz - Weggehen|Z: Anhalten - Platz - Weggehen +
213|Umdrehen - zurück zum Hd
214*|Umdrehen - Abruf in Vor - %|A: Umdrehen - Abruf in Vorsitz + %
215|Ohne Umdrehen - bei Fuß rufen|B: Ohne Umdrehen - Abruf bei Fuß
216|Umdrehen - Abrufen bei Fuß|B: Umdrehen - Abruf bei Fuß
217|Hd über Hürde - HF dicht neben her|B: Hd über Hürde - HF neben her
218|aus letzter Pos. - Weggehen Abruf über Hürde|Z: aus Pos. - Weggehen zum Abruf über Hürde +
219|Hd Kreis nach außen - aus Bewegung vorw.|B: Hd Linkskreis - aus Bewegung vorw.
220|Slalom hin und zurück - mit Ablenkung
221*|Vor - Steh 1,2,3 Schr rückw jew Vorst - %|Vor. - Steh 1,2,3 Schritte rückwärts - %|B: Vorsteh 1,2,3 Schritte rückwärts + %
222*|Vor- Schritt li. Vor- Schritt re. - Vor - %|Vorsitz- Schritt li.-Schritt. re. - Vor- %
223|Steh -90° Drehung rechts - Steh
224|Steh - 90° Drehung links - Steh
225|Steh - 180° Drehung rechts - vorwärts
226|Steh - 180° Drehung links - vorwärts
227|Steh - 1,2,3 Schritte vorwärts
228|Halt - 1 Schritt rw. - Halt|A: GSt - 1 Schritt rückwärts - GSt
229|Halt - Schritt zur Seite - links - Halt|A: Halt - seitw. links - Halt
230|Halt - 90° rechts - 1 Schritt - Abruf in Fußposition - Halt|A: Halt - 90° rechts - 1 Schritt - Abruf in GSt
231|Halt - 90° links - 1 Schritt - Abruf in Fußposition - Halt|A: Halt - 90° links - 1 Schritt - Abruf in GSt
232|Wendung - HF und Hund drehen aufeinander zu|B: Wendung - HF + Hd drehen aufeinander zu
233|Senden um die Pylone - bei Fuß|Um die Pylone schicken - zurück bei Fuß
234|In Bewegung - Schritt zur Seite - links
301|Halt - Bleib - im Winkel weggehen|Z: Halt - Bleib - im Winkel weggehen +
302*|Umdrehen - aus Winkel in Vor - %|A: Umdrehen - aus Winkel in Vorsitz + %
302|Hd über 2 Hürden - HF dicht neben her
303|Anhalten - Steh - Um Hd herum
304|Halt - Steh - Platz
305|Halt - Platz - Steh
306|Anhalten - Steh - 3 Schritte rückw. - vorw.
307|Anhalten - Steh - Weggehen|Z: Anhalten - Steh - Weggehen +
308*|Umdrehen - Abruf in Platz - Vor - %
309*|Umdrehen - Platz - Sitz - Abruf in Vor - %|A: Umdrehen - Platz - Sitz - Abruf in Vorsitz + %|A: Umdrehen - Platz - Sitz - Abruf in Vorsitz + &
310|Sitz aus Bewegung - Weggehen|Z: Sitz aus Bewegung - Weggehen +
311|Platz aus Bewegung - Weggehen|Z: Platz aus Bewegung - Weggehen +
312|Steh aus Bewegung - Weggehen|Z: Steh aus Bewegung - Weggehen +
313|Hd über Hürde - HF 1,8 m neben her
314|aus letzter Pos. - Weggehen zum Schrägabruf über Hürde|Z: aus Pos. - Weggehen zum versetzten Abruf über Hürde +|Z: aus Pos. - Weggehen zum Schrägabruf über Hürde +
315|Hd Außenkreis - HF Außenkreis - vw.|B: aus Bew.: Hd Außenkreis - Mensch Außenkreis - vorw.|B: aus Bewegung: Hd Außenkreis - Mensch Außenkreis - vorw.
316|Steh - 180° Drehung rechts - Steh
317|Steh - 180° Drehung links - Steh
318|Anhalten Steh - Hund umrundet HF - Steh
319*|Ohne umdrehen Abruf ins Vorsitz - %|B: Ohne umdrehen Abruf ins Vorsitz + %
320|Umdrehen - Abruf in Platz - zurück zum Hund
321|Umdrehen - Abruf in Platz - Abruf bei Fuß
322|Umdrehen - Platz aus Entf. -Sitz aus Enf. - zurück zum Hund
323*|Halt - Wegrennen - Abruf in Vor - %
324|Senden zur Pylone - Steh|B: Sende zur Pylone - Steh
325|Wechsel 180° rechts
326|Wechsel 180° links
327|In Bewegung - Seitenwechsel vor HF|B: In Bewegung - Seitenwechsel vor dem HF
328|Wendung - HF und Hund drehen voneinander weg
329|Steh - Bleib - im Winkel weggehen
330|Sitz aus Bewegung - Um Hd herum
331|Platz aus Bewegung - Um Hd herum
332|Steh aus Bewegung - Um Hd herum`;
  let TL = null;
  const texte = () => TL = TL || TEXTE.split('\n').flatMap(l => { const [c, ...T] = l.split('|'), o = []; for (const t of T) for (const [e, a, b] of c.endsWith('*') ? [['a', 'Hd rechts rum - Halt', 'Hund rechts rum Halt'], ['b', 'Hd links rum - Halt', 'Hund links rum Halt'], ['c', 'Hd rechts rum - vorw.', 'Hund rechts rum vorwärts'], ['d', 'Hd links rum - vorw.', 'Hund links rum vorwärts']] : [['']]) { const s = t.replace('%', a).replace('#', b).replace('&', (a || '').replace('rechts', 're.').replace('links', 'li.')), k = c.replace('*', '') + e; o.push({ c: k, s }); if (!/^[ABZ]: /.test(s)) o.push({ c: k, s: 'B: ' + s, old: true }); } return o; });
  // Zeile als Graubild: Nummer mittig 0,38 m, Text ab 0,92 m vom linken Rand, dahinter 1 m Luft. k: Punkte je Meter, q: Unschärfe in Metern
  let RC = null; function rowForm(c, s, k, q, em, sx = 1) {
    const S = 4, H = Math.round(.36 * k), cv = RC = RC || document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }), font = `${em * k * S}px Tabelle,Calibri,Carlito,sans-serif`; x.font = font; const tw = x.measureText(s).width / S / k, W = Math.round((.92 + tw + .8) * k * sx);
    cv.width = W * S; cv.height = H * S; x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff'; x.font = font; x.textBaseline = 'alphabetic'; x.setTransform(sx, 0, 0, 1, 0, 0); const y = (H / 2 + em * k * .315) * S; x.textAlign = 'center'; x.fillText(c, .38 * k * S, y); x.textAlign = 'left'; x.fillText(s, .92 * k * S, y);
    const d = x.getImageData(0, 0, cv.width, cv.height).data; let b = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let v = 0; for (let m = 0; m < S; m++) for (let n = 0; n < S; n++) v += d[((j * S + m) * cv.width + i * S + n) * 4]; b[j * W + i] = v; }
    b = blur(b, W, H, q * k); let m = 0; for (const v of b) m += v; m /= b.length; let e = 0; for (let i = 0; i < b.length; i++) { b[i] -= m; e += b[i] * b[i]; } e = Math.sqrt(e) || 1; for (let i = 0; i < b.length; i++) b[i] /= e; return { b, W, H, c, s };
  }
  function blur(b, W, H, q) { if (q < .3) return b; const R = Math.ceil(q * 2.5), K = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / 2 / q / q)), ks = K.reduce((a, c) => a + c, 0), o = new Float32Array(b.length), p = new Float32Array(b.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let j = -R; j <= R; j++) { const u = x + j; if (u >= 0 && u < W) v += K[j + R] * b[y * W + u]; } o[y * W + x] = v / ks; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let j = -R; j <= R; j++) { const u = y + j; if (u >= 0 && u < H) v += K[j + R] * o[u * W + x]; } p[y * W + x] = v / ks; } return p; }
  // Ausschnitt der Tabelle in k Punkten je Meter, um die Neigung a geschert, mit Summenbildern
  function strip(g, W, H, K, X, Y, w, h, k, a) {
    const n = Math.round(w * k), m = Math.round(h * k), b = new Float32Array(n * m), S = new Float64Array((n + 1) * (m + 1)), Q = new Float64Array((n + 1) * (m + 1)), z = K / k, r = Math.max(1, Math.round(z)); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let v = 0; for (let e = 0; e < r; e++) for (let d = 0; d < r; d++) { const x = X + (i + (d + .5) / r) * z - .5, y = Y + (j + (e + .5) / r) * z - .5 + a * i * z, p = Math.floor(x), q = Math.floor(y); if (p < 0 || q < 0 || p >= W - 1 || q >= H - 1) continue; const f = x - p, t = y - q, s = q * W + p; v += (g[s] * (1 - f) + g[s + 1] * f) * (1 - t) + (g[s + W] * (1 - f) + g[s + W + 1] * f) * t; } b[j * n + i] = v / r / r; }
    for (let j = 0; j < m; j++) { let s = 0, q = 0; for (let i = 0; i < n; i++) { const v = b[j * n + i]; s += v; q += v * v; S[(j + 1) * (n + 1) + i + 1] = S[j * (n + 1) + i + 1] + s; Q[(j + 1) * (n + 1) + i + 1] = Q[j * (n + 1) + i + 1] + q; } } return { b, n, m, S, Q, k };
  }
  function fits(P, T, x, y) { const { b, n, m, S, Q } = P, { W, H } = T; if (x < 0 || y < 0 || y + H > m) return 0; const w = W; if (x + W > n) return 0; const A = (M) => M[(y + H) * (n + 1) + x + w] - M[y * (n + 1) + x + w] - M[(y + H) * (n + 1) + x] + M[y * (n + 1) + x], c = w * H, s = A(S), e = A(Q) - s * s / c; if (e < c * 9) return 0; const t = T.b, w4 = w - 3; if (Kern.on) return Kern.dot(b, y * n + x, n, t, w, H) / Math.sqrt(e); let v = 0, v1 = 0, v2 = 0, v3 = 0; for (let j = 0; j < H; j++) { const p = (y + j) * n + x, q = j * W; let i = 0; for (; i < w4; i += 4) { v += b[p + i] * t[q + i]; v1 += b[p + i + 1] * t[q + i + 1]; v2 += b[p + i + 2] * t[q + i + 2]; v3 += b[p + i + 3] * t[q + i + 3]; } for (; i < w; i++) v += b[p + i] * t[q + i]; } return (v + v1 + (v2 + v3)) / Math.sqrt(e); }
  // k: Punkte je Meter, MAX: weiter rechts beginnt die nächste Spalte
  const trim = (T, w) => { if (T.W <= w) return T; const b = new Float32Array(w * T.H); let m = 0, e = 0; for (let j = 0; j < T.H; j++) for (let i = 0; i < w; i++) m += b[j * w + i] = T.b[j * T.W + i]; m /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= m; e += b[i] * b[i]; } e = Math.sqrt(e) || 1; for (let i = 0; i < b.length; i++) b[i] /= e; return { ...T, b, W: w }; };
  const FORM = new Map(), form = (c, s, k, q, em, max, sx = 1) => { const id = [c, s, k, q, em, sx.toFixed(3)].join('|'); let T = FORM.get(id); if (!T) { if (FORM.size > 5000) FORM.clear(); FORM.set(id, T = rowForm(c, s, k, q, em, sx)); } return trim(T, Math.round(max * k)); };
  // Muster in der Breite strecken, ohne es neu zu zeichnen
  function stretch(T, sx) { const W = Math.round(T.W * sx), b = new Float32Array(W * T.H); let m = 0, e = 0; for (let i = 0; i < W; i++) { const x = Math.min(T.W - 1.001, Math.max(0, (i + .5) / sx - .5)), p = x | 0, f = x - p; for (let j = 0; j < T.H; j++) m += b[j * W + i] = T.b[j * T.W + p] * (1 - f) + T.b[j * T.W + p + 1] * f; } m /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= m; e += b[i] * b[i]; } e = Math.sqrt(e) || 1; for (let i = 0; i < b.length; i++) b[i] /= e; return { ...T, b, W }; }
  function tableText2(im, f) {
    const K = (f.x1 - f.x0) / f.w, W = im.width, H = im.height, h = Math.min(8.4, (H - f.y1) / K), T0 = performance.now(), dbg = window.DBG; if (h < 1.5) return null;
    const g = Float32Array.from(ink(im, Math.round(K * .7))), EM = .3, all = texte(), kc = 16, k2 = Math.min(50, Math.max(32, K)), few = all.map((_, i) => i).filter(i => !/[bcd]$/.test(all[i].c)), clock = {};
    let pick = few; const read = (X, far) => {
      const max = X === 0 ? 8.8 : Math.min(8.8, (W - f.x0) / K - X - 2), c = { X, max, rows: [], Q: new Map() }; if (max < 3) return c;
      c.strip = (k, a) => { const id = k + ':' + a.toFixed(3); if (!c.Q.has(id)) c.Q.set(id, strip(g, W, H, K, f.x0 + (X + .5) * K, f.y1 - .3 * K, max + 1.6, h + .3, k, a)); return c.Q.get(id); };
      const S = [], pass = (sx, As) => { const F = pick.map(i => trim(stretch(form(all[i].c, all[i].s, kc, .04, EM, 99), sx), Math.round(max * kc))); for (const a of As) { const P = c.strip(kc, a); for (let y = 0; y + 6 < P.m; y++) { let b = { v: 0 }; F.forEach((T, i) => { for (let x = 0; x <= far; x += 2) { const v = fits(P, T, x, y); if (v > b.v) b = { v, x: x / kc, y: y / kc, i: pick[i], a, sx }; } }); if (b.v > .4) S.push(b); } } };
      const AS = [-.05, -.025, 0, .025, .05]; pass(1, AS); const wa = AS.map(a => S.reduce((s, b) => s + (b.a === a ? Math.max(0, b.v - .55) : 0), 0)), k0 = wa.indexOf(Math.max(...wa)), A2 = [AS[k0], AS[Math.max(0, Math.min(4, (wa[k0 - 1] || 0) > (wa[k0 + 1] || 0) ? k0 - 1 : k0 + 1))]]; pass(.92, A2); pass(1.08, A2);
      for (const b of S.sort((p, q) => q.v - p.v)) if (!c.rows.some(r => Math.abs(r.y + r.a * 1.5 - b.y - b.a * 1.5) < .3)) c.rows.push(b); c.rows.sort((p, q) => p.y - q.y); return c;
    };
    // Zweite Spalte 10 oder 11 m weiter. Ältere Vordrucke setzen vor den Text einen Buchstaben („B: “): einmal erkannt, gilt das für den ganzen Plan
    const A = read(0, 22), so = A.rows.filter(r => r.v > .68); if (so.length > 3) { const n = so.filter(r => /^[ABZ]: /.test(all[r.i].s)).length; if (n > so.length * .8) pick = few.filter(i => /^[ABZ]: /.test(all[i].s)); else if (n < so.length * .2) pick = few.filter(i => !/^[ABZ]: /.test(all[i].s)); }
    const B = read(10, 34), D = read(20, 22), cols = [A, B, D].filter((c, j) => j < 1 || c.rows.filter(r => r.v > .64).length > (j > 1 ? 1 : 0)); clock.grob = performance.now() - T0 | 0;
    // Zeilenabstand: über alle Spalten gleich. Von Zeile zu Zeile gezählt, so darf sich das Papier wölben. mid: Höhe der Zeile 1,5 m weiter rechts
    const mid = r => r.y + r.a * 1.5, strong = cols.map(c => c.rows.filter(r => r.v > .62)), gaps = strong.flatMap(l => l.slice(1).map((r, i) => mid(r) - mid(l[i]))); if (gaps.length < 3) return null;  let G = { s: -1 }; for (let p = .34; p <= .66; p += .004) { const s = gaps.reduce((a, d) => { const n = Math.max(1, Math.round(d / p)); return a + Math.max(0, 1 - Math.abs(d - n * p) / .08) / n; }, 0) + p * .1; if (s > G.s) G = { s, p }; }
    const Q0 = [.025, .045], base = (t, q) => form(t.c, t.s, k2, q, EM, 99);
    // Kandidat an die Zeile anlegen: Lage, Schräge und Breite so lange nachstellen, bis es nicht besser wird
    const lay = (c, t, p, q, deep) => {
      const SC = lay.S = lay.S || new Map(), T = sx => { const id = t.c + t.s + q + sx.toFixed(2) + c.max.toFixed(1); if (!SC.has(id)) { if (SC.size > 3000) SC.clear(); SC.set(id, trim(stretch(base(t, q), sx), Math.round(c.max * k2))); } return SC.get(id); }, val = (x, y, a, sx) => fits(c.strip(k2, a), T(sx), x, y);
      let b = { x: Math.round(p.x * k2), y: Math.round(p.y * k2), a: Math.round(p.a / .0125) * .0125, sx: Math.round(p.sx / .02) * .02, v: -1 }; const o = b; for (let v = -4; v <= 4; v += 2) for (let u = -4; u <= 4; u += 2) { const w = val(o.x + u, o.y + v, o.a, o.sx); if (w > b.v) b = { ...o, x: o.x + u, y: o.y + v, v: w }; }
      for (let go = 0; go < (deep ? 12 : 6); go++) { const s = b; for (const [u, v, a, e] of [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, -1, 1, 0], [0, 1, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1], [2, 0, 0, -1], [-2, 0, 0, 1], [2, 0, 0, 0], [-2, 0, 0, 0]]) { const n = { x: s.x + u, y: s.y + v, a: s.a + a * .0125, sx: s.sx + e * .02 }; if (n.sx < .85 || n.sx > 1.15 || Math.abs(n.a) > .08) continue; n.v = val(n.x, n.y, n.a, n.sx); if (n.v > b.v) b = n; } if (b === s) break; }
      return { v: b.v, x: b.x / k2, y: b.y / k2, a: b.a, sx: b.sx };
    };
    const line = (c, p, q) => {       // eine Zeile lesen: erst alle Texte an der groben Stelle, dann die Besten genau
      const P = c.strip(24, p.a), l = all.map((t, i) => { const T = trim(stretch(form(t.c, t.s, 24, .035, EM, 99), p.sx), Math.round(c.max * 24)); let b = { v: 0, t }; for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) { const v = fits(P, T, Math.round(p.x * 24) + x, Math.round(p.y * 24) + y); if (v > b.v) b = { v, t }; } return b; }).sort((a, b) => b.v - a.v); if (!(l[0].v > .35)) return null;
      const o = []; let z = null; for (const { t } of l.slice(0, 14)) { const r = lay(c, t, z || p, q, !z); if (!z || r.v > z.v) z = r; o.push({ ...r, t }); } if (o.some(q => q.t.old)) for (const r of o.filter(q => q.t.old).sort((a, b) => b.v - a.v).slice(0, 5)) for (const b of ['A: ', 'Z: ']) { const t = { ...r.t, s: b + r.t.s.slice(3) }; o.push({ ...lay(c, t, r, q), t }); }
      // Zusatzbuchstabe: alle vier Fassungen desselben Schilds
      for (const r of o.sort((a, b) => b.v - a.v).slice(0, 3)) if (/[a-d]$/.test(r.t.c)) for (const t of all) if (t !== r.t && t.c.slice(0, -1) === r.t.c.slice(0, -1) && !o.some(q => q.t === t)) o.push({ ...lay(c, t, r, q), t });
      const u = []; for (const r of o.sort((a, b) => b.v - a.v)) if (!u.some(q => q.c === r.t.c)) u.push({ ...r, c: r.t.c, s: r.t.s }); const v0 = u[0].v;
      // knapp: Ziffern und Satzende noch einmal für sich, jedes darf ein wenig verrutscht sein
      const near = u.filter(r => v0 - r.v < .12).slice(0, 8); if (near.length > 1) {
        const sub = (t, w, r, x, al) => { const T = partForm(t, w, k2, q, EM, al, r.sx), S = c.strip(k2, r.a), d = Math.round(.06 * k2); let b = 0; for (let v = -d; v <= d; v++) for (let e = -d; e <= d; e++) b = Math.max(b, fits(S, T, Math.round((r.x + x * r.sx) * k2) + e, Math.round(r.y * k2) + v)); return b; };
        for (const r of near) { const w = wide(r.s, EM), n = Math.min(1.1, w); r.d = sub(r.c, .76, r, 0, 'center'); r.e = (.92 + w + .25) * r.sx < c.max ? sub(r.s.slice(-14), n + .25, r, .92 + w - n, 'end') : r.v; r.r = r.v + .4 * r.d + .25 * r.e; } near.sort((a, b) => b.r - a.r); near.forEach(r => { r.v = Math.max(.01, v0 - (near[0].r - r.r) / 1.65); }); }
      return { l: [...near, ...u.filter(r => !near.includes(r))].sort((a, b) => b.v - a.v), p: near[0], v: v0 };
    };
    // Schärfe des Bildes an den klarsten Zeilen bestimmen
    const top = strong.flatMap((l, j) => l.map(r => ({ r, c: cols[j] }))).sort((a, b) => b.r.v - a.r.v).slice(0, 4); let q = Q0[0], qv = 0; for (const s of [.018, .03, .045, .065]) { const v = top.reduce((a, { r, c }) => a + lay(c, all[r.i], r, s, true).v, 0); if (v > qv) { qv = v; q = s; } }
    cols.forEach((c, j) => {
      const l = strong[j], got = new Map(); c.L = new Map(); if (!l.length) return; const b = l.reduce((p, r) => r.v > p.v ? r : p), at = l.indexOf(b), end = h - .15; got.set(0, b);
      for (const s of [1, -1]) { let p = b, n = 0; for (let i = at + s; i >= 0 && i < l.length; i += s) { const d = s * (mid(l[i]) - mid(p)), m = Math.round(d / G.p); if (m < 1 || Math.abs(d - m * G.p) > .07 + m * .03) continue; n += s * m; p = l[i]; got.set(n, p); } }
      for (const [n, p] of got) c.L.set(n, line(c, p, q)); const K0 = [...got.keys()].sort((a, b) => a - b);
      // Lücken und Enden mit der Lage der Nachbarzeile
      const fill = (n, m) => { const r = c.L.get(m); if (!r) return; const p = { ...r.p, y: r.p.y + (n - m) * G.p }; if (p.y < 0 || p.y > end) return; const z = line(c, p, q); if (z) c.L.set(n, z); };
      for (let i = 1; i < K0.length; i++) for (let n = K0[i - 1] + 1; n < K0[i]; n++) fill(n, n - 1); for (let n = K0[0] - 1; n > K0[0] - 4 && c.L.has(n + 1); n--) fill(n, n + 1); for (let n = K0[K0.length - 1] + 1; n < K0[0] + 12 && c.L.has(n - 1); n++) fill(n, n - 1);
    });
    // Unbekannter Wortlaut (neue Schilder, anderer Vordruck): dann zählt nur die Nummer selbst, gemessen an der Spaltenlage der klaren Zeilen
    const NR = [...new Set(all.flatMap(t => [t.c, t.c.replace(/[a-d]$/, '')]))]; for (const c of cols) { if (!c.L) continue; const ok = [...c.L.values()].filter(r => r && r.v > .78); if (ok.length < 3) continue; const x = med(ok.map(r => r.p.x)), sx = med(ok.map(r => r.p.sx)), at = (r, t) => { const T = partForm(t, .76, k2, q, EM, 'center', sx), S = c.strip(k2, r.p.a), d = Math.round(.06 * k2); let b = 0; for (let v = -d; v <= d; v++) for (let e = -d; e <= d; e++) b = Math.max(b, fits(S, T, Math.round(x * k2) + e, Math.round(r.p.y * k2) + v)); return b; };
      for (const r of c.L.values()) if (r && r.v < .84) { const n = NR.map(t => ({ c: t, z: at(r, t) })).sort((a, b) => b.z - a.z), was = n.find(o => o.c === r.l[0].c); if (dbg) console.log('RW text nur Zahl', r.l[0].c, r.v.toFixed(2), was.z.toFixed(2), n.slice(0, 3).map(o => o.c + ' ' + o.z.toFixed(2)).join(' ')); if (n[0].z > .7 && n[0].z - was.z > (n[0].z > .9 ? .008 : .06)) { const b = n[0].c.replace(/[a-d]$/, ''), k = r.l.filter(o => o.c.replace(/[a-d]$/, '') === b), z = n.filter(o => o.c !== b && o.c.replace(/[a-d]$/, '') === b), c = /[a-d]$/.test(n[0].c) ? n[0].c : k.length ? k[0].c : z.length && z[0].z > n[0].z - .03 ? z[0].c : b; r.l = [{ c, v: .7, s: '' }, ...n.slice(1, 4).filter(o => o.c !== c).map(o => ({ c: o.c, v: .7 - Math.max(.005, n[0].z - o.z), s: '' })), { c: r.l[0].c, v: .64, s: '' }]; r.v = Math.min(r.v, .71); r.zahl = true; } } }
    clock.fein = performance.now() - T0 | 0;
    // Stationsnummern links davor: je Spalte laufen sie lückenlos nach unten, die nächste Spalte zählt weiter
    const num = (c, p, n) => { const T = partForm(String(n), .5, k2, q, EM, 'center', p.sx), P = c.N = c.N || new Map(), a = p.a.toFixed(3); if (!P.has(a)) P.set(a, strip(g, W, H, K, f.x0 + (c.X - .5) * K, f.y1 - .3 * K - p.a * K, 2.4, h + .3, k2, p.a)); const S = P.get(a); let b = 0; for (let v = -4; v <= 4; v++) for (let u = -8; u <= 8; u++) b = Math.max(b, fits(S, T, Math.round((1 + p.x + (.38 - 1 - .25) * p.sx) * k2) + u, Math.round(p.y * k2) + v)); return b; };
    const O = cols.map(c => { const R = [...c.L].filter(([, r]) => r).sort((a, b) => a[0] - b[0]); c.R = R; const N = R.map(([, r]) => { const o = []; for (let n = 1; n <= 30; n++) o[n] = num(c, r.p, n); return o; }), l = []; if (!R.length) return l; const i0 = R[0][0];
      for (let o = 1 - i0 - 3; o <= 29 - i0; o++) for (let i = 0; i < R.length; i++) { if (R[i][0] + o < 1) continue; let t = 0; for (let e = i; e < R.length && R[e][0] + o <= 30; e++) { if (e > i) t -= (R[e][0] - R[e - 1][0] - 1) * .25; t += (N[e][R[e][0] + o] - .45) + (R[e][1].v - .6) * 2; l.push({ o, s: t, i, e, a: R[i][0] + o, b: R[e][0] + o }); } } return l.sort((a, b) => b.s - a.s).slice(0, 200); });
    let best = { s: 0 }; const walk = (j, l, s) => { if (j === cols.length) { const v = l.filter(Boolean); if (v.length === 3) { const p = v[1].a - v[0].a, r = v[2].a - v[1].a; if (p > 4 && p < 9 && (p === r || p === r + 1 && p > 7 && v[0].a === 1)) s += .8; } if (s > best.s) best = { s, l }; return; } walk(j + 1, [...l, null], s); const p = l.filter(Boolean).pop(); for (const c of O[j]) { const gap = p ? c.a - p.b - 1 : c.a - 1; if (gap < 0 || gap > 7) continue; walk(j + 1, [...l, c], s + c.s - Math.min(gap, 6) * .1); } }; walk(0, [], 0);
    if (dbg) cols.forEach((c, j) => console.log('RW text zahl', c.X, O[j].slice(0, 4).map(q => `${q.a}-${q.b} ${q.s.toFixed(2)}`).join('  ')));
    if (!best.l) return null; const out = {}; cols.forEach((c, j) => { const w = best.l[j]; if (w) for (let i = w.i; i <= w.e; i++) { const [m, r] = c.R[i], n = m + w.o, l = r.l, d = l[1] ? l[0].v - l[1].v : 1; out[n] = { n, s: 1, v: r.v, c: l[0].c, cs: .95, d: r.v < .72 ? Math.min(d, .02) : d, ...(l[0].c === '116' && /^(B: )?Doppel/.test(l[0].s) && { old: 'B-036' }), text: true, h: K * .2, x: 0, y: 0, box: { x: f.x0 + (c.X + .5 + r.p.x) * K, y: f.y1 - .3 * K + r.p.y * K, a: r.p.a, K, w: c.max * r.p.sx }, alt: l.filter(o => l[0].v - o.v < .08).slice(0, 6).map(o => ({ c: o.c, p: (l[0].v - o.v) * 1.5 })) }; if (dbg) console.log('RW text', n, l.slice(0, 3).map(o => o.c + ' ' + o.v.toFixed(2) + (o.r ? ` (${o.d.toFixed(2)} ${o.e.toFixed(2)})` : '')).join('  '), l[0].s, 'sx', r.p.sx.toFixed(2), 'a', r.p.a.toFixed(3), 'y', r.p.y.toFixed(2)); } });
    if (dbg) console.log('RW text raster', G.p.toFixed(2), 'q', q, JSON.stringify(clock), (performance.now() - T0 | 0) + 'ms', best.s.toFixed(2), best.l.map(w => w ? w.a + '-' + w.b : '-').join(' ')); return out;
  }
  const wide = (s, em) => { const x = (RC = RC || document.createElement('canvas')).getContext('2d'); x.font = `${em * 200}px Tabelle,Calibri,Carlito,sans-serif`; return x.measureText(s).width / 200; };
  const numForm = (t, k, sx) => partForm(t, .5, k, .035, .3, 'center', sx);
  const NF = new Map(); function partForm(t, w, k, q, em, al, sx = 1) { const id = [t, w.toFixed(3), k, q, em, al, sx.toFixed(3)].join('|'); if (NF.has(id)) return NF.get(id); if (NF.size > 3000) NF.clear(); const S = 4, W = Math.round(w * k * sx), H = Math.round(.36 * k), cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }); cv.width = W * S; cv.height = H * S; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff'; x.font = `${em * k * S}px Tabelle,Calibri,Carlito,sans-serif`; x.textAlign = al; x.setTransform(sx, 0, 0, 1, 0, 0); x.fillText(t, al === 'end' ? (w - .25) * k * S : w * k * S / 2, (H / 2 + em * k * .315) * S); const d = x.getImageData(0, 0, cv.width, cv.height).data; let b = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let v = 0; for (let m = 0; m < S; m++) for (let n = 0; n < S; n++) v += d[((j * S + m) * cv.width + i * S + n) * 4]; b[j * W + i] = v; } b = blur(b, W, H, q * k); let m = 0, e = 0; for (const v of b) m += v; m /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= m; e += b[i] ** 2; } e = Math.sqrt(e); for (let i = 0; i < b.length; i++) b[i] /= e; const T = { b, W, H }; NF.set(id, T); return T; }
  function tableAt(im, f, cut) {
    const W = im.width, H = im.height, D = im.data, Y = Math.max(0, Math.round(f.y1 - 2)), h = H - Y; if (h < 20) return {}; const m = new Uint8Array(W * h); for (let i = 0; i < W * h; i++) { const k = (i + Y * W) * 4, l = D[k] * .3 + D[k + 1] * .59 + D[k + 2] * .11; m[i] = f.ink ? f.ink[i + Y * W] : Math.max(0, Math.min(200, 215 - l)); }
    const seen = new Uint8Array(W * h), st = new Int32Array(W * h), C = []; for (let k = 0; k < m.length; k++) { if (seen[k] || m[k] < cut) continue; let n = 0, x0 = W, x1 = 0, y0 = h, y1 = 0; st[n++] = k; seen[k] = 1; while (n) { const q = st[--n], x = q % W, y = q / W | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const p of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (p > 0 && p < m.length && !seen[p] && m[p] >= cut) { seen[p] = 1; st[n++] = p; } } const b = y1 - y0 + 1, a = x1 - x0 + 1; if (b > 6 && b < (f.big || W / 30) && a < b * 4) C.push({ x0, x1: x1 + 1, y0, y1: y1 + 1, h: b, w: a }); }
    if (C.length < 10) return {}; const get = (x, y) => x < 0 || y < 0 || x >= W || y >= h ? 0 : m[y * W + x], F = digitForms(), out = {}, L = [];
    for (const c of C) { const n = Math.max(1, Math.round(c.w / c.h / .64)); if (n > 3) continue; for (let i = 0; i < n; i++) { const a = c.x0 + c.w * i / n, b = c.x0 + c.w * (i + 1) / n, S = shape(get, a, c.y0, b, c.y1), v = {}; if (f.ink) { const q = window.Digits(S.v, S.r); for (let d = 0; d < 15; d++) v['0123456789abcde'[d]] = q[d]; } else for (const t of F) { let q = 0; for (let z = 0; z < t.v.length; z++) q += t.v[z] * S.v[z]; q -= Math.min(.5, Math.abs(S.r - t.r) * .45); if (!(v[t.d] > q)) v[t.d] = q; } L.push({ x0: a, x1: b, y: c.y1, h: c.h, v }); } }
    // Ziffern zu Zeichenketten verbinden
    L.sort((a, b) => a.x0 - b.x0); const used = new Set(), W2 = []; for (const a of L) { if (used.has(a)) continue; const w = [a]; used.add(a); for (;;) { const l = w[w.length - 1], b = L.find(q => !used.has(q) && q.x0 >= l.x1 - 1 && q.x0 - l.x1 < l.h * .42 && Math.abs(q.y - l.y) < l.h * .25 && Math.abs(q.h - a.h) < a.h * .45); if (!b) break; w.push(b); used.add(b); } W2.push({ w, x0: a.x0, x1: w[w.length - 1].x1, y: a.y, h: a.h }); }
    if (f.ink) return W2;
    const num = NUM, alt = codeList();
    const A = [], taken = new Set(); for (const a of W2) { if (a.w.length > 2 || taken.has(a)) continue; let n = 0, s = 0; for (let k = 1; k <= 30; k++) { const v = num(a.w, String(k)); if (v > s) { s = v; n = k; } } if (s < .62) continue; const b = W2.filter(q => q !== a && Math.abs(q.y - a.y) < a.h * .5 && q.x0 > a.x1 + a.h * .9 && q.x0 - a.x1 < a.h * 9).sort((p, q) => p.x0 - q.x0)[0]; if (!b || b.w.length > 4) continue; let c = null, cs = 0, c2 = 0; for (const [t, E] of alt) for (const e of E) { const v = num(b.w, t + e) - (e ? .03 : 0) - (t[0] === '0' ? .08 : 0); if (v > cs) { c2 = cs; cs = v; c = t + e; } else if (v > c2) c2 = v; } if (cs > .6) { taken.add(b); A.push({ n, s, c, cs, d: cs - c2, h: a.h, x: a.x0, y: a.y }); } }
    for (const a of A.sort((p, q) => q.s + q.cs - p.s - p.cs)) if (!out[a.n]) out[a.n] = a;
    return out;
  }
  // Schrift gegen ihren eigenen Untergrund messen: gelb oder blau hinterlegte Zeilen zählen dann wie weiße
  function ink(im, B, blue) {      // blue: hellblaue Schrift, die ist nur im Rotauszug kräftig
    const W = im.width, H = im.height, g = gray(im); if (blue) for (let i = 0; i < g.length; i++) g[i] = Math.min(g[i], im.data[i * 4]); const nx = Math.ceil(W / B), ny = Math.ceil(H / B), b = new Float32Array(nx * ny), o = new Uint8Array(W * H); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const h = new Uint16Array(256); let n = 0; for (let j = Math.max(0, y * B - (B >> 1)); j < Math.min(H, (y + 1.5) * B); j += 2) for (let i = Math.max(0, x * B - (B >> 1)); i < Math.min(W, (x + 1.5) * B); i += 2) { h[g[j * W + i]]++; n++; } n *= .3; let t = 255; while (t > 0 && (n -= h[t]) > 0) t--; b[y * nx + x] = Math.max(40, t); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(nx - 1.001, x / B - .5)), v = Math.max(0, Math.min(ny - 1.001, y / B - .5)), i = u | 0, j = v | 0, p = u - i, q = v - j, i2 = Math.min(nx - 1, i + 1), j2 = Math.min(ny - 1, j + 1), w = (b[j * nx + i] * (1 - p) + b[j * nx + i2] * p) * (1 - q) + (b[j2 * nx + i] * (1 - p) + b[j2 * nx + i2] * p) * q; o[y * W + x] = Math.max(0, Math.min(200, (w * .94 - g[y * W + x]) / w * 235)); } return o;
  }
  // Tabelle rechts neben dem Feld: Ausschnitt wie eine Tabelle darunter lesen
  // Neben dem Blatt liegt der Tisch: dort aufhören, sonst wird Holzmaserung zu Ziffern
  function sheet(im, X) { const B = 12, D = im.data, y1 = Math.min(im.height, Math.round(im.height * .6)); let bad = 0; for (let x = X; x + B < im.width; x += B) { let n = 0, k = 0; for (let y = 4; y < y1; y += 4) for (let i = 0; i < B; i += 3) { const q = (y * im.width + x + i) * 4; n++; if (Math.min(D[q], D[q + 1], D[q + 2]) > 165) k++; } if (k < n * .35) { if (++bad > 2) return x - 3 * B; } else bad = 0; } return im.width; }
  function beside(im, f) { const X = Math.round(f.x1 + 3), w = sheet(im, X) - X; if (w < 60) return {}; const d = new Uint8ClampedArray(w * im.height * 4); for (let y = 0; y < im.height; y++) d.set(im.data.subarray((y * im.width + X) * 4, (y * im.width + X + w) * 4), y * w * 4); const c = { data: d, width: w, height: im.height }, k = (f.x1 - f.x0) / f.w; return tableImage(c, { y1: 2, big: k * .8, ink: ink(c, Math.round(k * .7)) }); }
  // Zwei Leser für dieselbe Tabelle: die Ziffern (gut bei großen Bildern) und der ganze Text (gut bei kleinen). Sind sie sich im Großen einig, ergänzen sie sich, sonst zählt der, dessen Zeilen klarer sind
  const same = (a, b) => { const n = c => String(c).replace(/^0+/, '').replace(/^214(?=[a-e])/, '302').replace(/^116$/, '36'); return n(a) === n(b); };
  // Aus dem Text kennt man die Nummern: „Vielleicht-Nummern“ würden auf unscharfen Fotos nur fremde Stellen anziehen
  const slim = t => { for (const n in t) { if (t[n].alt) t[n].near = t[n].alt.map(o => o.c); delete t[n].alt; } return t; };      // near: nur zum Vorschlagen beim Prüfen
  function merge(a, b) {
    if (!b) return a; const A = Object.keys(a), B = Object.keys(b), clear = B.filter(n => b[n].v > .7).length; if (clear < 4) return a; if (A.length && Object.values(a)[0].rows) return slim(b);
    const both = B.filter(n => a[n] && a[n].cs > .45), ok = both.filter(n => same(a[n].c, b[n].c)).length; if (both.length < 3 || ok < both.length * .5) return clear >= Math.max(5, B.length * .4) || A.length < 5 ? slim(b) : a;
    const top = Math.max(...B.filter(n => b[n].v > .62).map(Number), ...A.filter(n => a[n].cs > .55).map(Number)), o = {}; for (let n = 1; n <= top; n++) { const p = a[n], q = b[n]; if (!p && !q) continue; if (!p || !q) { o[n] = p || q; continue; } if (same(p.c, q.c)) { o[n] = { ...q, cs: Math.max(p.cs, q.cs), d: Math.max(.08, p.d, q.d) }; continue; }
      const old = p.cs > .75 && p.d > .03 && !(q.v > .75 && q.d > .06) || q.v < .62 && p.cs > .55 || q.v < .7 && p.cs > .7 || q.v < .72 && q.d < .08 || (q.alt || []).some(z => z.p < .1 && same(z.c, p.c)), both2 = old && (q.alt || []).some(z => z.p < .1 && same(z.c, p.c)), w = old ? p : q, l = old ? q : p; o[n] = { ...w, ...(q.box && { box: q.box }), d: Math.min(w.d, .05), ...(both2 && { text: true, v: .7 }), alt: [{ c: w.c, p: 0 }, ...(w.alt || []).filter(z => z.c !== w.c && z.c !== l.c).map(z => ({ c: z.c, p: z.p })), { c: l.c, p: .06 }] }; }
    let e = 0; for (let n = 1; n <= top; n++) if (o[n] && (n - e < 2 || o[n + 1] || n - e < 9 && o[n - 1])) e = n; for (const n in o) if (+n > e) delete o[n]; return slim(o);
  }
  /* Mehrere Durchgänge desselben Fotos stimmen ab. Für jede Station sind alle gefundenen Stellen Kandidaten; gewählt wird der Weg über alle
   * Stationen, der viele Stimmen bekommt, keine Stelle doppelt belegt und keine weiten Sprünge macht. Ein bloßer Nummernkreis (ring) zählt kaum. Nur wo der erste sicher war und der zweite dieselbe Stelle findet (oder den Nummernkreis gleich daneben), gilt ein Schild als sicher */
  function unite(runs, exact, W = { foto: 1, twin: .8, jump: .15, far: 5, own: .5, same: 1.5, near: 3.5, seat: .45 }) {
    runs = runs.filter(r => r && r.obs.length); if (runs.length < 2) return runs[0] || null;
    const D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), by = runs.map(r => new Map(r.obs.filter(o => o.type === 'schild' && o.nums.length).map(o => [o.nums[0], o]))), all = [...new Set(by.flatMap(m => [...m.keys()]))].sort((a, b) => a - b), C = new Map();      // der erste Durchgang (Foto) findet mehr, der zweite trifft die Schildmitte genauer
    for (const n of all) { const l = []; by.forEach((m, i) => { const o = m.get(n); if (!o) return; const c = l.find(c => D(c.o, o) < 1.1), w = o.ring ? (o.kreis ? W.seat : .1) : (i ? W.twin : W.foto) + (o.check ? 0 : W.own); if (c) { c.v += w; if (!o.ring) c.from.push(i); if (exact && c.from[0] === 0 && !o.ring || c.o.ring) c.o = o; } else l.push({ o, v: w, from: [i] }); }); C.set(n, l); }
    const pick = new Map(all.map(n => [n, C.get(n).reduce((a, b) => b.v > a.v ? b : a)])), cost = (n, c, k) => { let s = -c.v; for (const d of [-1, 1]) { const q = all[k + d] !== undefined && pick.get(all[k + d]); if (q) s += W.jump * Math.max(0, Math.min(14, D(c.o, q.o)) - W.far) + .02 * Math.min(14, D(c.o, q.o)); } for (const [m, q] of pick) if (m !== n && D(c.o, q.o) < .6) s += W.same * .5; return s; };
    // erst der beste Weg im Ganzen, dann Stelle für Stelle nachbessern
    let B = C.get(all[0]).map(c => ({ s: -c.v, l: [c] })); for (const n of all.slice(1)) B = C.get(n).map(c => { let b = null; for (const p of B) { const d = Math.min(14, D(p.l[p.l.length - 1].o, c.o)), s = p.s - c.v + W.jump * Math.max(0, d - W.far) + .02 * d + (p.l.some(q => D(q.o, c.o) < .6) ? W.same : 0); if (!b || s < b.s) b = { s, l: [...p.l, c] }; } return b; });
    const way = B.reduce((a, b) => b.s < a.s ? b : a).l; all.forEach((n, i) => pick.set(n, way[i])); for (let go = 0, on = true; on && go < 6; go++) { on = false; all.forEach((n, k) => { for (const c of C.get(n)) if (c !== pick.get(n) && cost(n, c, k) < cost(n, pick.get(n), k) - 1e-6) { pick.set(n, c); on = true; } }); }
    // Grundlage: der Durchgang, der am meisten gewählte Stellen beisteuert. Von ihm kommen Geräte und Laufwege
    const share = runs.map((r, i) => [...pick.values()].filter(c => c.from.includes(i)).length + (r.ways && r.ways.length ? .5 : 0)), a = runs[share.indexOf(Math.max(...share))], rest = a.obs.filter(o => !(o.type === 'schild' && o.nums.length));
    a.obs = [...all.map(n => { const { o, from } = pick.get(n), q = { ...o }, seen = by[0].get(n), ring = by[1] && by[1].get(n); if (from.includes(0) && !seen.check && (from.length > 1 || ring && ring.ring && D(ring.kreis || ring, seen) < W.near)) delete q.check; else q.check = true; const at = q.check ? C.get(n).filter(c => c.o !== o && !c.o.ring && D(c.o, o) > 1.1).map(c => [c.o.x, c.o.y, c.o.rot]) : []; if (at.length) q.at = at; return q; }), ...rest];
    a.miss = a.miss.filter(n => !pick.has(n)); for (const k of ['start', 'ziel']) if (!a.obs.some(o => o.code === k || o.code === k + 'r')) for (const r of runs) { const o = r.obs.find(o => o.code === k || o.code === k + 'r'); if (o) { a.obs.push(o); break; } }
    return a;
  }
  const both = (im, f) => { const k = (f.x1 - f.x0) / f.w, a0 = tableImage(im, { ...f, big: k * .8, ink: ink(im, Math.round(k * .7)) }), sum = t => Object.values(t).reduce((s, c) => s + (c.rows ? c.v - .2 : c.cs), 0), a1 = Object.keys(a0).length < 5 || Object.values(a0)[0].rows ? tableImage(im, { ...f, big: k * .8, ink: ink(im, Math.round(k * .7), true) }) : {}, a = Object.keys(a1).length > 4 && sum(a1) >= sum(a0) ? a1 : a0, b = beside(im, f); return Object.keys(b).length > Object.keys(a).length ? b : a; };
  // Foto: Feldrahmen suchen oder vier Ecken nehmen, glattziehen und die richtige Seite nach oben drehen
  // Internationale Schilder sind weiß und blau, die deutschen gelb
  function world(im, f) { const D = im.data; let y = 0, u = 0, n = 0; for (let j = Math.round(f.y0 + 4); j < f.y1 - 4; j += 2) for (let i = Math.round(f.x0 + 4); i < f.x1 - 4; i += 2) { const k = (j * im.width + i) * 4, r = D[k], b = D[k + 2]; n++; if (r > 130 && r - b > 75 && D[k + 1] - b > 35 && r - D[k + 1] < 90 && r >= D[k + 1] - 6) y++; else if (b - r > 55 && b - D[k + 1] > 45 && r < 90) u++; } if (window.DBG) console.log('RW gelb', (y / n * 100).toFixed(2), 'blau', (u / n * 100).toFixed(2)); return y > n * .004 ? false : u > n * .004 ? true : null; }
  function lay(im, q, size) {
    const l = Photo.light(im); let a = null, z = null, top = -1;
    // mehrere Anläufe für den Rahmen; gut ist einer, in dem das Meterraster klar aufgeht
    if (q) { a = { q }; z = Photo.flatten(l, q, undefined, size); } else for (const [i, n, gr] of [[im, 900], [l, 900], [im, 700], [im, 1150], [l, 900, 1], [l, 1300, 1]]) { if (gr && z) break; const b = Photo.frame(i, n, gr ? 5 : 14, gr ? .3 : .4, gr), c = b && Photo.flatten(l, b.q, b.cut, b.size, !!gr); if (!c) continue; const std = c.w === 30 && c.h === 20, v = Math.min(8, c.ok) + (std ? 4 : 0); if (v > top) { top = v; a = b; z = c; } if (std && c.ok >= 5) break; }
    if (!z) return null;
    return { q: a.q, v: (z.w === z.h ? [0, 1, 2, 3] : [0, 1]).map(b => { const r = z.make(b); return { ...r, world: world(r.im, r.f) }; }) };
  }
  async function photo(im, q, size) {
    const L = await step('lay', im, q, size); if (!L) return null;
    // Beide Richtungen gleichzeitig; sind Helfer frei, läuft auch das Lesen als Text schon mit
    const slot = L.v.map(r => ({ r })), text = o => o.x = o.x || step('text', o.r); slot.forEach((o, i) => { o.t = step('table', o.r); if (slot.length < 3 && !o.r.world && crew.length > i + 2) text(o); });
    const v = []; for (const o of slot) { const t = await o.t, n = Object.values(t).reduce((s, c) => s + c.s + c.cs - 1.2, 0); v.push({ ...o.r, t, n, o }); } v.sort((a, b) => b.n - a.n); const end = (r, t) => { for (const o of slot) if (o.x) drop(o.x); const { o, ...z } = r; WORLD = r.world; return { ...z, t, q: L.q }; };
    // Deutsche Pläne: die Tabelle zusätzlich als Text lesen. Findet sich so herum nichts, steht das Foto auf dem Kopf
    if (!v[0].world) for (const r of v.slice(0, 2)) { const x = await text(r.o); if (x && Object.values(x).filter(c => c.v > .7).length > 4 && med(Object.values(x).map(c => c.d)) > .03) return end(r, merge(r.t, x)); }
    return end(v[0], v[0].t);
  }
  /* Teilschritte, die ein Helfer (helfer.js) neben der Seite rechnen kann. Ohne Helfer laufen sie hier, das Ergebnis ist dasselbe.
   * ring und kreis sind versteckte Merkmale und gehen beim Verschicken verloren, deshalb reisen sie einzeln mit */
  const STEP = {
    lay, table: r => { WORLD = r.world; return both(r.im, r.f); }, text: r => tableText2(r.im, r.f),
    run: (im, o) => { const r = run(im, o); return r && { r, mark: r.obs.map(o => o.ring && { kreis: o.kreis }) }; },
    // Schriftprobe: Sehen die Ziffern im Helfer anders aus als auf der Seite, wird er nicht benutzt
    look: () => [...FONTS, ...THIN].map(f => word('0123456789', f).A).concat(rowForm('215', 'B: Ohne Umdrehen', 24, .035, .3).b),
  };
  const HOME = document.currentScript && document.currentScript.src; let crew = [], jobs = [], nr = 0, off = false;
  const next = () => { for (const h of crew) { if (h.job || !jobs.length) continue; const j = h.job = jobs.shift(); j.h = h; h.w.postMessage({ id: j.id, name: j.name, args: j.args }); } };
  const rest = () => { for (const h of crew) h.w.terminate(); crew = []; jobs = []; };
  const drop = p => { jobs = jobs.filter(j => j.p !== p); };
  function step(name, ...args) {
    const here = async () => STEP[name](...args), j = { id: ++nr, name, args }; if (!crew.length) { let r = null; return { then: (a, b) => (r = r || here()).then(a, b) }; }      // ohne Helfer erst rechnen, wenn das Ergebnis gebraucht wird
    j.p = new Promise((ok, no) => { j.ok = ok; j.no = no; }).catch(e => { console.warn('Helfer ausgefallen, weiter auf der Seite:', e); off = true; const l = crew.map(h => h.job).concat(jobs).filter(q => q && q !== j); rest(); for (const q of l) q.no('mit ausgefallen'); return here(); });
    jobs.push(j); next(); return j.p;
  }
  function hire() {
    if (off || crew.length || !HOME || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return Promise.resolve(); const c = navigator.hardwareConcurrency || 2, n = c < 2 ? 0 : navigator.deviceMemory < 3 ? 2 : Math.min(4, Math.max(2, c - 1)); if (!n) return Promise.resolve();
    const mine = STEP.look(), like = b => b && b.length === mine.length && mine.every((a, i) => { if (a.length !== b[i].length) return false; const st = i < mine.length - 1 ? 3 : 1; let ab = 0, aa = 0, bb = 0; for (let k = st - 1; k < a.length; k += st) { ab += a[k] * b[i][k]; aa += a[k] * a[k]; bb += b[i][k] * b[i][k]; } return ab > .995 * Math.sqrt(aa * bb); });
    return Promise.all(Array.from({ length: n }, () => new Promise(ok => {
      let w; const no = e => { if (w) w.terminate(); if (e) console.warn('Helfer startet nicht:', e); ok(null); }; try { w = new Worker(HOME.replace('rallyfoto', 'helfer')); } catch (e) { no(e); return; } const t = setTimeout(() => no('Zeit'), 10000), h = { w, job: null };
      w.onerror = e => { clearTimeout(t); if (e.preventDefault) e.preventDefault(); if (h.job) h.job.no(e.message || 'Fehler'); else no(e.message || 'Fehler'); };
      w.onmessage = ({ data: { id, r, e } }) => { if (!id) { clearTimeout(t); if (e || !like(r)) no(e || 'andere Schrift'); else ok(h); return; } const j = h.job; h.job = null; next(); if (j && j.id === id) if (e) j.no(e); else j.ok(r); };
    }))).then(l => { l = l.filter(Boolean); if (l.length < 2) { for (const h of l) h.w.terminate(); off = true; l = []; } crew = l; });
  }
  // Ein Durchgang über das Feld, wenn möglich beim Helfer
  const runAt = async (im, o) => { const q = await step('run', im, o); if (!q) return null; q.r.obs.forEach((o, i) => { const m = q.mark[i]; if (m && !o.ring) { Object.defineProperty(o, 'ring', { value: true }); if (m.kreis) Object.defineProperty(o, 'kreis', { value: m.kreis }); } }); return q.r; };
  const CUT = .03, CUT2 = .07;                    // so knapp muss eine Schildnummer vor der zweitbesten liegen, damit sie als unsicher gilt
  function blobs(F, W, H, photo, open) {          // Start- und Zielzeichen: gefülltes Feld oder Stern
    const D = F.data, m = new Uint8Array(W * H), out = []; for (let i = 0; i < W * H; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2]; m[i] = r > 170 && g > 120 && b < 110 ? 1 : (photo ? r > 95 && r - g > 60 && r - b > 55 : r > 140 && g < 90 && b < 90) ? 2 : b > 90 && r < 90 && g < 90 && b - r > 50 ? 3 : 0; }
    // open: dünne rote Linien weg, damit ein Stern übrig bleibt, an dem eine Linie klebt
    if (open) { const e = new Uint8Array(W * H), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 2; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) { let ok = true; for (let j = -1; ok && j <= 2; j++) for (let i = -1; i <= 2; i++) if (!at(x + i, y + j)) { ok = false; break; } if (ok) e[y * W + x] = 1; } const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (e[y * W + x]) for (let j = -3; j <= 4; j++) for (let i = -3; i <= 4; i++) if (at(x + i, y + j)) o[(y + j) * W + x + i] = 2; m.set(o); }
    const st = new Int32Array(W * H); for (let k = 0; k < m.length; k++) { const c = m[k]; if (!c) continue; let n = 0, a = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0; a++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const p of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (p > 0 && p < m.length && m[p] === c) { m[p] = 0; st[n++] = p; } } const w = (x1 - x0 + 1) / 30, h = (y1 - y0 + 1) / 30; if (Math.min(w, h) > .45 && Math.max(w, h) < 2.2 && Math.max(w, h) / Math.min(w, h) < 1.8) out.push({ c, w, h, fill: a / 900 / w / h, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }); }
    return out;
  }
  /* Rote Kästen um Mehrschildübungen: vom Schild aus füllen, bis ein roter Strich kommt. Bleibt die Fläche klein, steht das Schild in einem Kasten.
   * Schilder derselben Fläche bekommen dieselbe Nummer. Das klappt auch bei schrägen und aneinanderstoßenden Kästen */
  function boxes(F, obs) {
    const W = F.width, H = F.height, D = F.data, P = window.Detect.PPM, m = new Uint8Array(W * H), id = new Int32Array(W * H), st = new Int32Array(W * H); let k = 0;
    for (let i = 0; i < W * H; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; if (a > 150 && a - b > 48 && a - c > 48 && Math.abs(b - c) < 60) { const x = i % W, y = i / W | 0; for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) m[v * W + u] = 1; } }
    for (const o of obs) {
      if (o.type !== 'schild' || !o.nums.length) continue; let s = -1; for (let q = 0; q < 9 && s < 0; q++) for (let a = 0; a < 12 && s < 0; a++) { const x = Math.round(o.x * P + q * Math.cos(a * .524)), y = Math.round(o.y * P + q * Math.sin(a * .524)); if (x >= 0 && y >= 0 && x < W && y < H && !m[y * W + x]) s = y * W + x; } if (s < 0) continue;
      if (!id[s]) { k++; let n = 0, c = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; const all = []; st[n++] = s; id[s] = k; while (n) { const q = st[--n], x = q % W, y = q / W | 0; c++; all.push(q); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const z of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (z > 0 && z < m.length && !m[z] && !id[z]) { id[z] = k; st[n++] = z; } }
        if (c > 26 * P * P || c < 1.2 * P * P || Math.max(x1 - x0, y1 - y0) > 10 * P) for (const q of all) id[q] = -1; }
      if (id[s] > 0) o.box = id[s];
    }
    for (const o of obs) if (o.box && !obs.some(q => q !== o && q.box === o.box && q.nums.some(n => o.nums.some(z => Math.abs(z - n) === 1)))) delete o.box;
  }
  /* Rote Markierungslinien: Stücke auf einer Geraden zusammensetzen, denn Pfeile laufen darüber. Rote Rahmen um Schildgruppen
   * haben Ecken: Trifft das Ende eines Strichs auf einen anderen quer dazu, ist es ein Rahmen */
  function strokes(l, w, h) {
    l = l.map(a => ({ ...a })); for (let go = true; go;) { go = false; for (const a of l) { const b = l.find(b => { if (b === a || Math.abs(a.u * b.u + a.v * b.v) < .995) return false; const dx = b.x - a.x, dy = b.y - a.y, t = dx * a.u + dy * a.v; if (Math.abs(dy * a.u - dx * a.v) > .09) return false; const k = Math.sign(a.u * b.u + a.v * b.v), x = [t + k * b.lo, t + k * b.hi].sort((p, q) => p - q); return x[0] - a.hi < .45 && a.lo - x[1] < .45; }); if (b) { const t = (b.x - a.x) * a.u + (b.y - a.y) * a.v, k = Math.sign(a.u * b.u + a.v * b.v); a.lo = Math.min(a.lo, t + k * b.lo, t + k * b.hi); a.hi = Math.max(a.hi, t + k * b.lo, t + k * b.hi); l.splice(l.indexOf(b), 1); go = true; break; } } }
    const end = (a, t) => [a.x + a.u * t, a.y + a.v * t], ends = a => [end(a, a.lo), end(a, a.hi)];
    const rand = a => ends(a).every(p => p[0] < .5) || ends(a).every(p => p[1] < .5) || ends(a).every(p => p[0] > w - .5) || ends(a).every(p => p[1] > h - .5);      // Feldrand und Rahmen der Tabelle
    return l.filter(a => !rand(a) && a.hi - a.lo > .8 && a.hi - a.lo < 14 && !l.some(b => b !== a && Math.abs(a.u * b.u + a.v * b.v) < .3 && ends(a).some(p => ends(b).some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < .3)))).map(a => { const [x, y] = end(a, (a.lo + a.hi) / 2); return { type: 'linie', x, y, rot: Math.atan2(a.v, a.u), len: Math.round((a.hi - a.lo) * 100) / 100 }; });
  }
  /* Geräte auf dem Feld, gelesen in doppelter Auflösung: Hürde = grüner oder roter Strich mit schwarzen Enden,
   * Pylone = roter und Futterschale = gelber Punkt mit dunklem Rand, große Pylone = rot-weißer Kegel */
  // Hürde auf einem Foto: gerader dunkler Strich, an beiden Enden (oder kurz davor) ein kurzer Querstrich, daneben ist Platz
  function bars(G, U, pale, foto) {
    const W = G.width, H = G.height, g = gray(G), D = G.data, out = [], dk = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H || g[y * W + x] > 129) return 0; const i = (y * W + x) * 4; return D[i + 2] - D[i] < 45 && D[i] - D[i + 2] < 75 && D[i] < 150 ? 1 : 0; };
    for (const vert of [true, false]) { const N = vert ? W : H, M = vert ? H : W, at = vert ? dk : (a, b) => dk(b, a), stem = !pale ? at : (a, b) => { const [x, y] = vert ? [a, b] : [b, a]; if (x < 0 || y < 0 || x >= W || y >= H || g[y * W + x] > 184) return 0; const i = (y * W + x) * 4; return D[i + 2] - D[i] < 32 && D[i] - D[i + 2] < 40 ? 1 : 0; }, hits = []; for (let a = 8; a < N - 8; a++) { let s = -1, gap = 0; for (let b = 0; b <= M; b++) { const on = b < M && (stem(a, b) || stem(a - 1, b) || stem(a + 1, b)); if (on) { if (s < 0) s = b; gap = 0; continue; } if (s < 0 || ++gap < 3 && b < M) continue; const e = b - gap, L = (e - s) / U; if (L > .8 && L < 2.8) {
        const w = Math.round(.15 * U), clear = [-1, 1].every(d => { let n = 0, k = 0; for (let t = s + 6; t < e - 5; t++) { k++; if (stem(a + d * w, t)) n++; } return n < k * .2; });
        const cap = (o, d) => { for (let i = -2; i <= (L > 1.5 ? .6 * U : 4); i++) { let k = 0; for (const r of [-.1, -.07, .07, .1]) if (at(Math.round(a + r * U), Math.round(o + d * i))) k++; if (k === 4 && !(foto && [-.45, .45].every(r => [-2, -1, 0, 1, 2].some(j => at(Math.round(a + r * U), Math.round(o + d * i) + j))))) return o + d * i; } return null; }, p = clear ? cap(s, 1) : null, q = p === null ? null : cap(e, -1); if (q !== null && q - p > .75 * U) hits.push({ a, p, q }); } s = -1; gap = 0; } }
      for (const h of hits) { const c = (h.p + h.q) / 2; if (out.some(o => Math.abs((vert ? o.x : o.y) * U - h.a) < .3 * U && Math.abs((vert ? o.y : o.x) * U - c) < .4 * U)) continue; const same = hits.filter(k => Math.abs(k.a - h.a) < 6 && Math.abs((k.p + k.q) / 2 - c) < 8), m = med(same.map(k => k.a)); out.push({ type: 'sprung', x: (vert ? m : c) / U, y: (vert ? c : m) / U, rot: vert ? 0 : Math.PI / 2 }); } }
    return out.length || pale || !FAINT ? out : bars(G, U, true, foto);      // kleines Foto: der Strich ist nur noch grau, die Enden sind dunkel
  }
  /* Jedes Schild trägt genau eine blaue Nummer. Auch wenn sie nicht zu lesen ist, verrät der blaue Fleck, wo ein Schild steht.
   * t, l, w, h: Mitte und Ausdehnung in Metern, dazu die Seite, auf der das Schildbild liegt */
  function marks(G) {
    const W = G.width, H = G.height, D = G.data, U = 2 * window.Detect.PPM, m = new Uint8Array(W * H), st = new Int32Array(W * H), K = [], out = [];
    for (let i = 0; i < m.length; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2]; m[i] = b - r > 28 && b - g > 8 && r + g < 300 ? 1 : 0; }
    for (let k = 0; k < m.length; k++) if (m[k]) { let n = 0, a = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0; a++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const z of [x && q - 1, x < W - 1 && q + 1, q - W, q + W, x && q - W - 1, x < W - 1 && q - W + 1, x && q + W - 1, x < W - 1 && q + W + 1]) if (z > 0 && z < m.length && m[z]) { m[z] = 0; st[n++] = z; } } const w = x1 - x0 + 1, h = y1 - y0 + 1; if (a >= .0033 * U * U && Math.max(w, h) < .97 * U && a > .16 * w * h) K.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, a, g: K.length }); }
    for (let i = 0; i < K.length; i++) for (let j = 0; j < i; j++) { const p = K[i], q = K[j]; if (p.g !== q.g && Math.hypot(Math.max(0, p.x0 - q.x1, q.x0 - p.x1), Math.max(0, p.y0 - q.y1, q.y0 - p.y1)) < .15 * U) { const a = p.g, b = q.g; for (const k of K) if (k.g === a) k.g = b; } }
    const ink = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return 0; const i = (y * W + x) * 4, r = D[i], g = D[i + 1], b = D[i + 2], hi = Math.max(r, g, b); return r - b > 60 ? 1 : hi < 120 && b - r < 30 ? .6 : 0; };
    for (const g of new Set(K.map(k => k.g))) {
      const l = K.filter(k => k.g === g), x0 = Math.min(...l.map(k => k.x0)), y0 = Math.min(...l.map(k => k.y0)), x1 = Math.max(...l.map(k => k.x1)), y1 = Math.max(...l.map(k => k.y1)), a = l.reduce((s, k) => s + k.a, 0), w = x1 - x0, h = y1 - y0; if (Math.max(w, h) < .22 * U || Math.max(w, h) > 1.25 * U || Math.min(w, h) < .13 * U || a < .03 * U * U) continue;
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, side = [[0, 1], [-1, 0], [0, -1], [1, 0]].map(([u, v]) => { let n = 0; const e = (u ? w : h) / 2; for (let t = .06 * U; t < .7 * U; t += 3) for (let c = -.45 * U; c <= .45 * U; c += 3) n += ink(x + u * (e + t) - v * c, y + v * (e + t) + u * c); return n * 9 / U / U; });
      out.push({ x: x / U, y: y / U, w: w / U, h: h / U, a: a / U / U, side });
    }
    return out;
  }
  /* Stationen, von denen nur der Nummernkreis bekannt ist: das freie Schild daneben suchen. Stehen Kreise in einer Reihe, stehen es die Schilder
   * auch, in derselben Reihenfolge. want: { n, x, y, t }, fest: { n, x, y } bereits gefundene Schilder */
  function beside2(M, want, fest, G) {
    const LOW = /(^|-)0?(21|111|221|306)$/;      // bei diesen Schildern steht die Nummer unter dem Bild, sonst darüber
    const free = M.filter(m => !fest.some(o => Math.hypot(o.x - m.x, o.y - m.y) < .85)).map(m => {
      // Schildmitte: quer zur Schrift, dort wo das Bild ist. Ist der Fleck nicht länglich, entscheidet allein das Bild
      const q = m.w / m.h, s = m.side.map((v, i) => v * (q > 1.25 ? (i % 2 ? .35 : 1) : q < .8 ? (i % 2 ? 1 : .35) : 1)), i = s.indexOf(Math.max(...s)), [u, v] = [[0, 1], [-1, 0], [0, -1], [1, 0]][i]; return { ...m, cx: m.x + u * .43, cy: m.y + v * .43, a: i * Math.PI / 2, s: s[i] }; });
    const cost = (o, m) => { const d = Math.hypot(o.x - m.cx, o.y - m.cy), e = Math.hypot(o.x - m.x, o.y - m.y); return Math.max(0, Math.min(d, e) - 1.1) * .5 + Math.max(0, .45 - d) + (m.s < .08 ? .25 : 0) + (Math.max(m.w, m.h) < .3 ? .15 : 0); }, NO = .85, C = want.map(o => [{ m: null, c: NO }, ...free.map(m => ({ m, c: cost(o, m) })).filter(q => q.c < NO).sort((a, b) => a.c - b.c).slice(0, 7)]);
    const pick = C.map(l => l[0]), at = n => { const i = want.findIndex(o => o.n === n); if (i >= 0) return pick[i].m && { x: pick[i].m.cx, y: pick[i].m.cy, k: want[i] }; const f = fest.find(o => o.n === n); return f && f.k && { x: f.x, y: f.y, k: f.k }; };
    const pair = n => { const a = at(n), b = at(n + 1); if (!a || !b) return 0; const kx = b.k.x - a.k.x, ky = b.k.y - a.k.y, d = Math.hypot(kx, ky); if (d > 1.2 || d < .1) return 0; const u = ((b.x - a.x) * kx + (b.y - a.y) * ky) / d, v = Math.abs((b.y - a.y) * kx - (b.x - a.x) * ky) / d; return (u < -.3 ? .8 : 0) + (Math.hypot(u, v) > 2.4 ? .3 : 0); };
    const all = [...new Set(want.flatMap(o => [o.n - 1, o.n]))], sum = () => pick.reduce((s, p) => s + p.c, 0) + all.reduce((s, n) => s + pair(n), 0); let cur = sum();
    for (let go = 0, on = true; on && go < 12; go++) { on = false; for (let i = 0; i < want.length; i++) for (let j = i; j < want.length; j++) { if (j > i && Math.hypot(want[i].x - want[j].x, want[i].y - want[j].y) > 4) continue; for (const a of C[i]) for (const b of j > i ? C[j] : [null]) { if (b && a.m && a.m === b.m) continue; const old = pick.slice(); pick[i] = a; if (b) pick[j] = b; if (pick.some((p, k) => p.m && pick.some((q, l) => l > k && q.m === p.m))) { old.forEach((p, k) => { pick[k] = p; }); continue; } const t = sum(); if (t < cur - 1e-6) { cur = t; on = true; } else old.forEach((p, k) => { pick[k] = p; }); } } }
    const out = {}; want.forEach((o, i) => { const { m, c } = pick[i]; if (m) out[o.n] = { x: m.cx, y: m.cy, a: m.a + (LOW.test(o.t) ? Math.PI : /^B-0?04$/.test(o.t) ? Math.PI / 2 : 0), c, lang: m.w / m.h > 1.25 || m.w / m.h < .8 }; });
    // Auch keine Nummer zu sehen: wo neben dem Kreis am meisten Gelb auf einem Fleck liegt
    if (G) { const W = G.width, H = G.height, D = G.data, U = 2 * window.Detect.PPM, S = 6, w = Math.ceil(W / S), h = Math.ceil(H / S), I = new Float32Array((w + 1) * (h + 1));
      for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { let n = 0; for (let j = 1; j < S; j += 2) for (let i = 1; i < S; i += 2) { const X = x * S + i, Y = y * S + j; if (X >= W || Y >= H) continue; const k = (Y * W + X) * 4; if (D[k] > 100 && D[k] - D[k + 2] > 60 && D[k + 1] - D[k + 2] > 35) n++; } s += n / 9; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; }
      const sum = (x, y, r) => { const f = (v, m) => Math.max(0, Math.min(m, Math.round(v * U / S))), a = f(x - r, w), b = f(x + r, w), c = f(y - r, h), d = f(y + r, h); return (I[d * (w + 1) + b] - I[c * (w + 1) + b] - I[d * (w + 1) + a] + I[c * (w + 1) + a]) * S * S / U / U; };
      for (const o of want) { if (out[o.n]) continue; let b = null; for (let j = -2; j <= 2.01; j += .1) for (let i = -2; i <= 2.01; i += .1) { const d = Math.hypot(i, j), x = o.x + i, y = o.y + j; if (d < .55 || d > 2 || x < .2 || y < .2 || x > W / U - .2 || y > H / U - .2 || fest.concat(Object.values(out)).some(q => Math.hypot(q.x - x, q.y - y) < .95)) continue; const v = sum(x, y, .5) - Math.max(0, d - 1.3) * .15; if (!b || v > b.v) b = { x, y, v }; } if (b && b.v > .1) out[o.n] = { x: b.x, y: b.y, c: 1 }; } }
    return out;
  }
  /* Hürden auf Fotos, auch schräg gestellte: zwei gleich lange, dunkle Querstriche stehen sich gegenüber, dazwischen läuft ein Strich beliebiger
   * Farbe (nur Blau nicht, das sind Laufwege), und neben dem Strich ist Papier */
  let CAPS = {};      // beide Durchgänge sehen dasselbe Bild
  function caps(G, U) {
    let k = G.width + 'x' + G.height; { let h = 7; for (let i = 0; i < G.data.length; i += 1009) h = (h * 31 + G.data[i]) | 0; k += ':' + h; } if (CAPS.k !== k) CAPS = { k, l: capsNew(G, U) }; return CAPS.l.map(o => ({ ...o }));
  }
  function capsNew(G, U) {
    const W = G.width, H = G.height, D = G.data, out = [], px = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = (y * W + x) * 4; return [D[i], D[i + 1], D[i + 2]]; };
    const ink = c => c && (Math.max(...c) < 175 || Math.max(...c) - Math.min(...c) > 42);
    for (const T of [95, 125, 150]) {
      const m = new Uint8Array(W * H), st = new Int32Array(W * H), L = []; for (let i = 0; i < m.length; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; m[i] = Math.max(a, b, c) < T && Math.max(a, b, c) - Math.min(a, b, c) < 42 ? 1 : 0; }
      for (let k = 0; k < m.length; k++) if (m[k]) {
        let n = 0; const p = []; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W; p.push(q); for (const z of [x && q - 1, x < W - 1 && q + 1, q - W, q + W, x && q - W - 1, x < W - 1 && q - W + 1, x && q + W - 1, x < W - 1 && q + W + 1]) if (z > 0 && z < m.length && m[z]) { m[z] = 0; st[n++] = z; } }
        if (p.length < .008 * U * U || p.length > .16 * U * U) continue; let x = 0, y = 0; for (const q of p) { x += q % W; y += q / W | 0; } x /= p.length; y /= p.length; let xx = 0, yy = 0, xy = 0; for (const q of p) { const a = q % W - x, b = (q / W | 0) - y; xx += a * a; yy += b * b; xy += a * b; }
        const w = .5 * Math.atan2(2 * xy, xx - yy), u = Math.cos(w), v = Math.sin(w); let lo = 0, hi = 0; for (const q of p) { const t = (q % W - x) * u + ((q / W | 0) - y) * v; lo = Math.min(lo, t); hi = Math.max(hi, t); } const len = hi - lo + 1, th = p.length / len; if (len > .2 * U && len < .75 * U && len / th > 2.1 && th < .16 * U) L.push({ x: x + (lo + hi) / 2 * u, y: y + (lo + hi) / 2 * v, u, v, len });
      }
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d < .75 * U || d > 2.1 * U || Math.abs(a.u * b.u + a.v * b.v) < .955 || Math.max(a.len, b.len) > 1.7 * Math.min(a.len, b.len)) continue; const ex = dx / d, ey = dy / d; if ([a, b].some(q => Math.abs(q.u * ex + q.v * ey) > .2)) continue;
        let on = 0, blue = 0, side = 0, n = 0, fat = 0; for (let t = .12 * U; t < d - .12 * U; t++) { n++; const X = a.x + ex * t, Y = a.y + ey * t, h = [-2, -1, 0, 1, 2].map(o => px(X - ey * o, Y + ex * o)).filter(ink); if (ink(px(X - ey * .08 * U, Y + ex * .08 * U)) && ink(px(X + ey * .08 * U, Y - ex * .08 * U))) fat++; if (h.length) { on++; if (h.some(c => c[2] - c[0] > 60 && c[2] - c[1] > 40)) blue++; } for (const o of [-.15, .15]) if (ink(px(X - ey * o * U, Y + ex * o * U))) side++; }
        if (window.DBG) console.log('RW querstriche', T, ((a.x + b.x) / 2 / U).toFixed(1), ((a.y + b.y) / 2 / U).toFixed(1), 'm', (d / U).toFixed(2), 'strich', (on / n).toFixed(2), 'blau', (blue / n).toFixed(2), 'daneben', (side / n / 2).toFixed(2), 'dick', (fat / n).toFixed(2));
        if (on < n * .92 || blue > n * .3 || side > n * .64 || fat > n * .4) continue; const x = (a.x + b.x) / 2 / U, y = (a.y + b.y) / 2 / U; if (!out.some(o => Math.hypot(o.x - x, o.y - y) < .8)) out.push({ type: 'sprung', x, y, rot: Math.atan2(ey, ex) + Math.PI / 2 });
      }
    }
    // Kleines Foto: Strich und Querstriche verschwimmen zu einem Stück. Dann zählt das Profil: dünn, an beiden Enden breit
    for (const T of [175, 140, 195, 110]) {
      const m = new Uint8Array(W * H), st = new Int32Array(W * H); for (let i = 0; i < m.length; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2], hi = Math.max(a, b, c); m[i] = (hi < T || hi - Math.min(a, b, c) > 42 && hi < 235) && !(c - a > 60 && c - b > 40) && !(hi > 170 && a - c > 70 && b - c > 45) ? 1 : 0; }
      for (let k = 0; k < m.length; k++) if (m[k]) {
        let n = 0; const p = []; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W; p.push(q); for (const z of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (z > 0 && z < m.length && m[z]) { m[z] = 0; st[n++] = z; } }
        if (p.length < .04 * U * U || p.length > .6 * U * U) continue; let x = 0, y = 0; for (const q of p) { x += q % W; y += q / W | 0; } x /= p.length; y /= p.length; let xx = 0, yy = 0, xy = 0; for (const q of p) { const a = q % W - x, b = (q / W | 0) - y; xx += a * a; yy += b * b; xy += a * b; }
        const w = .5 * Math.atan2(2 * xy, xx - yy), u = Math.cos(w), v = Math.sin(w), l = p.map(q => { const a = q % W - x, b = (q / W | 0) - y; return [a * u + b * v, b * u - a * v]; }), lo = Math.min(...l.map(q => q[0])), hi = Math.max(...l.map(q => q[0])), L = hi - lo; if (L < .8 * U || L > 2.3 * U) continue;
        const N = Math.ceil(L) + 1, A = new Array(N).fill(0), B = new Array(N).fill(0); for (const [t, e] of l) { const i = Math.round(t - lo); A[i] = Math.min(A[i], e); B[i] = Math.max(B[i], e); } const e = Math.round(.2 * U), z = Math.round(.28 * U), wide = (i, j) => [Math.max(...A.slice(i, j).map(q => -q)), Math.max(...B.slice(i, j))], mid = A.slice(z, -z).map((q, i) => B[i + z] - q).sort((a, b) => a - b), P1 = wide(0, e), P2 = wide(N - e, N);
        if (window.DBG) console.log('RW hantel', T, ((x + (lo + hi) / 2 * u) / U).toFixed(1), ((y + (lo + hi) / 2 * v) / U).toFixed(1), 'm', (L / U).toFixed(2), 'Mitte', (mid[mid.length >> 1] / U).toFixed(2), (mid[mid.length * .9 | 0] / U).toFixed(2), 'Enden', [...P1, ...P2].map(q => (q / U).toFixed(2)).join(' '));
        if (mid[mid.length >> 1] > .15 * U || mid[mid.length * .9 | 0] > .2 * U || [...P1, ...P2].some(q => q < .09 * U || q > .4 * U) || Math.max(...P1, ...P2) > 1.9 * Math.min(...P1, ...P2)) continue;
        let side = 0, c = 0; for (let t = lo + .3 * U; t < hi - .3 * U; t++) for (const o of [-.2, -.14, .14, .2]) { c++; if (ink(px(x + t * u - o * U * v, y + t * v + o * U * u))) side++; } if (window.DBG) console.log('RW daneben', (side / c).toFixed(2)); if (side > c * .25) continue; const X = (x + (lo + hi) / 2 * u) / U, Y = (y + (lo + hi) / 2 * v) / U; if (!out.some(o => Math.hypot(o.x - X, o.y - Y) < .8)) out.push({ type: 'sprung', x: X, y: Y, rot: w + Math.PI / 2 });
      }
    }
    return out;
  }
  // Linien auf Fotos: rote Seiten eines Kastens (am Ende biegt der Strich ab) und Striche quer über den ganzen Plan sind keine Bodenlinien
  function floor(G, U, l, dot, goal) {
    const W = G.width, H = G.height, D = G.data, red = (x, y, g = 30) => { for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const u = Math.round(x + i), v = Math.round(y + j); if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = (v * W + u) * 4; if (D[z] > 110 && D[z] - D[z + 1] > g && D[z] - D[z + 2] > g * .8 && Math.abs(D[z + 1] - D[z + 2]) < 60) return true; } return false; };
    const far = l.filter(a => { const c = Math.cos(a.rot), s = Math.sin(a.rot), same = l.filter(b => Math.abs(Math.sin(a.rot - b.rot)) < .1 && Math.abs((b.y - a.y) * c - (b.x - a.x) * s) < .08 * Math.hypot(b.x - a.x, b.y - a.y) + .15), t = same.flatMap(b => { const q = (b.x - a.x) * c + (b.y - a.y) * s; return [q - b.len / 2, q + b.len / 2]; }); return same.length > 2 && Math.max(...t) - Math.min(...t) > 11 && same.reduce((n, b) => n + b.len, 0) > 6; });
    return l.filter(a => !far.includes(a) && a.len < 9).filter(a => {
      const c = Math.cos(a.rot), s = Math.sin(a.rot), at = (t, v, g) => red((a.x + t * c - v * s) * U, (a.y + t * s + v * c) * U, g), E = []; let bent = 0;
      for (const d of [-1, 1]) { let e = a.len / 2; for (let t = e, g = 0; t < e + 4 && g < .35; t += .05) { if (at(d * t, 0)) { e = t; g = 0; } else g += .05; } E.push(d * e); if (goal.some(o => Math.hypot(o.x - a.x - d * e * c, o.y - a.y - d * e * s) < 1)) continue; const arm = v => { let best = 0; for (let t = e - .3; t <= e + .12; t += .04) { let n = 0; for (let k = .12; k < .62; k += .05) if (at(d * t, v * k)) n++; best = Math.max(best, n); } return best > 8; }; if (arm(1) !== arm(-1)) bent++;
        // Pfeilspitze am Ende: ein Laufweg
        const [px, py] = [a.x + d * e * c, a.y + d * e * s]; if (!dot.some(o => Math.hypot(o.x - px, o.y - py) < .5)) { let n = 0; for (let t = e - .4; t <= e; t += .03) if (at(d * t, .1, 70) && !(at(d * t, .22, 70) && at(d * t, -.22, 70)) && at(d * t, -.1, 70)) n++; let k = 0; for (let t = -.5; t <= .5; t += .1) if (at(a.len * t * .6, .1, 70) && at(a.len * t * .6, -.1, 70)) k++; if (n > 3 && k < 3) bent += 5; } }
      if (window.DBG) console.log('RW strich', a.x.toFixed(1), a.y.toFixed(1), 'm', a.len, 'Ecken', bent); if (bent) return false; const m = (E[0] + E[1]) / 2; if (E[1] - E[0] > a.len + .3) { a.x += m * c; a.y += m * s; a.len = Math.round((E[1] - E[0]) * 100) / 100; } return true;
    }).filter((a, i, l) => !l.slice(0, i).some(b => Math.hypot(a.x - b.x, a.y - b.y) < .4 && Math.abs(Math.sin(a.rot - b.rot)) < .1));
  }
  /* Pylonen und Näpfe auf Fotos: freistehende, volle, einfarbige Scheiben. Entzerrt sind sie oft Ellipsen und ihr Rand ist verwaschen,
   * darum zählt die Form (Fläche passt zur Ellipse mit denselben Achsen), nicht der Rand. Klebt eine Linie daran, wird sie vorher abgeschliffen */
  function dots(G, signs, words) {
    const W = G.width, H = G.height, D = G.data, U = 2 * window.Detect.PPM, K = new Uint8Array(W * H), out = [];
    for (let i = 0; i < K.length; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2]; K[i] = r > 95 && r - g > 62 && r - b > 50 && g < r * .52 ? 1 : r > 125 && r - b > 62 && g > r * .55 && g < r * 1.02 && b < r * .62 ? 2 : 0; }
    const st = new Int32Array(W * H), comps = (m, c) => { const L = []; for (let k = 0; k < m.length; k++) if (m[k] === c) { let n = 0; const p = []; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0; p.push(q); if (x && m[q - 1] === c) { m[q - 1] = 0; st[n++] = q - 1; } if (x < W - 1 && m[q + 1] === c) { m[q + 1] = 0; st[n++] = q + 1; } if (y && m[q - W] === c) { m[q - W] = 0; st[n++] = q - W; } if (y < H - 1 && m[q + W] === c) { m[q + W] = 0; st[n++] = q + W; } } if (p.length > .02 * U * U) L.push(p); } return L; };
    const oval = p => { const n = p.length; let x = 0, y = 0; for (const q of p) { x += q % W; y += q / W | 0; } x /= n; y /= n; let xx = 0, yy = 0, xy = 0; for (const q of p) { const a = q % W - x, b = (q / W | 0) - y; xx += a * a; yy += b * b; xy += a * b; } xx = xx / n + 1 / 12; yy = yy / n + 1 / 12; xy /= n; const t = (xx + yy) / 2, d = Math.sqrt((xx - yy) ** 2 / 4 + xy * xy), a = 2 * Math.sqrt(t + d), b = 2 * Math.sqrt(Math.max(.01, t - d)), det = xx * yy - xy * xy; let inn = 0; for (const q of p) { const u = q % W - x, v = (q / W | 0) - y; if ((yy * u * u - 2 * xy * u * v + xx * v * v) / det < 4.6) inn++; } return { x, y, a, b, n, xx, yy, xy, det, fill: n / (Math.PI * a * b), inn: inn / n }; };
    // was dünner als ein halber Punkt ist, fällt weg
    const grind = (p, c) => { const s = new Set(p), r = Math.round(.065 * U), k = [], O = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) O.push(j * W + i); for (const q of p) if (O.every(o => s.has(q + o))) k.push(q); const o = new Uint8Array(W * H), l = []; for (const q of k) for (const e of O) if (!o[q + e]) { o[q + e] = c; l.push(q + e); } return l.length ? comps(o, c) : []; };
    for (const c of [1, 2]) { const m = K.slice(), todo = comps(m, c), seen = [], L = [];
      for (let z = 0; z < todo.length; z++) {
        const p = todo[z], e = oval(p), skew = p => { let u = 0, v = 0; const c = Math.cos(w), s = Math.sin(w); for (const q of p) { const a = q % W - e.x, b = (q / W | 0) - e.y; u += (a * c + b * s) ** 3; v += (b * c - a * s) ** 3; } return Math.max(Math.abs(u / e.n) / (e.a / 2) ** 3, Math.abs(v / e.n) / (e.b / 2) ** 3); }, w = .5 * Math.atan2(2 * e.xy, e.xx - e.yy), ok = e.a < .34 * U && e.b > .085 * U && e.a / e.b < 1.75 && e.fill > .94 && e.inn > .975 && skew(p) < .24;
        if (!ok) { if (!p.cut && e.n > .04 * U * U && e.n < 6 * U * U) {
          // nur ein Stück mit einem längeren Strich daran: Pfeilspitzen, Buchstaben und der Zielstern sind keine Punkte
          const l = grind(p, c).filter(q => q.length > .035 * U * U); if (l.length !== 1) continue; const g = oval(l[0]), r = Math.max(g.a, g.b); if (p.filter(q => Math.hypot(q % W - g.x, (q / W | 0) - g.y) > r * 1.6).length < (p.length - l[0].length) * .5) continue; l[0].cut = true; todo.push(l[0]); } continue; }
        const x = e.x / U, y = e.y / U; const size = Math.sqrt(e.a * e.b) * 2 / U; if (size < (p.cut ? .28 : .25) || seen.some(o => Math.hypot(o.x - x, o.y - y) < .2)) continue;
        // innen einfarbig: „Halt“ im roten Kreis und Schildbilder sind es nicht
        const at = (u, v) => (Math.min(H - 1, Math.max(0, Math.round(v))) * W + Math.min(W - 1, Math.max(0, Math.round(u)))) * 4, mid = p.filter(q => { const u = q % W - e.x, v = (q / W | 0) - e.y; return (e.yy * u * u - 2 * e.xy * u * v + e.xx * v * v) / e.det < 1.7; }), col = [0, 1, 2].map(k => med(mid.map(q => D[q * 4 + k]))), odd = mid.filter(q => Math.abs(D[q * 4] - col[0]) + Math.abs(D[q * 4 + 1] - col[1]) + Math.abs(D[q * 4 + 2] - col[2]) > 75).length / mid.length;
        // ringsum Papier: weder Farbe noch Schrift
        const th = .5 * Math.atan2(2 * e.xy, e.xx - e.yy); let free = 0; for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; let good = true; for (const g of [.09, .14]) { const u = (e.a + g * U) * Math.cos(a), v = (e.b + g * U) * Math.sin(a), k = at(e.x + u * Math.cos(th) - v * Math.sin(th), e.y + u * Math.sin(th) + v * Math.cos(th)), hi = Math.max(D[k], D[k + 1], D[k + 2]), lo = Math.min(D[k], D[k + 1], D[k + 2]); if (lo < 150 || hi - lo > 55) { good = false; break; } } if (good) free++; }
        // gezeichnete Punkte haben einen dunklen Rand, die gelben Kleckse in den Schildbildern nicht
        const lum = k => D[k] * .3 + D[k + 1] * .59 + D[k + 2] * .11, own = col[0] * .3 + col[1] * .59 + col[2] * .11; let rim = 0; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; let lo = 255; for (let g = -.05; g <= .06; g += .012) { const u = (e.a + g * U) * Math.cos(a), v = (e.b + g * U) * Math.sin(a); lo = Math.min(lo, lum(at(e.x + u * Math.cos(th) - v * Math.sin(th), e.y + u * Math.sin(th) + v * Math.cos(th)))); } if (lo < own - (c === 1 ? 8 : 22)) rim++; }
        const near = Math.min(9, ...signs.filter(o => o.type === 'schild' && !/^start|^ziel/.test(o.code)).concat(words || []).map(o => Math.hypot(o.x - x, o.y - y))), goal = signs.some(o => /^start|^ziel/.test(o.code) && Math.hypot(o.x - x, o.y - y) < .7);
        if (window.DBG) console.log('RW punkt', c, x.toFixed(1), y.toFixed(1), 'a', (e.a / U).toFixed(2), 'b', (e.b / U).toFixed(2), 'voll', e.fill.toFixed(2), e.inn.toFixed(2), 'bunt', odd.toFixed(2), 'frei', free, 'schild', near.toFixed(1), 'rand', rim, p.cut ? 'geschliffen' : '');
        if (goal || odd > .12 || free < 13) continue; const sure = !(near < 1.7 && size < .37 && rim < (c === 1 ? 6 : 9) || near < 3 && (size < .27 || c === 2 && rim < 2) || free < (near < .8 ? 30 : near < 1.3 ? 26 : 19)); if (sure) seen.push({ x, y }); L.push({ type: c === 1 ? 'pylone' : 'schale', x, y, rot: 0, size, ink: col, sure, near, free, rim, odd, cut: p.cut });
      }
      // Auf einem Plan sind alle Pylonen gleich groß und gleich gefärbt, ebenso alle Näpfe: Abweichler gehören zu einem Schildbild oder Pfeil,
      // und wer genau passt, zählt auch dicht an einem Kasten
      const ref = L.filter(o => o.sure && !o.cut), k = ref.length > 1 && { size: med(ref.map(o => o.size)), ink: [0, 1, 2].map(j => med(ref.map(o => o.ink[j]))) }, off = o => Math.abs(o.ink[0] - k.ink[0]) + Math.abs(o.ink[1] - k.ink[1]) + Math.abs(o.ink[2] - k.ink[2]);
      for (const o of L.sort((a, b) => b.sure - a.sure)) { const q = k ? o.size / k.size : 1; if (window.DBG) console.log('RW vergleich', c, o.x.toFixed(1), o.y.toFixed(1), o.sure ? 'sicher' : '', 'groß', o.size.toFixed(2), q.toFixed(2), 'farbe', k ? off(o) | 0 : '-'); if (o.sure ? k && (ref.length > 2 || o.cut) && (q < .74 || q > 1.4 || off(o) > 110 && o.near < 1.7) || !k && o.cut && o.size < .34 // die einzige Pylone des Plans: deutlicher Rand, volle Größe
        : !k ? ref.length || o.rim < 22 || o.size < .36 || o.free < 20 : o.near < .3 || q < .86 || q > 1.2 || off(o) > 50 || o.odd > .04 || o.rim < 14 && o.free < 30) continue; if (!out.some(z => z.type === o.type && Math.hypot(z.x - o.x, z.y - o.y) < .25)) out.push({ type: o.type, x: o.x, y: o.y, rot: 0, size: o.size, ink: o.ink }); } }
    return out;
  }
  function things(G, signs, photo, scan, fci) {
    const W = G.width, H = G.height, D = G.data, U = 2 * window.Detect.PPM, out = [], dark = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; return Math.max(D[i], D[i + 1], D[i + 2]) < 115; };
    const kind = (r, g, b) => (photo ? r > 105 && r - g > 70 && r - b > 60 && g < 110 : scan ? r > 165 && g < 128 && b < 128 && r - Math.max(g, b) > 95 : r > 165 && g < 95 && b < 95) ? 1 : r > 170 && g > 140 && b < 120 && r - b > 90 ? 2 : g > 90 && g - r > 55 && g - b > 35 ? 3 : 0;
    const parts = (m, reach) => { const L = [], st = new Int32Array(W * H); for (let k = 0; k < m.length; k++) { const c = m[k]; if (!c) continue; let n = 0; const p = []; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0; p.push(q); for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = v * W + u; if (m[z] === c) { m[z] = 0; st[n++] = z; } } } if (p.length > 40) L.push({ c, p }); } return L; };
    const box = p => { let x0 = W, x1 = 0, y0 = H, y1 = 0; for (const q of p) { const x = q % W, y = q / W | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
    const shade = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; return Math.max(D[i], D[i + 1], D[i + 2]) < 185; }, kd = (x, y) => { const i = (Math.round(y) * W + Math.round(x)) * 4; return kind(D[i], D[i + 1], D[i + 2]); };
    const plain = p => { const a = [0, 1, 2].map(k => med(p.map(q => D[q * 4 + k]))); return p.filter(q => Math.abs(D[q * 4] - a[0]) + Math.abs(D[q * 4 + 1] - a[1]) + Math.abs(D[q * 4 + 2] - a[2]) < (scan ? 80 : 40)).length > p.length * .72; };   // Punkte sind einfarbig, Schildbilder schattiert
    const m = new Uint8Array(W * H), red = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; m[i] = kind(a, b, c); red[i] = a > 110 && a - b > 45 && a - c > 45 && Math.abs(b - c) < 60 ? 1 : 0; }
    
    // Klebt an einem Punkt ein dünner Strich oder ein Rahmen, den Punkt davon lösen: was dünner als 7 Bildpunkte ist, fällt weg
    const all = parts(m, 1), thick = ({ c, p }) => { const s = new Set(p), k = []; for (const q of p) { let ok = true; for (let j = -4; ok && j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) if (i * i + j * j < 21 && !s.has(q + j * W + i)) { ok = false; break; } if (ok) k.push(q); } const o = new Set(); for (const q of k) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j < 21 && s.has(q + j * W + i)) o.add(q + j * W + i); const g = new Uint8Array(W * H); for (const q of o) g[q] = c; return o.size > 40 ? parts(g, 1) : []; };
    if (!photo) for (const a of all.slice()) { const b = box(a.p); if (a.c === 1 && !signs.some(o => o.code === 'ziel' && Math.hypot(o.x - b.x / U, o.y - b.y / U) < .8) && Math.min(b.w, b.h) > .25 * U && Math.max(b.w, b.h) > .62 * U && a.p.length / (b.w * b.h) < .6) all.push(...thick(a).filter(k => { const e = box(k.p); return Math.max(e.w, e.h) < .62 * U && Math.max(e.w, e.h) / Math.min(e.w, e.h) < 1.25; })); }
    // Läuft eine Rasterlinie über einen Punkt, zerfällt er in zwei Hälften: wieder zusammensetzen
    if (!photo) { const h = all.filter(a => a.c < 3 && a.p.length < .3 * U * U && a.p.length > 60).map(a => ({ a, b: box(a.p) })).filter(({ b }) => Math.max(b.w, b.h) < .62 * U && Math.max(b.w, b.h) > .22 * U && Math.max(b.w, b.h) / Math.min(b.w, b.h) > 1.25); for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) { if (h[i].a.c !== h[j].a.c) continue; const p = h[i].a.p.concat(h[j].a.p), b = box(p), k = b.w * b.h; if (Math.abs(b.w / b.h - 1) < .2 && Math.max(b.w, b.h) < .62 * U && Math.hypot(h[i].b.x - h[j].b.x, h[i].b.y - h[j].b.y) > .35 * b.w && p.length > k * .66) { all.push({ c: h[i].a.c, p, two: true }); } } }
    const core = (p, b) => plain(p.filter(q => Math.hypot((q % W - b.x) / b.w, ((q / W | 0) - b.y) / b.h) < .36));      // der Rand kleiner Punkte ist verwaschen
    // freistehende, einfarbige, volle Kreisscheibe
    const disc = (p, b) => { if (Math.max(b.w, b.h) / Math.min(b.w, b.h) > (scan ? 1.6 : 1.2) || Math.abs(p.length / (b.w * b.h) - .765) > .09 || !core(p, b)) return false; let k = 0; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, x = Math.round(b.x + Math.cos(a) * (b.w / 2 + .11 * U)), y = Math.round(b.y + Math.sin(a) * (b.h / 2 + .11 * U)); if (x < 0 || y < 0 || x >= W || y >= H) continue; const z = (y * W + x) * 4; if (Math.min(D[z], D[z + 1], D[z + 2]) > 195) k++; } if (k < 16) return false; if (scan) return true; const own = med(p.map(q => D[q * 4])); k = 0; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; for (let e = -3; e <= 4; e++) { const x = Math.round(b.x + Math.cos(a) * (b.w / 2 + e)), y = Math.round(b.y + Math.sin(a) * (b.h / 2 + e)); if (x < 0 || y < 0 || x >= W || y >= H) continue; if (D[(y * W + x) * 4] < own - 30) { k++; break; } } } return k > 15; };      // echte Punkte haben einen dunkleren Rand, die in den Schildbildern nicht
    const sp = l => { const s = l.slice().sort((x, y) => x - y); return s[Math.floor(s.length * .95)] - s[Math.floor(s.length * .3)]; }; const red1 = []; if (photo || scan) out.push(...dots(G, signs, photo)); for (const { c, p, two } of all) {
      const b = box(p), n = p.length;
      // Kreis um die große Pylone: dünner roter Ring
      if (c === 1 && Math.min(b.w, b.h) > 1.3 * U && Math.max(b.w, b.h) < 3.4 * U && Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.35 && p.filter(q => Math.abs(Math.hypot((q % W - b.x) / b.w * 2, ((q / W | 0) - b.y) / b.h * 2) - 1) < .14).length > n * .8) { out.push({ type: 'kreis', x: b.x / U, y: b.y / U, rot: 0 }); continue; }
      if (!photo && !scan && c < 3 && Math.min(b.w, b.h) > .22 * U && Math.max(b.w, b.h) < .62 * U && Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.9 && n / (b.w * b.h) > .62 && (c === 1 && !photo || plain(p) || !photo && disc(p, b) && !signs.some(o => Math.hypot(o.x - b.x / U, o.y - b.y / U) < (scan ? .5 : 1.3))) && !(photo && (n / (b.w * b.h) < .7 || photo.some(o => Math.hypot(o.x - b.x / U, o.y - b.y / U) < .85)))) {
        // Kleines Foto: gelbe Flächen der Schildbilder sind keine Näpfe. Ein Napf steht frei auf Weiß
        if (c === 2 && FAINT && signs.some(o => Math.hypot(o.x - b.x / U, o.y - b.y / U) < 1.4)) { let k = 0; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, x = Math.round(b.x + Math.cos(a) * (b.w / 2 + .11 * U)), y = Math.round(b.y + Math.sin(a) * (b.h / 2 + .11 * U)); if (x < 0 || y < 0 || x >= W || y >= H) continue; const z = (y * W + x) * 4; if (Math.min(D[z], D[z + 1], D[z + 2]) > 185) k++; } if (window.DBG) console.log('RW napf', (b.x / U).toFixed(1), (b.y / U).toFixed(1), k); if (k < 18) continue; }
        // Steht „Halt“ im roten Kreis, gehört er zum Schild. Eine Pylone ist innen einfarbig
        if (c === 1 && !two) { let a = 0, q = 0; const inn = [], mid0 = []; for (let j = -b.h * .36; j <= b.h * .36; j++) for (let i = -b.w * .4; i <= b.w * .4; i++) { if (Math.hypot(i / b.w, j / b.h) > .38) continue; const z = (Math.round(b.y + j) * W + Math.round(b.x + i)) * 4; a++; if (D[z] > 150 && D[z + 1] > (scan ? 140 : 85) && D[z + 2] > (scan ? 140 : 85)) q++; if (scan) { const e = Math.hypot(i / b.w, j / b.h) < .22 ? inn : mid0; e.push(D[z + 1] + D[z + 2]); } } if (q > a * .04 || scan && sp(inn) + sp(mid0) > 85) continue; }
        let rim = 0; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; const u = Math.cos(a), v = Math.sin(a); let e = 2, d = false; while (e < .5 * U && kd(b.x + u * e, b.y + v * e) === c) e += .7; for (let t = 0; t < 4 && !d; t += .7) d = shade(b.x + u * (e + t), b.y + v * (e + t)); if (d) rim++; }
        if (rim > (Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.3 ? 13 : 11) || !photo && disc(p, b) && !signs.some(o => Math.hypot(o.x - b.x / U, o.y - b.y / U) < (scan ? .5 : rim > 8 ? .95 : 1.5))) { out.push({ type: c === 1 ? 'pylone' : 'schale', x: b.x / U, y: b.y / U, rot: 0, ...(scan && { size: Math.sqrt(b.w * b.h) / U, ink: [0, 1, 2].map(k => med(p.map(q => D[q * 4 + k]))) }) }); continue; }
      }
      // Klebt eine Linie außen an einem roten Rahmen, zählt nur, was über den Rahmen hinausragt
      if (!photo && c === 1 && Math.min(b.w, b.h) > .6 * U && n > 4 * U) {
        const X = b.x - (b.w - 1) / 2, Y = b.y - (b.h - 1) / 2, cx = new Int32Array(b.w), cy = new Int32Array(b.h); for (const q of p) { cx[Math.round(q % W - X)]++; cy[Math.round((q / W | 0) - Y)]++; }
        const side = (h, min) => { const l = []; h.forEach((v, i) => { if (v > min) l.push(i); }); return l.length ? [l[0], l[l.length - 1]] : null; }, sx = side(cx, .55 * b.h), sy = side(cy, .4 * b.w);
        if (sx && sy) for (const f of [(x, y) => x < sx[0] - 3, (x, y) => x > sx[1] + 3, (x, y) => y < sy[0] - 3, (x, y) => y > sy[1] + 3]) {
          const e = p.filter(q => f(q % W - X, (q / W | 0) - Y)); if (e.length < .6 * U) continue; const k = box(e), flat = k.w > k.h; if (Math.max(k.w, k.h) > .7 * U && Math.min(k.w, k.h) < .2 * U) red1.push({ x: k.x / U, y: k.y / U, u: flat ? 1 : 0, v: flat ? 0 : 1, lo: -Math.max(k.w, k.h) / 2 / U, hi: Math.max(k.w, k.h) / 2 / U });
        }
      }
      if (c === 2 || Math.hypot(b.w, b.h) < .5 * U) continue;             // Hürde: gerade, dünn, an beiden Enden ein schwarzer Querstrich
      let sx = 0, sy = 0; for (const q of p) { sx += q % W; sy += q / W | 0; } sx /= n; sy /= n; let xx = 0, yy = 0, xy = 0; for (const q of p) { const x = q % W - sx, y = (q / W | 0) - sy; xx += x * x; yy += y * y; xy += x * y; }
      const a = Math.atan2(2 * xy, xx - yy) / 2, u = Math.cos(a), v = Math.sin(a); let lo = 1e9, hi = -1e9, wide = 0; for (const q of p) { const x = q % W - sx, y = (q / W | 0) - sy, t = x * u + y * v; if (t < lo) lo = t; if (t > hi) hi = t; wide = Math.max(wide, Math.abs(y * u - x * v)); }
      const L = (hi - lo) / U; if (L < .5 || L > 2.2 && c === 3 || wide > .13 * U) continue;
      const cap = (t, s) => { let best = 0; for (let e = -.05; e <= .2; e += .025) { let k = 0; for (const o of [-.13, -.09, .09, .13]) if (dark(sx + (t + s * e * U) * u - o * U * v, sy + (t + s * e * U) * v + o * U * u)) k++; best = Math.max(best, k); } return best; };
      if (cap(lo, -1) > 2 && cap(hi, 1) > 2) { const t = (lo + hi) / 2; out.push({ type: 'sprung', x: (sx + t * u) / U, y: (sy + t * v) / U, rot: a + Math.PI / 2 }); } else if (c === 1 && wide < .1 * U) red1.push({ x: sx / U, y: sy / U, u, v, lo: lo / U, hi: hi / U });
    }
    if (photo) out.push(...bars(G, U, false, true).filter(b => !photo.concat(signs.filter(o => o.type === 'schild')).some(o => Math.hypot(o.x - b.x, o.y - b.y) < .8) && !out.some(o => o.type === 'sprung' && Math.hypot(o.x - b.x, o.y - b.y) < .8)));
    if (!photo && !scan) out.push(...bars(G, U).filter(b => !signs.some(o => Math.hypot(o.x - b.x, o.y - b.y) < .7) && !out.some(o => o.type === 'sprung' && Math.hypot(o.x - b.x, o.y - b.y) < .8)));      // schwarz gezeichnete Hürden
    if (photo || scan) out.push(...caps(G, U).filter(b => !out.some(o => o.type === 'sprung' && Math.hypot(o.x - b.x, o.y - b.y) < .8)));
    if (photo || scan) { if (!fci) {
      // dünne Linien sind auf Fotos oft nur noch blassrot
      const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; m[i] = a > 110 && a - b > 38 && a - c > 30 && Math.abs(b - c) < 60 ? 1 : 0; }
      for (const { p } of parts(m, 2)) { const n = p.length, b = box(p); if (Math.hypot(b.w, b.h) < .5 * U || n > .16 * U * Math.hypot(b.w, b.h)) continue; let x = 0, y = 0; for (const q of p) { x += q % W; y += q / W | 0; } x /= n; y /= n; let xx = 0, yy = 0, xy = 0; for (const q of p) { const a = q % W - x, b = (q / W | 0) - y; xx += a * a; yy += b * b; xy += a * b; } const w = Math.atan2(2 * xy, xx - yy) / 2, u = Math.cos(w), v = Math.sin(w); let lo = 0, hi = 0, wide = 0; for (const q of p) { const a = q % W - x, b = (q / W | 0) - y, t = a * u + b * v; lo = Math.min(lo, t); hi = Math.max(hi, t); wide = Math.max(wide, Math.abs(b * u - a * v)); } if (wide < .11 * U) red1.push({ x: x / U, y: y / U, u, v, lo: lo / U, hi: hi / U }); }
      out.push(...floor(G, U, strokes(red1, W / U, H / U), out.filter(o => o.type === 'pylone'), signs.filter(o => /^ziel/.test(o.code))).filter(l => !out.some(o => o.type === 'sprung' && Math.hypot(o.x - l.x, o.y - l.y) < .6))); } } else out.push(...strokes(red1, W / U, H / U));
    for (const { p } of parts(red, 9)) {                      // Kegel: läuft in einer Richtung schmal zu
      const b = box(p), klein = Math.max(b.w, b.h) < .42 * U; if (Math.max(b.w, b.h) < .28 * U || Math.max(b.w, b.h) > 1.1 * U || Math.min(b.w, b.h) < .16 * U || Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.12) continue;
      const x = b.x / U, y = b.y / U; if (signs.some(o => Math.hypot(o.x - x, o.y - y) < 1.2) || out.some(o => o.type !== 'kreis' && o.type !== 'linie' && Math.hypot(o.x - x, o.y - y) < .3)) continue;
      if (photo || scan) { let n = 0, k = 0; for (let i = 0; i < 40; i++) { const t = i % 10 / 5 - .9, h = b.w / 2 + .12 * U, v = b.h / 2 + .12 * U, [u, w] = [[t * h, -v], [h, t * v], [t * h, v], [-h, t * v]][i / 10 | 0], X = Math.round(b.x + u), Y = Math.round(b.y + w); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const z = (Y * W + X) * 4, hi = Math.max(D[z], D[z + 1], D[z + 2]), lo = Math.min(D[z], D[z + 1], D[z + 2]); n++; if (lo > 150 && hi - lo < 55) k++; } if (window.DBG) console.log('RW kegel', x.toFixed(1), y.toFixed(1), 'frei', k, n); if (k < 28 || b.h < b.w) continue; }      // steht aufrecht und frei
      const up = b.h >= b.w, N = up ? b.h : b.w, lo = new Array(N).fill(1e9), hi = new Array(N).fill(-1e9), y0 = up ? b.y - (b.h - 1) / 2 : b.x - (b.w - 1) / 2; for (const q of p) { const i = q % W, j = q / W | 0, t = Math.round((up ? j : i) - y0), e = up ? i : j; if (e < lo[t]) lo[t] = e; if (e > hi[t]) hi[t] = e; }
      const span = (f, t) => { const l = []; for (let i = Math.floor(N * f); i < N * t; i++) if (hi[i] >= lo[i]) l.push(hi[i] - lo[i] + 1); return l.length ? med(l) : 0; }, e1 = span(0, .3), e2 = span(.7, 1), mi = span(.4, .6), g = Math.max(e1, e2), k = Math.min(e1, e2); const br = new Array(N).fill(0); for (const q of p) br[Math.round((up ? q / W | 0 : q % W) - y0)]++; const top = med(br.slice(0, Math.max(3, Math.round(N * .2)))), breit = Math.max(...br); if (!k || !klein && g / k < 1.45 || mi && (mi > g * 1.15 || mi < k * .7) || p.length / (b.w * b.h) < .25) continue;
      if (photo || scan) { const mitte = (f, t) => { const l = []; for (let i = Math.floor(N * f); i < N * t; i++) if (hi[i] >= lo[i]) l.push((hi[i] + lo[i]) / 2); return l.length ? med(l) : 0; }; if (Math.abs(mitte(0, .3) - mitte(.7, 1)) > .22 * b.w) continue; }      // links und rechts gleich
      // kleine, ganz rote Pylone: volles Dreieck mit Spitze oben, ringsum nichts Gelbes (sonst ist es das Dreieck aus einem Schildbild)
      if (klein) { if (!up || top > breit * .5 || br.findIndex(v => v > breit * .9) < N * .4 || p.length / (b.w * b.h) < .42 || p.length / (b.w * b.h) > .72) continue; let gelb = 0; for (let j = -.8 * U; j < .8 * U; j += 2) for (let i = -.8 * U; i < .8 * U; i += 2) { const u = Math.round(b.x + i), v = Math.round(b.y + j); if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = (v * W + u) * 4; if (D[z] > 150 && D[z + 1] > 110 && D[z] - D[z + 2] > 70 && D[z + 1] - D[z + 2] > 40) gelb++; } if (window.DBG) console.log('RW kleine Pylone', x.toFixed(1), y.toFixed(1), gelb); if (gelb > 12) continue; }
      out.push({ type: 'kegel', x, y, rot: 0 });
    }
    for (const k of out) if (k.type === 'kreis') { const c = out.find(q => q.type === 'kegel' && Math.hypot(q.x - k.x, q.y - k.y) < .7); if (c) { k.x = c.x; k.y = c.y; } }      // genau um die Pylone
    return out;
  }
  /* Laufwege, wie der Richter sie gezeichnet hat: gerade bunte Striche, durchgezogen oder gestrichelt, mit Pfeilspitzen.
   * Je Farbe die längste Gerade suchen (Hough), abziehen, weiter. Übrig bleiben die kurzen Pfeile, die findet ihre Form.
   * Nicht gemeint sind rote Kästen um Mehrschildübungen, Hürden und die dicken Pfeile in den Schildbildern */
  function ways(F, obs, fci, scan) {
    const W = F.width, H = F.height, D = F.data, P = window.Detect.PPM, all = [], K = new Uint8Array(W * H), A = 180, S = Array.from({ length: A }, (_, a) => [Math.cos(a * Math.PI / A), Math.sin(a * Math.PI / A)]), R = Math.ceil(Math.hypot(W, H)), CX = Float64Array.from({ length: W * A }, (_, i) => (i / A | 0) * S[i % A][0]), CY = Float64Array.from({ length: H * A }, (_, i) => (i / A | 0) * S[i % A][1]), signs = obs.filter(o => o.type === 'schild'), jumps = obs.filter(o => o.type === 'sprung');
    for (let i = 0; i < W * H; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2], hi = Math.max(a, b, c), lo = Math.min(a, b, c), d = hi - lo; if (d < 50) continue; const h = 60 * (hi === a ? (b - c) / d : hi === b ? 2 + (c - a) / d : 4 + (a - b) / d); K[i] = h > 28 && h < 62 ? 1 : h > 75 && h < (scan ? 160 : 190) ? 2 : h >= 190 && h < 262 ? 3 : h < 14 ? 4 : 0; }
    for (const k of [3, 1, 2, 4]) {
      const out = [], M = new Uint8Array(W * H), I = new Int32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) for (let x = 0, s = 0; x < W; x++) { s += M[y * W + x] = K[y * W + x] === k ? 1 : 0; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; }
      const fill = (x, y, q) => { const a = Math.max(0, x - q), b = Math.min(W, x + q + 1), c = Math.max(0, y - q), d = Math.min(H, y + q + 1); return (I[d * (W + 1) + b] - I[c * (W + 1) + b] - I[d * (W + 1) + a] + I[c * (W + 1) + a]) / (b - a) / (d - c); };
      const color = l => { const q = l.map(([x, y]) => [0, 1, 2].map(j => D[(y * W + x) * 4 + j])).sort((a, b) => Math.max(...b) - Math.min(...b) - Math.max(...a) + Math.min(...a)).slice(0, Math.max(3, l.length >> 2)); return '#' + [0, 1, 2].map(j => Math.round(med(q.map(p => p[j]))).toString(16).padStart(2, '0')).join(''); };      // die kräftigsten Punkte, der Rand der Linie ist verwaschen
      let pts = []; for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (M[y * W + x] && fill(x, y, 5) < .55) pts.push([x, y]);
      const KL = Kern.on && Kern.lines(A, S, R), V = KL ? null : new Uint16Array(A * (2 * R + 1)), vote = KL ? KL.vote : (l, s) => { for (const [x, y] of l) for (let a = 0, i = x * A, j = y * A, o = R; a < A; a++, o += 2 * R + 1) V[o + Math.floor(CX[i + a] + CY[j + a] + .5)] += s; }; vote(pts, 1);
      for (let go = 0, poor = 0; go < 90 && poor < 12 && pts.length > 25; go++) {
        let b = 0, at = 0; if (KL) [b, at] = KL.top(); else for (let i = 0; i < V.length; i++) if (V[i] > b) { b = V[i]; at = i; } if (b < P * (k === 3 && !fci ? .55 : .8)) break; const a = at / (2 * R + 1) | 0, ro = at % (2 * R + 1) - R; let [c, s] = S[a], q = ro, on = [];
        for (let fit = 0; fit < 2; fit++) {                       // Gerade nachziehen
          on = pts.filter(([x, y]) => Math.abs(x * c + y * s - q) < 2.6); const n = on.length, mx = on.reduce((t, p) => t + p[0], 0) / n, my = on.reduce((t, p) => t + p[1], 0) / n; let xx = 0, yy = 0, xy = 0; for (const [x, y] of on) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
          const w = .5 * Math.atan2(2 * xy, xx - yy), nc = -Math.sin(w), ns = Math.cos(w); if (Math.abs(nc * c + ns * s) < .995) break; const f = nc * c + ns * s < 0 ? -1 : 1; c = nc * f; s = ns * f; q = mx * c + my * s; }
        on = pts.filter(([x, y]) => Math.abs(x * c + y * s - q) < 2.6).map(p => [-p[0] * s + p[1] * c, p]).sort((m, n) => m[0] - n[0]);
        let best = null, i0 = 0; for (let i = 1; i <= on.length; i++) if (i === on.length || on[i][0] - on[i - 1][0] > P * .42) { const L = on[i - 1][0] - on[i0][0]; if (!best || L > best.L) best = { L, i: i0, j: i }; i0 = i; }
        const run = on.slice(best.i, best.j), u0 = run[0][0], u1 = run[run.length - 1][0], gone = new Set(run.map(p => p[1])), drop = pts.filter(p => gone.has(p)); vote(drop, -1); pts = pts.filter(p => !gone.has(p));
        if (best.L < P * (k === 3 && !fci ? .6 : 1.1)) { poor++; continue; } if (best.L >= P * 1.1) poor = 0;
        const cover = new Set(run.map(p => Math.round(p[0]))).size / (u1 - u0 + 1); if (cover < .4) continue;
        const pt = (u, v = 0) => [q * c - u * s + v * c, q * s + u * c + v * s], hit = (u, v) => { const [x, y] = pt(u, v).map(Math.round); return x >= 0 && y >= 0 && x < W && y < H && M[y * W + x]; };
        let wide = 0, n = 0; for (let u = u0 + 12; u < u1 - 12; u += 2) { n++; if ([1, -1].some(d => hit(u, 3 * d) && hit(u, 4 * d) && hit(u, 5 * d))) wide++; } if (n && wide > n * .3) continue;       // Rand einer Fläche
        let e0 = u0, e1 = u1; for (let g = 0; e0 > u0 - 26 && g < 3;) { e0--; g = hit(e0, 0) || hit(e0, 1) || hit(e0, -1) ? 0 : g + 1; } for (let g = 0; e1 < u1 + 26 && g < 3;) { e1++; g = hit(e1, 0) || hit(e1, 1) || hit(e1, -1) ? 0 : g + 1; } e0 += 3; e1 -= 3;      // die Spitze selbst ist dick und fehlt in den Punkten
        const a0 = pt(e0), a1 = pt(e1), cx = (a0[0] + a1[0]) / 2 / P, cy = (a0[1] + a1[1]) / 2 / P, len = (e1 - e0) / P;
        if ([0, 1].some(j => [a0, a1].every(p => p[j] < 6) || [a0, a1].every(p => p[j] > (j ? H : W) - 7))) continue;       // Feldrahmen
        if (k !== 3 && len < 2.6 && jumps.some(o => Math.hypot(o.x - cx, o.y - cy) < .9)) continue;
        // roter Kasten: an beiden Enden biegt derselbe Strich zur gleichen Seite ab, und dazwischen steht ein Schild
        if (k === 4 && !fci) {
          const bend = (e, d, v) => { let m = 0; for (let i = -5; i <= 9; i++) { let n = 0; for (let j = 6; j < 24; j++) if (hit(e + d * i, v * j)) n++; m = Math.max(m, n); } return m > 13; }, cut = (e, d) => { let n = 0; for (let i = -4; i < 9; i++) for (let j = -4; j < 5; j++) { const [x, y] = pt(e + d * i, j).map(Math.round), z = K[y * W + x]; if (z && z !== 4) n++; } return n > 12; }, inside = v => signs.some(o => { const x = o.x * P, y = o.y * P, u = y * c - x * s, w = (x * c + y * s - q) * v; return u > e0 - 4 && u < e1 + 4 && w > 0 && w < P * (len > 4 ? 4 : 9); });
          if (len < 9 && [-1, 1].some(v => (bend(e0, 1, v) || cut(e0, 1)) && (bend(e1, -1, v) || cut(e1, -1)) && (bend(e0, 1, v) || bend(e1, -1, v)) && inside(v))) continue;
        }
        // Pfeilspitzen liegen am Ende oder mitten im Strich: beidseits breiter, hinten am breitesten. Ein kreuzender Strich ist auch weiter außen noch da
        const ext = (u, d) => { let v = 0; while (v < 9 && hit(u, d * (v + .5))) v += .5; return v; }, U0 = Math.floor(e0) - 8, cols = []; for (let u = U0; u <= e1 + 9; u++) cols.push([ext(u, 1), ext(u, -1)]);
        const body = cols.slice(14, -14), m1 = body.length ? med(body.map(z => z[0])) : 1, m2 = body.length ? med(body.map(z => z[1])) : 1, tips = [];
        for (let i = 0, l = []; i <= cols.length; i++) {
          const z = cols[i], x = z ? z[0] - m1 : 0, y = z ? z[1] - m2 : 0; if (z && Math.max(...z) < 8.5 && x + y >= 1 && x >= 0 && y >= 0) { l.push([U0 + i, x + y, Math.min(x, y)]); continue; }
          if (l.length > 3 && l.length < 17 && (Math.max(...l.map(z => z[1])) >= 2.5 && Math.max(...l.map(z => z[2])) >= 1 || k === 1 && len > 2.4 && Math.max(...l.map(z => z[1])) >= 1.5 && Math.max(...l.map(z => z[2])) >= .5 && (l[0][0] - e0 < 6 || e1 - l[l.length - 1][0] < 6))) { const m = l.reduce((n, z) => n + z[1], 0), g = l.reduce((n, z) => n + z[0] * z[1], 0) / m, a = l[0][0], b = l[l.length - 1][0], h = (a + b) / 2, d = Math.abs(g - h) > .25 ? g < h ? 1 : -1 : h - e0 < 8 ? -1 : e1 - h < 8 ? 1 : 0; if (d) tips.push({ d, u: d > 0 ? b + 3 : a - 3 }); } l = [];
        }
        // Offene Spitze: zwei schräge Striche, die im Strich zusammenlaufen
        const chevron = (u, d) => [.5, .65, .8, 1].some(g => { let n = 0; for (let i = 3; i < 11; i++) if ([1, -1].every(v => [-1, 0, 1].some(w => hit(u - d * i, v * (i * g + w))))) n++; if (n < 7) return false; let o = 0; for (let i = 3; i < 9; i++) for (const v of [1, -1]) if (hit(u + d * i, v * i * g) || hit(u - d * i, v * (i * g + 5))) o++; return o < 4; });
        if (k === 3) for (const d of [1, -1]) for (let u = Math.floor(e0) - 2; u <= e1 + 3; u++) if (!tips.some(t => Math.abs(t.u - u) < 12) && chevron(u, d)) { let v = u; while (chevron(v + 1, d)) v++; tips.push({ d, u: d > 0 ? v : (u + v) / 2 }); }
        // Der rote Punkt am Ende einer gestrichelten Bodenlinie ist eine Pylone und keine Spitze
        if (k === 4) for (let i = tips.length; i--;) { const [x, y] = pt(tips[i].u); if (obs.some(o => o.type === 'pylone' && Math.hypot(o.x - x / P, o.y - y / P) < .6)) tips.splice(i, 1); }
        if (best.L < P * 1.1 && !(tips.some(z => z.u < e0 + 6 || z.u > e1 - 6) && cover > .85 && !signs.some(o => Math.hypot(o.x - cx, o.y - cy) < .9))) { poor++; continue; }
        if (!fci && k === 2 && !tips.length && len > 1 && len < 2.3) { if (!signs.some(o => Math.hypot(o.x - cx, o.y - cy) < .9)) { const o = { type: 'sprung', nums: [], x: cx, y: cy, rot: Math.atan2(c, -s) + Math.PI / 2 }; obs.push(o); jumps.push(o); } continue; }      // dünn gezeichnete Hürde
        if (k === 1 && (len < 3 && (len < 1.6 || m1 + m2 > 3.2) || len < (cover < .85 ? 3.6 : 2.4) && !tips.length) && signs.some(o => Math.hypot(o.x - cx, o.y - cy) < 1.9) || len < 2.4 && signs.some(o => Math.hypot(o.x - cx, o.y - cy) < .7)) continue;      // im Schildbild
        if (len < 2.5) { let n = 0, m = 0; for (let u = e0; u < e1; u += 2) for (let v = 7; v < 15; v += 2) for (const d of [-1, 1]) { const [x, y] = pt(u, d * v).map(Math.round); m++; if (K[y * W + x]) n++; } if (n > m * .3) continue; }      // Logo
        if (k === 4 && !(fci ? tips.length || len > 2.5 : tips.some(z => { let n = 0; for (let i = -16; i < 17; i++) for (let v = -16; v < 17; v++) { const g = Math.hypot(i, v); if (g > 12 && g < 17 && !(i < 0 && Math.abs(v) < 4) && hit(z.u + z.d * i, v)) n++; } return n < 8; }))) continue;      // Bodenlinie, Kreis oder Linie, die an einen Kasten stößt
        if (len < 3 && k !== 3 && !tips.length && signs.some(o => Math.hypot(o.x - cx, o.y - cy) < 1.9)) continue;
        const dir = tips.reduce((n, t) => n + t.d * (t.u < e0 + 9 || t.u > e1 - 9 ? 3 : 1), 0) < 0 ? -1 : 1, z = u => Math.max(0, Math.min(1, dir > 0 ? (u - e0) / (e1 - e0) : (e1 - u) / (e1 - e0)));
        out.push({ a: dir > 0 ? a0 : a1, b: dir > 0 ? a1 : a0, tips: tips.filter(t => t.d === dir).map(t => z(t.u) > .97 ? 1 : +z(t.u).toFixed(3)), dash: cover < .84, c: color(run.map(p => p[1])) });
      }
      // Kurze Pfeile: zusammenhängend, dünner gerader Schaft, an einem Ende eine Spitze
      const N = M.slice(); for (const w of out) { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / L, uy = (w.b[1] - w.a[1]) / L; for (let u = -3; u <= L + 3; u += .5) { const h = w.tips.some(t => Math.abs(u - t * L + 4) < 8) ? 6 : 2; for (let v = -h; v <= h; v += .5) { const x = Math.round(w.a[0] + u * ux - v * uy), y = Math.round(w.a[1] + u * uy + v * ux); if (x >= 0 && y >= 0 && x < W && y < H) N[y * W + x] = 0; } } }
      for (let i = 0; i < W * H; i++) if (N[i]) {
        const st = [i], l = []; N[i] = 0; while (st.length) { const p = st.pop(), x = p % W, y = p / W | 0; l.push([x, y]); for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && N[j]) { N[j] = 0; st.push(j); } } }
        if (k === 4 && !fci || l.length < (k === 3 || !fci ? 26 : 18) || l.length > 260) continue; const n = l.length, mx = l.reduce((t, p) => t + p[0], 0) / n, my = l.reduce((t, p) => t + p[1], 0) / n; let xx = 0, yy = 0, xy = 0; for (const [x, y] of l) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
        const w = .5 * Math.atan2(2 * xy, xx - yy), c = Math.cos(w), s = Math.sin(w), q = l.map(([x, y]) => [(x - mx) * c + (y - my) * s, (y - my) * c - (x - mx) * s]), lo = Math.min(...q.map(p => p[0])), hi = Math.max(...q.map(p => p[0])), L = hi - lo; if (k === 1 && !fci && L < P * .95 || L < (k === 3 || !fci ? 13 : 10) || L > P * 2.4) continue;
        const col = Array.from({ length: Math.ceil(L) + 1 }, () => [9, -9]); for (const [u, v] of q) { const z = col[Math.round(u - lo)]; z[0] = Math.min(z[0], v); z[1] = Math.max(z[1], v); } const wd = col.map(z => Math.max(0, z[1] - z[0] + 1)), half = wd.length >> 1, f = Math.max(...wd.slice(0, half)), g = Math.max(...wd.slice(half)), d = g > f ? 1 : -1, big = Math.max(f, g), shaft = (d > 0 ? wd : [...wd].reverse()).slice(1, Math.max(5, Math.round(wd.length * .5)));
        if (big < 4.5 || big > 13 || big < 2.2 * med([...shaft]) && big < 7 || med([...shaft]) > 4.2 || Math.max(...shaft) > 5.2 || shaft.some(v => !v)) continue; const m = col.slice(1, -1).filter(z => z[1] >= z[0]).map(z => (z[0] + z[1]) / 2); if (Math.max(...m) - Math.min(...m) > 3.4) continue;
        if (signs.some(o => Math.hypot(o.x - mx / P, o.y - my / P) < (k === 1 ? 1.4 : k === 3 ? .55 : .5))) continue;      // Pfeil oder Ziffer im Schildbild
        { let n = 0, m = 0; for (let j = -24; j < 25; j += 2) for (let i = -24; i < 25; i += 2) { const g = Math.hypot(i, j); if (g < L / 2 + 5 || g > 24) continue; const x = Math.round(mx + i), y = Math.round(my + j); m++; if (K[y * W + x] && x >= 0 && x < W) n++; } if (m > 40 && n > m * .3) continue; }      // Logo
        const e = u => [mx + u * c, my + u * s]; out.push({ a: e(d > 0 ? lo : hi), b: e(d > 0 ? hi : lo), tips: [1], dash: false, c: color(l), short: true });
      }
      all.push(...out);
    }
    return all.map(w => ({ ...w, a: w.a.map(v => v / P), b: w.b.map(v => v / P) }));
  }
  // Schräg fotografierter Plan: anhand der vier Ecken geraderücken, die Tabelle darunter bleibt dabei
  function straighten(im, q, w, h) {
    const D = window.Detect, at = D.homography(w, h, q), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const k = Math.min(90, Math.max(30, (d(q[0], q[1]) + d(q[3], q[2])) / 2 / w)), X = 1, Y = 1, B = h * .5, box = [at(-X, -Y), at(w + X, -Y), at(w + X, h + B), at(-X, h + B)], o = D.warp(im, box, Math.round((w + 2 * X) * k), Math.round((h + Y + B) * k));
    return { im: { data: o.data, width: o.width, height: o.height }, f: { x0: X * k, x1: (X + w) * k, y0: Y * k, y1: (Y + h) * k, w, h, framed: true } };
  }
  // Bilder im PDF mit Lage und Drehung, in Pixeln der gerenderten Seite
  async function pics(page, z) {
    const o = await page.getOperatorList(), O = pdfjsLib.OPS, V = page.getViewport({ scale: z }).transform, mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]], st = [], out = []; let m = [1, 0, 0, 1, 0, 0];
    o.fnArray.forEach((f, i) => { const a = o.argsArray[i]; if (f === O.save) st.push(m); else if (f === O.restore) m = st.pop() || m; else if (f === O.transform) m = mul(m, a); else if (f === O.paintImageXObject || f === O.paintJpegXObject || f === O.paintInlineImageXObject) { const t = mul(V, m); out.push({ x: t[4] + (t[0] + t[2]) / 2, y: t[5] + (t[1] + t[3]) / 2, w: Math.hypot(t[0], t[1]), h: Math.hypot(t[2], t[3]), a: Math.atan2(t[1], t[0]) }); } }); return out;
  }
  const words = async (page, z) => { const [a, b, c, d, e, f] = page.getViewport({ scale: z }).transform; return (await page.getTextContent()).items.filter(i => i.str.trim()).map(i => { const m = i.transform; return { s: i.str, x: a * m[4] + c * m[5] + e, y: b * m[4] + d * m[5] + f, h: Math.hypot(m[2], m[3]) * z, r: Math.atan2(-(b * m[0] + d * m[1]), a * m[0] + c * m[1]) }; }); };

  // Alles zusammen: liefert Feld, Klasse und Schilder in Metern
  // Scan: ein Punkt direkt am Schild zählt nur, wenn er in Größe und Farbe zu den freistehenden Punkten passt, sonst gehört er zum Schildbild
  function lone(T, obs) {
    const S = obs.filter(o => o.type === 'schild' && o.nums.length), at = q => Math.min(...S.map(o => Math.hypot(o.x - q.x, o.y - q.y))), D = T.filter(q => q.ink), free = D.filter(q => at(q) > 1.3);
    for (const q of D) if (at(q) < 1.15 && q.type !== 'pylone' && !free.some(o => o.type === q.type && Math.abs(Math.log(o.size / q.size)) < .16 && Math.hypot(...o.ink.map((v, i) => v - q.ink[i])) < 42)) T.splice(T.indexOf(q), 1); for (const q of T) { delete q.size; delete q.ink; }
  }
  function equip(res, T, f) {
    const by = (o, l, R) => T.filter(q => l.includes(q.type) && Math.hypot(q.x - o.x, q.y - o.y) < R).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
    // Pylonen und Hürden gehören oft zu mehreren Stationen und sind nur einmal gezeichnet. Darum stellt die App nie eigene dazu, sondern sagt, was sie nicht gefunden hat
    res.need = []; for (const o of res.obs) {
      const k = Rally.kit(o).map(q => q[0]); if (o.type === 'schild') o.bare = true; if (!k.length) continue; const jump = k.includes('sprung'), l = jump ? by(o, ['sprung'], 18) : by(o, ['kegel', 'pylone', 'schale'], 14);
      if (!l.length) res.need.push([o.nums[0], jump ? 'Hürde' : k.includes('kegel') ? 'große Pylone' : k.includes('pylone') ? 'Pylonen' : 'Näpfe']);
      if (jump) for (const h of l.slice(0, k.length)) if (!h.of) { h.of = o; if (Math.cos(h.rot - o.rot) < 0) h.rot += Math.PI; }
    }
    res.things = T.length; for (const { of, ...q } of T.map(q => ({ ...q }))) res.obs.push({ ...q, nums: [], x: Math.min(f.w - .2, Math.max(.2, q.x)), y: Math.min(f.h - .2, Math.max(.2, q.y)) });
  }
  // Start, Ziel und Schilder stehen so, wie die Lauflinie zu ihnen führt: gerade gezeichnete Schilder bleiben gerade
  function straight(res, F) {
    const P = window.Detect.PPM, Q = Math.PI / 2, near = a => Math.round(a / Q) * Q, S = res.obs.filter(o => o.type === 'schild'), W = (res.ways || []).map(w => { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); return { ...w, L, r: Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) }; }).filter(w => w.L > .9 && !w.dash);
    const to = (o, w) => { const c = Math.cos(w.r), s = Math.sin(w.r), x = o.x - w.a[0], y = o.y - w.a[1], u = Math.max(0, Math.min(w.L, x * c + y * s)); return Math.hypot(x - u * c, y - u * s); };
    for (const o of S) if (o.nums.length) { const w = W.filter(w => turn(w.r, o.rot) < .22 && to(o, w) < 2.4).sort((p, q) => to(o, p) - to(o, q))[0]; if (w) o.rot = turn(w.r, near(w.r)) < .06 ? near(w.r) : w.r; else if (turn(o.rot, near(o.rot)) < .09) o.rot = near(o.rot); }
    const end = (o, p) => Math.hypot(o.x - p[0], o.y - p[1]), start = S.find(o => o.code === 'start'), ziel = S.find(o => o.code === 'ziel');
    if (start) {
      const b = start.area, w = W.flatMap(w => w.tips.length ? [w] : [w, { ...w, a: w.b, b: w.a, r: w.r + Math.PI }]).filter(w => end(start, w.a) < 2.6).sort((p, q) => end(start, p.a) - end(start, q.a))[0]; let r = w ? w.r : start.rot; delete start.area;
      if (b && b.fill > .74) { const l = b.w > b.h * 1.12 ? [-Q, Q] : b.h > b.w * 1.12 ? [0, Math.PI] : [0, Q, -Q, Math.PI]; r = l.sort((p, q) => turn(p, r) - turn(q, r))[0]; } else if (turn(r, near(r)) < .3) r = near(r); start.rot = r;
      // kleines grünes R unten rechts auf dem Startschild: Hund wird rechts geführt
      if (b) { const D = F.data, c = Math.cos(r), s = Math.sin(r); const L = []; for (let y = -.8; y <= .8; y += 1 / P) for (let x = -.8; x <= .8; x += 1 / P) { const X = Math.round((b.x + x) * P), Y = Math.round((b.y + y) * P); if (X < 0 || Y < 0 || X >= F.width || Y >= F.height || Math.abs(x) > b.w * .5 + .22 || Math.abs(y) > b.h * .5 + .22) continue; const i = (Y * F.width + X) * 4; if (D[i + 1] - D[i] > 18 && D[i] < 170 && D[i + 1] >= D[i + 2] - 12 && y * c - x * s > .04) L.push([x, y]); }
        // die Raute ist kompakt. Eine grüne Lauflinie oder der Feldrand daneben ist lang und dünn
        let hit = false; for (let y = -.8; y < .81 && !hit; y += .08) for (let x = -.8; x < .81; x += .08) { const q = L.filter(p => Math.abs(p[0] - x) < .3 && Math.abs(p[1] - y) < .3); if (q.length < 45) continue; const a = q.map(p => p[0]), e = q.map(p => p[1]), w = Math.max(...a) - Math.min(...a), h = Math.max(...e) - Math.min(...e); if (Math.min(w, h) > .24 && Math.max(w, h) < .58 && Math.max(w, h) < 2 * Math.min(w, h) && q.length > w * h * P * P * .33) { hit = true; break; } }
        if (hit) start.code = 'startr'; }
    }
    if (ziel) { const w = W.flatMap(w => w.tips.length ? [w] : [w, { ...w, a: w.b, b: w.a, r: w.r + Math.PI }]).filter(w => end(ziel, w.b) < 2.6 && turn(w.r, ziel.rot) < 1.75).sort((p, q) => end(ziel, p.b) - end(ziel, q.b))[0]; if (w) ziel.rot = w.r; if (turn(ziel.rot, near(ziel.rot)) < .3) ziel.rot = near(ziel.rot); }
  }
  function redWays(res) {
    // Ein roter Strich mit Pfeilspitze ist ein Laufweg und keine Linie auf dem Boden
    for (const w of res.ways) { if (!w.tips.length || !(parseInt(w.c.slice(1, 3), 16) > 150 && parseInt(w.c.slice(3, 5), 16) < 90)) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), c = (w.b[0] - w.a[0]) / L, s = (w.b[1] - w.a[1]) / L; res.obs = res.obs.filter(o => { if (o.type !== 'linie') return true; const x = o.x - w.a[0], y = o.y - w.a[1], u = x * c + y * s; return !(Math.abs(y * c - x * s) < .35 && u > 0 && u < L && Math.abs(Math.cos(o.rot) * c + Math.sin(o.rot) * s) > .97); }); }
  }
  // Schilder als Kästen im Bild: von einem Rand umschlossene Flächen mit etwas Farbigem darin. Liefert Mitte, Maße und Winkel der langen Seite in Metern
  function cards(F, s) {
    const W = F.width, H = F.height, D = F.data, L = new Uint8Array(W * H), out = [], st = new Int32Array(W * H); for (let i = 0; i < W * H; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2]; L[i] = Math.min(255, r * .3 + g * .59 + b * .11 + (r > 120 && r - b > 60 && r - g < 90 ? 60 : 0)); }
    // zuletzt noch einmal mit gelben Pfeilen als Rand: liegt einer über einer Ecke, ist der Kasten sonst dort offen
    for (const cut of [232, 215, 195, 170, 140, -215]) {
      if (cut < 0) for (let i = 0; i < W * H; i++) L[i] = Math.min(255, D[i * 4] * .3 + D[i * 4 + 1] * .59 + D[i * 4 + 2] * .11);
      const seen = new Uint8Array(W * H); for (let k = 0; k < L.length; k++) {
        if (seen[k] || L[k] < Math.abs(cut)) continue; let n = 0, m = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, big = false; const E = []; st[n++] = k; seen[k] = 1; while (n) { const q = st[--n], x = q % W, y = q / W | 0; m++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (m > s * s * 4.6) big = true; let e = 0; for (const p of [x && q - 1, x < W - 1 && q + 1, y && q - W, y < H - 1 && q + W]) { if (!p) continue; if (L[p] >= Math.abs(cut)) { if (!seen[p]) { seen[p] = 1; st[n++] = p; } } else e = 1; } if (e && !big) E.push([x, y]); }
        const bw = (x1 - x0) / s, bh = (y1 - y0) / s; if (big || m < s * s * .3 || Math.max(bw, bh) < .75 || Math.max(bw, bh) > 3.2 || Math.min(bw, bh) < .5) continue;
        // kleinstes Rechteck um die Fläche
        let b = null; for (let a = 0; a < 90; a += 3) { const c = Math.cos(a * Math.PI / 180), z = Math.sin(a * Math.PI / 180); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of E) { const u = x * c + y * z, v = y * c - x * z; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } const A = (u1 - u0 + 1) * (v1 - v0 + 1); if (!b || A < b.A * (a ? .985 : 1)) b = { A, a: a * Math.PI / 180, w: (u1 - u0 + 1) / s, h: (v1 - v0 + 1) / s, u: (u0 + u1) / 2, v: (v0 + v1) / 2 }; }
        const c = Math.cos(b.a), z = Math.sin(b.a); let o = { x: (b.u * c - b.v * z) / s, y: (b.u * z + b.v * c) / s, w: b.w, h: b.h, a: b.a }; if (o.h > o.w) o = { ...o, w: o.h, h: o.w, a: b.a + Math.PI / 2 };
        if (o.w < .8 || o.w > 2.6 || o.h < .55 || o.w / o.h > 1.9 || m / (b.A) < .35) continue;
        let col = 0, all = 0, rim = 0, rn = 0; const ca = Math.cos(o.a), sa = Math.sin(o.a); for (let v = -.5; v <= .5; v += .04) for (let u = -.5; u <= .5; u += .04) { const x = Math.round((o.x + u * o.w * ca - v * o.h * sa) * s), y = Math.round((o.y + u * o.w * sa + v * o.h * ca) * s), q = (y * W + x) * 4; if (x < 0 || y < 0 || x >= W || y >= H) continue; all++; const r = D[q], g = D[q + 1], bl = D[q + 2]; if (Math.max(r, g, bl) - Math.min(r, g, bl) > 60) col++; }
        if (col < all * .008) continue;
        // wenig Farbe: nur mit durchgehend dunklem Rand, sonst sind es Kästchen vom Meterraster
        if (col < all * .04) { let on = 0; for (let k = 0; k < 48; k++) { const t = (k % 12 + .5) / 12 - .5, i = k / 12 | 0, u = i < 2 ? t * o.w : (i - 2.5) * o.w, v = i < 2 ? (i - .5) * o.h : t * o.h; let m = 255; for (let e = -3; e <= 3; e++) { const uu = u + (i > 1 ? Math.sign(u) * e / s : 0), vv = v + (i < 2 ? Math.sign(v) * e / s : 0), x = Math.round((o.x + uu * ca - vv * sa) * s), y = Math.round((o.y + uu * sa + vv * ca) * s); if (x >= 0 && y >= 0 && x < W && y < H) m = Math.min(m, L[y * W + x]); } if (m < 165) on++; } if (on < 40) continue; } o.col = col / all; o.fill = m / b.A;
        const t = out.findIndex(q => Math.hypot(q.x - o.x, q.y - o.y) < .45); if (t < 0) out.push(o); else if (cut > 0 && o.fill > out[t].fill + .04 && o.w * o.h > out[t].w * out[t].h * .9) out[t] = o;
      }
    }
    return out;
  }
  // Kästen den Stationen zuordnen. at: Lage der Stationskreise in Metern, code: Nummer auf dem Schild. Liefert je Station Kasten samt Blickrichtung
  function deal(F, s, C, at, code, all) {
    const W = F.width, H = F.height, D = F.data, g = gray(F), ns = Object.keys(at).map(Number), out = {}; if (C.length < 3) return out;
    const big = C.map(c => c.w * c.h).sort((a, b) => a - b), ref = C.filter(c => c.w * c.h > big[Math.floor(big.length * .6)] * .8), mw = med(ref.map(c => c.w)), mh = med(ref.map(c => c.h)), full = C.filter(c => c.w * c.h > mw * mh * .55 && c.w * c.h < mw * mh * 1.7 && c.h > mh * .62), turns = [0, Math.PI / 2]; for (const c of full) if (!turns.some(a => Math.abs(Math.sin(a - c.a)) < .06)) turns.push(c.a);
    const edge = (c, p) => { const z = Math.cos(c.a), q = Math.sin(c.a), dx = p.x - c.x, dy = p.y - c.y; return Math.hypot(Math.max(0, Math.abs(dx * z + dy * q) - c.w / 2), Math.max(0, Math.abs(dy * z - dx * q) - c.h / 2)) + .1 * Math.hypot(dx, dy); };
    const pair = (L, far) => { const N = ns.length + L.length, M = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => i >= ns.length ? 0 : j < L.length ? Math.min(6, edge(L[j], at[ns[i]])) : far)), r = window.Detect.hungarian(M); return ns.map((n, i) => r[i] < L.length && M[i][r[i]] < far ? L[r[i]] : null); };
    // Rand unterbrochen: Kasten in der üblichen Größe dort suchen, wo rundum eine dunkle Linie läuft
    const dim = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 2 || y < 2 || x >= W - 2 || y >= H - 2 ? 255 : Math.min(g[y * W + x], g[y * W + x - 1], g[y * W + x + 1], g[(y - 1) * W + x], g[(y + 1) * W + x]); };
    const line = (x, y, a) => { const z = Math.cos(a), q = Math.sin(a), S = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) for (let k = 0; k < 14; k++) { const t = (k + .5) / 14 - .5, u = i < 2 ? t * mw : (i - 2.5) * mw, v = i < 2 ? (i - .5) * mh : t * mh; const X = (x + u * z - v * q) * s, Y = (y + u * q + v * z) * s, du = i < 2 ? 0 : i < 3 ? -.1 : .1, dv = i > 1 ? 0 : i ? .1 : -.1, o = g[Math.max(0, Math.min(H - 1, Math.round(Y + (du * q + dv * z) * s))) * W + Math.max(0, Math.min(W - 1, Math.round(X + (du * z - dv * q) * s)))]; if (dim(X, Y) < o - 16) S[i]++; } return (S[0] + S[1] + S[2] + S[3]) / 56 * .6 + Math.min(...S) / 14 * .4; };
    const pale = new Float32Array(W * H), soft = new Float32Array(W * H); for (let i = 0; i < W * H; i++) { pale[i] = Math.max(0, 235 - g[i]); soft[i] = Math.max(0, Math.min(150, 250 - g[i])); }
    // Stationsnummern rund um Kästen lesen: Netz und gedruckte Zahl müssen sich einig sein
    const L = full.slice(), memo = new Map(), around = l => l.map(c => {
      if (memo.has(c)) return memo.get(c); const o = [], z = Math.cos(c.a), q = Math.sin(c.a), inside = (x, y) => L.some(c => { const z = Math.cos(c.a), q = Math.sin(c.a), dx = x / s - c.x, dy = y / s - c.y; return Math.abs(dx * z + dy * q) < c.w / 2 && Math.abs(dy * z - dx * q) < c.h / 2; });
      for (let v = -c.h / 2 - .65; v <= c.h / 2 + .65; v += .05) for (let u = -c.w / 2 - .65; u <= c.w / 2 + .65; u += .05) { const e = Math.max(Math.abs(u) - c.w / 2, Math.abs(v) - c.h / 2), x = (c.x + u * z - v * q) * s, y = (c.y + u * q + v * z) * s; if (e < .1 || inside(x, y) || x < 14 || y < 14 || x > W - 14 || y > H - 14) continue; let k = 0, m = 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { m++; if (g[Math.round(y + j) * W + Math.round(x + i)] < 190) k++; } if (k > m * .1 && k < m * .75) o.push({ x, y, q: ring30(soft, W, H, x, y, 13, 0) }); }
      const r = { best: n => { const T = word(String(n), 'normal $px Ziffern A,Arial,Helvetica,sans-serif'); let b = { v: 0 }, t = o.filter(p => p.q[n] > .02).sort((a, b) => b.q[n] - a.q[n]).slice(0, 8); for (const p of t) { let w = 0; for (const h of [.21, .25]) for (const dx of [-2, -1, 0, 1, 2]) for (const dy of [-2, -1, 0, 1, 2]) w = Math.max(w, seek(pale, W, H, T, h * s / 10, 0, p.x + dx, p.y + dy)); const v = w * .5 + p.q[n] * .5; if (v > b.v) b = { v, x: p.x / s, y: p.y / s }; } return b; } }; memo.set(c, r); return r;
    });
    { const E = around(full), by = p => Math.min(...full.map(c => edge(c, p))); for (const n of all) { let b = { v: 0 }; for (const e of E) { const q = e.best(n); if (q.v > b.v) b = q; } if (window.DBG) console.log('RW rund', n, b.v.toFixed(2), b.x && b.x.toFixed(1) + ',' + b.y.toFixed(1), at[n] ? at[n].x.toFixed(1) + ',' + at[n].y.toFixed(1) : '-'); if (b.v > .78 && !(at[n] && by(at[n]) < 1.1 && (by(b) > .8 || at[n].v >= b.v) || at[n] && at[n].v >= .8)) at[n] = { x: b.x, y: b.y, v: b.v }; } for (const n of all) if (at[n] && (at[n].v || 0) < .97 && by(at[n]) > 2.4) delete at[n]; for (const n of all) for (const m of all) if (at[n] && at[m] && n !== m && Math.hypot(at[n].x - at[m].x, at[n].y - at[m].y) < .6 && at[n].v < .8 && at[m].v > at[n].v + .15) { delete at[n]; break; } ns.length = 0; for (const n of all) if (at[n]) ns.push(n); }
    let got = pair(full, .75); ns.forEach((n, i) => { if (got[i] || full.some(c => !got.includes(c) && edge(c, at[n]) < 1.4)) return; let b = null; const p = at[n]; for (const a of turns) for (let y = p.y - 1.7; y <= p.y + 1.7; y += 2 / s) for (let x = p.x - 1.7; x <= p.x + 1.7; x += 2 / s) { const c = { x, y, w: mw, h: mh, a }, e = edge(c, p); if (e > .9 || L.some(o => Math.hypot(o.x - x, o.y - y) < .6)) continue; const v = line(x, y, a) - e * .1; if (!b || v > b.v) b = { ...c, v }; } if (window.DBG) console.log('RW linie', n, b && b.v.toFixed(2)); if (b && b.v > .72) L.push(b); }); got = pair(L, 2.1);
    // Kreis nicht erkannt (angeschnitten, zu blass): die fehlenden Nummern rund um die noch freien Kästen suchen
    const free = L.filter(c => !got.includes(c)), lost = all.filter(n => !got[ns.indexOf(n)]);
    if (free.length && lost.length) {
      const N = lost.length + free.length, E = around(free), V = lost.map(n => E.map(e => e.best(n).v));
      const r = window.Detect.hungarian(Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => i >= lost.length ? 0 : j < free.length ? 1 - V[i][j] : .5)));
      lost.forEach((n, i) => { const v = r[i] < free.length ? V[i][r[i]] : 0; if (window.DBG) console.log('RW suche', n, v.toFixed(2), 'zweit', Math.max(0, ...V[i].filter((_, j) => j !== r[i])).toFixed(2)); if (v < .5) return; const k = ns.indexOf(n); if (k >= 0) got[k] = free[r[i]]; else { ns.push(n); got.push(free[r[i]]); } });
    }
    // Ist die Nummer nirgends zu lesen, bleibt der Weg: die übrigen Kästen dorthin, wo sie zwischen die Nachbarstationen passen. Das gilt als unsicher
    // dasselbe Schild ein zweites Mal: die Station hat keinen eigenen Kasten, eine andere mit derselben Nummer schon
    const twin = big => { const o = {}; for (const n of all) if (!got[ns.indexOf(n)]) { const m = all.find(m => m !== n && code(m) === code(n) && got[ns.indexOf(m)]); if (m && !(at[n] && (!big && edge(got[ns.indexOf(m)], at[n]) > 2.4 || L.some(c => !got.includes(c) && c.col < .55 && edge(c, at[n]) < 1.1)))) o[n] = m; } return o; }; let same = twin(false);
    const guess = new Set(); { const F2 = L.filter(c => !got.includes(c) && c.col < .55), lo = all.filter(n => !got[ns.indexOf(n)] && !same[n]); if (F2.length && lo.length && lo.length < all.length * .35) {
      const near = (n, d) => { for (let k = n + d; k > 0 && k <= n + 4 && k >= n - 4; k += d) { const c = got[ns.indexOf(k)]; if (c) return [c, Math.abs(k - n)]; } return null; }, N = lo.length + F2.length, M = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => { if (i >= lo.length) return 0; if (j >= F2.length) return 9; const l = [near(lo[i], -1), near(lo[i], 1)].filter(Boolean); if (!l.length) return 20; return l.reduce((s, [c, k]) => s + Math.hypot(c.x - F2[j].x, c.y - F2[j].y) / k, 0) / l.length; })), r = window.Detect.hungarian(M);
      lo.forEach((n, i) => { if (r[i] >= F2.length || M[i][r[i]] >= 9) return; const k = ns.indexOf(n); guess.add(n); if (k >= 0) got[k] = F2[r[i]]; else { ns.push(n); got.push(F2[r[i]]); } }); } }
    const dark = new Float32Array(W * H); for (let i = 0; i < W * H; i++) dark[i] = Math.max(0, 230 - g[i]);
    // Nummer im Kasten: groß unten oder klein oben rechts. Fast quadratische Kästen können auch hochkant stehen
    const read = (c, a, w, h, t, low) => { const z = Math.cos(a), q = Math.sin(a), T = word(t, (low ? 'bold ' : '') + '$px Ziffern A,Arial,Helvetica,sans-serif'); let b = 0; for (const H0 of low ? [.19, .235, .28] : [.1, .125, .15]) for (let v = low ? h * .5 - .3 : -h * .5 + .06; v < (low ? h * .5 - .08 : -h * .5 + .21); v += 1.2 / s) for (let u = low ? -.45 : w * .5 - .36; u <= (low ? .46 : w * .5 - .1); u += 1.2 / s) b = Math.max(b, seek(dark, W, H, T, H0 * s / 10, a, (c.x + u * z - v * q) * s, (c.y + u * q + v * z) * s)); return b; };
    const look = (c, n) => ({ c, o: (c.w / c.h < (Math.min(c.x, c.y, W / s - c.x, H / s - c.y) < mw * .55 ? 1.3 : mw / mh > 1.16 ? 1.09 : 1.14) ? [0, 1, 2, 3] : [0, 2]).map(k => { const a = c.a + k * Math.PI / 2, w = k % 2 ? c.h : c.w, h = k % 2 ? c.w : c.h; return { a, l: read(c, a, w, h, code(n), true), t: low === 'l' ? 0 : read(c, a, w, h, code(n), false) }; }) }); let low = '', R = ns.map((n, i) => got[i] && look(got[i], n));
    const sum = k => med(R.filter(Boolean).map(r => { const v = r.o.map(o => o[k]).sort((a, b) => b - a); return v[0] * .5 + v[0] - v[1]; })), best = r => Math.max(...r.o.map(o => o.l)); low = sum('l') > sum('t') && med(R.filter(Boolean).map(best)) > .55 ? 'l' : 't';
    // Große Nummern sind gut lesbar: dann entscheidet vor allem die Nummer, welcher Kasten zu welcher Station gehört
    if (med(R.filter(Boolean).map(best)) > .55) {
      const T = all.map(n => L.map(c => look(c, n))), clear = med(L.map((_, j) => { const o = {}; all.forEach((n, i) => { o[code(n)] = best(T[i][j]); }); const v = Object.values(o).sort((a, b) => b - a); return v[0] - v[1]; })); if (window.DBG) console.log('RW klar', clear.toFixed(2)); const N = all.length + L.length, M = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => i >= all.length ? 0 : j < L.length ? 1 - best(T[i][j]) + (at[all[i]] ? Math.min(at[all[i]].v >= .9 ? .3 : .12, edge(L[j], at[all[i]]) * (at[all[i]].v >= .9 ? .15 : .1)) : .1) : .56)), r = window.Detect.hungarian(M);
      if (clear > .02) { low = 'l'; ns.length = 0; got = []; R = []; all.forEach((n, i) => { if (r[i] < L.length && M[i][r[i]] < .56) { ns.push(n); got.push(L[r[i]]); R.push(T[i][r[i]]); } }); guess.clear(); same = twin(true); }
    }
    // Ist die Nummer nicht klar zu lesen, zählt mit, wohin gelaufen wird
    ns.forEach((n, i) => { const r = R[i]; if (!r) return; const p = got[i], j = [ns.indexOf(n + 1), ns.indexOf(n - 1)].map(k => k < 0 ? null : got[k]), go = j.map((b, k) => b && Math.atan2((k ? -1 : 1) * (b.y - p.y), (k ? -1 : 1) * (b.x - p.x))), way = o => go.reduce((v, g) => v + (g === null ? 0 : Math.max(-.6, Math.min(.6, Math.cos(o.a - Math.PI / 2 - g))) * .07), 0), l = r.o.map(o => ({ ...o, v: o[low] + way(o) })).sort((a, b) => b.v - a.v); out[n] = { x: r.c.x, y: r.c.y, a: l[0].a, sure: true, guess: guess.has(n), unsure: guess.has(n) || l[0].v - l[1].v < .06 || low === 't' && l[0].t < .42 && way(l[0]) < .02, d: l[0].v - l[1].v }; if (window.DBG) console.log('RW kasten', n, low, ((l[0].a - Math.PI / 2) % (2 * Math.PI)).toFixed(1), l.map(o => o[low].toFixed(2) + '+' + way(o).toFixed(2)).join(' / ')); });
    for (const n in same) if (out[same[n]]) out[n] = { ...out[same[n]], same: same[n], unsure: !at[n] || edge(got[ns.indexOf(same[n])], at[n]) > 2.4 };
    return out;
  }
  function run(im, o = {}) {
    const f = o.f || field(im, gray(im)); if (!f) return null; WORLD = o.world === undefined ? null : o.world; const k = f.h * (f.x1 - f.x0) / (f.w * (f.y1 - f.y0)), even = o.photo || Math.abs(k - 1) < .13;
    // Feld gestaucht gedruckt, die Schilder aber nicht: mit gleichmäßigem Maßstab lesen, danach die Lage auf echte Meter strecken.
    // Sind die Schilder kleiner gezeichnet als üblich, in passender Vergrößerung noch einmal lesen
    FAINT = !!o.table; BLUR = o.soft !== undefined ? o.soft : o.table && Object.values(o.table).some(c => c.alt) ? 1 : 0; const go = (z, probe) => plan(im, { ...o, probe, wide: even ? 1 : k, f: even && z === 1 ? f : { ...f, w: f.w * z, h: f.h * z / (even ? 1 : k) } }); let z = 1, res = go(1, !even); const base = even && !o.photo ? res : null; if (!o.photo && !res.dealt && res.high && res.high < 8.1) { z = 8.9 / res.high; res = go(z); } else if (!even) res = go(1);
    // Kaum eine Schildnummer sicher gelesen: vielleicht sind sie in hellem Blau gedruckt, das sonst nur Laufpfeile haben
    if (!o.photo && res.klasse !== 'F' && res.good < .4) { BRIGHT = true; const pads = Object.values(res.table).some(c => c.pad) ? [true] : [false]; for (const p of pads) for (const q of even && z === 1 ? [1, .8] : [z]) { if (res.good > .85) break; PADDED = p; const r = go(q); if (r.good > res.good + .05) { res = r; res.z = q; } } z = res.z || z; BRIGHT = PADDED = false; res.hard = res.good < .95; }
    if (even && z === 1) return res; const y = new Map(); if (even) res.obs.forEach(q => { q.y /= z; }); else {
      for (const l of Rally.groups(res.obs)) { const m = l.reduce((s, q) => s + q.y, 0) / l.length; for (const q of l) y.set(q, (m * k + q.y - m) / z); } for (const q of res.obs) q.y = y.has(q) ? y.get(q) : q.y * k / z; }
    for (const w of res.ways || []) for (const p of [w.a, w.b]) { p[0] /= z; p[1] *= (even ? 1 : k) / z; }
    for (const q of res.obs) { q.x = Math.min(f.w - .2, Math.max(.2, q.x / z)); q.y = Math.min(f.h - .2, Math.max(.2, q.y)); } 
    // Geräte und Laufwege haben feste Maße: sie kommen immer aus dem Durchgang ohne Vergrößerung
    if (base && base.T && res !== base) { for (const q of base.T) delete q.of; res.obs = res.obs.filter(q => q.type === 'schild'); res.ways = base.ways; const S = res.obs; equip(res, base.T.filter(q => !['pylone', 'schale'].includes(q.type) || !S.some(o => Math.hypot(o.x - q.x, o.y - q.y) < .7)), f); redWays(res); }
    res.f = f; res.F = flat(im, f); return res;
  }
  function plan(im, { text = [], pics = [], f, table = null, photo = false, wide = 1, probe = false }) {
    const D = window.Detect, P = D.PPM; let t = tableText(text, f);
    if (Object.keys(t.map).length < 5) { const m = table || tableImage(im, f), v = Object.values(m), fci = WORLD || WORLD === null && (t.fci || v.some(a => +a.c >= 400)); t = { fci, klasse: fci ? 'F' : t.klasse, map: {} }; for (const [n, a] of Object.entries(m)) { const k = (!photo || a.cs > .55) && key(a.c, fci); if (k) t.map[n] = { ...k, d: a.d, ...(a.old && { old: a.old }), ...(a.box && { box: a.box }), ...(a.near && { near: a.near.map(c => key(c, fci)).filter(Boolean) }), ...(a.text && a.v > .68 && { fest: true }), ...(a.alt && a.alt.length > 1 && { alt: a.alt.map(o => ({ k: key(o.c, fci), p: o.p })).filter(o => o.k) }) }; } }
    if (!t.klasse) { const c = Object.values(t.map).map(k => k.code[0]); t.klasse = c.includes('3') ? '3' : c.includes('2') ? '2' : c.includes('1') ? '1' : 'B'; }
    const F = flat(im, f), W = F.width, H = F.height, res = { f, klasse: t.klasse, obs: [], table: t.map, F, miss: [] }; let max = 0, seen = null; if (photo) { const g = gray(F), { r, c } = ringNumbers(flat(im, f, 2), rings(F, g, W, H)); seen = { r, c, has: n => c.some(l => l[n] > (t.map[n] ? .7 : .9)) }; }
    for (let n = 1, k = 0; n <= 30 && (!photo || n < 6 || n - max < 4); n++) if ((t.map[n] || seen && seen.has(n)) && ++k >= n * .6 && (n < 3 || t.map[n - 1] || t.map[n - 2] || seen && (seen.has(n - 1) || seen.has(n - 2) || seen.has(n - 3)))) max = n; for (const n in t.map) if (+n > max) delete t.map[n]; if (max < 5) return res;
    const show = c => c.code[0] === 'B' && !(PADDED && c.pad) ? c.code.slice(-2) : c.code.slice(-3); if (probe) { res.high = locate(F, F, [...new Set(Object.values(t.map).map(show))].slice(0, 9), t.fci).h; return res; }
    const mx = f.w / (f.x1 - f.x0), my = f.h / (f.y1 - f.y0), dots = pics.map(p => ({ x: (p.x - f.x0) * mx * P, y: (p.y - f.y0) * my * P, w: p.w * mx, h: p.h * my, r: p.w * mx * P * .47 })).filter(p => p.w > .3 && p.w < .6 && Math.abs(p.w - p.h) < .06 && p.x > 9 && p.y > 9 && p.x < W - 9 && p.y < H - 9), drawn = dots.length === max;
    // Internationale Pläne: die Kreise sind oft kleine, knapp beschnittene Bilder
    if (t.fci && !drawn) for (const p of pics) { const w = p.w * mx, h = p.h * my, x = (p.x - f.x0) * mx * P, y = (p.y - f.y0) * my * P; if (w > .27 && h > .27 && w < .6 && h < .6 && Math.abs(w - h) < .16 && x > 9 && y > 9 && x < W - 9 && y < H - 9 && !dots.some(d => Math.hypot(d.x - x, d.y - y) < 6)) dots.push({ x, y, w, h, r: Math.max(w, h) * P * .47 }); }
    // Stationskreise: im PDF oft einzelne Bilder, meist in der Reihenfolge der Stationen abgelegt; sonst im Bild gesucht
    const g = gray(F); let rs = seen ? seen.r : dots.concat(rings(F, g, W, H, 13, wide).filter(c => !dots.some(d => Math.hypot(d.x - c.x, d.y - c.y) < 9))), sc = seen ? seen.c : []; if (!seen) {
      // je Stelle nur die zwei Kreise weiterprüfen, in denen am ehesten eine Zahl steht
      const dark = black(F), peak = numbers(dark, W, H, rs, max, true).map(l => Math.max(...l)), keep = rs.map((a, i) => !a.s || peak[i] > .3 && rs.filter((b, j) => j !== i && Math.hypot(a.x - b.x, a.y - b.y) < 7 && (peak[j] > peak[i] || peak[j] === peak[i] && j < i)).length < 2);
      rs = rs.filter((_, i) => keep[i]); sc = numbers(dark, W, H, rs, max);
      const fine = flat(im, f, 2), ink = black(fine), full = gray(fine), W2 = fine.width, mix = (q, best) => q.r.forEach((o, j) => { const i = rs.indexOf(o), l = sc[i].map((v, n) => n ? v * .4 + q.c[j][n] * .6 : 0); best[i] = best[i] ? best[i].map((v, n) => Math.max(v, l[n])) : l; });
      const best = [], near = rs.filter(o => { let n = 0, m = 0; for (let j = -14; j < 15; j++) for (let i = -14; i < 15; i++) { const z = Math.round(o.y * 2 + j) * W2 + Math.round(o.x * 2 + i); if (ink[z] === 255 && full[z] < 200) { n++; if (i * i + j * j < 50) m++; } } return n > 6 && m < 8; }); mix(ringNumbers(fine, rs, ink), best); mix(ringNumbers(fine, near, full), best); best.forEach((l, i) => { sc[i] = l; });
      // Mal hat ein verschobener Kreis nur eine Ziffer im Blick: endet eine gut lesbare zweistellige Zahl am selben Ort auf dieselbe Ziffer, gilt sie
      const top = sc.map(l => { let n = 0, v = 0; l.forEach((q, i) => { if (i && q > v) { v = q; n = i; } }); return n; });
      rs.forEach((a, i) => { const n = top[i]; if (n < 10 && rs.some((b, j) => Math.hypot(a.x - b.x, a.y - b.y) < 9 && sc[j].some((v, m) => m > 9 && v > .6 && (m % 10 === n || m > 19 && n === 2 || m < 20 && n === 1)))) sc[i] = sc[i].map((v, m) => m < 10 ? v * .5 : v); });
    } if (!seen) rs.forEach((o, i) => { const e = o.s ? Math.min(.1, Math.max(0, (o.s - 280) / 2000)) : .1; sc[i] = sc[i].map(v => v > .5 ? v + e : v); });
    // jeder Kreis gehört zu genau einer Station
    const NC = Math.max(max, rs.length) + max, own = seen ? [] : D.hungarian(Array.from({ length: NC }, (_, i) => Array.from({ length: NC }, (_, j) => i >= max ? 0 : j < rs.length ? 1 - sc[j][i + 1] : .5))).slice(0, max).map((j, i) => j < rs.length ? { x: rs[j].x, y: rs[j].y, v: sc[j][i + 1] } : null), near = (n, p) => { const o = own[n - 1]; if (o && o.v > .6) { const d = Math.hypot(o.x - p.x, o.y - p.y) / P; return d < 3 ? .55 * (1 - Math.max(0, d - 1.7) / 1.4) : -Math.min(.35, (d - 3) * .12); } let b = 0; rs.forEach((c, i) => { const d = Math.hypot(c.x - p.x, c.y - p.y) / P; if (d < 3) b = Math.max(b, (sc[i][n] - .45) * (1 - Math.max(0, d - 1.7) / 1.4)); }); return b; };
    near.own = own; const G = flat(im, f, 2), list = []; for (let n = 1; n <= max; n++) list.push(t.map[n] ? show(t.map[n]) : '?'); const adds = Object.values(t.map).filter(c => c.add).map(c => 'Z' + c.add), L = photo ? { found: {} } : locate(F, G, list.concat(adds), t.fci, near, !Object.values(t.map).some(c => c.alt) ? [] : list.map((_, i) => { const c = t.map[i + 1], seen = new Set(); return c && c.alt && c.alt.map(o => { const t = show(o.k); seen.add(t); return { t, p: o.p, k: o.k, late: seen.size > 3 }; }); })), px = (f.x1 - f.x0) / f.w * PAD, fp = { x0: f.x0 - px, x1: f.x1 + px, y0: f.y0 - px, y1: f.y1 + px, w: f.w + 2 * PAD, h: f.h + 2 * PAD }, LP = photo && locatePhoto(flat(im, fp), flat(im, fp, 2), list, rs, sc, t.fci, n => t.map[n] && (t.map[n].d > CUT2 || t.map[n].fest));
    const add = (n, x, y, rot, check) => { const c = t.map[n]; res.obs.push({ type: 'schild', code: c.code, ...(c.add && { add: c.add }), nums: [n], x: Math.min(f.w - .3, Math.max(.3, x)), y: Math.min(f.h - .3, Math.max(.3, y)), rot, ...((check || c.d < (Object.keys(t.map).length < max ? CUT2 : CUT)) && { check: true }) }); };
    for (const [n, r] of Object.entries(L.found)) if (r.k && t.map[n]) t.map[n] = { ...r.k, d: r.unsure ? 0 : 1 }; res.high = L.h; const good = Object.entries(L.found).filter(([k, r]) => k[0] !== 'Z' && r.s > .6).length, want = Object.keys(t.map).length; res.good = good / want;
    // Schilder als Bilder im PDF; manche Pläne zerlegen jedes Schild in ungedrehte Streifen, dann bleibt die Blickrichtung geschätzt
    let pc = pics.map(p => ({ x: (p.x - f.x0) * mx, y: (p.y - f.y0) * my, w: p.w * mx, h: p.h * my, a: p.a })).filter(p => p.x > 0 && p.y > 0 && p.x < f.w && p.y < f.h && Math.max(p.w, p.h) < 2.6); const flatPics = pc.every(p => Math.abs(p.a) < .02);
    // genau übereinanderliegende Streifen gehören zu einem Bild
    if (flatPics) { const S = []; for (const p of pc.sort((a, b) => a.y - b.y)) { const s = S.find(q => Math.abs(q.x - p.x) < .04 && Math.abs(q.w - p.w) < .05 && Math.abs(q.y + q.h / 2 - (p.y - p.h / 2)) < .07 && q.h + p.h < 2.6); if (s) { const y0 = s.y - s.h / 2, y1 = p.y + p.h / 2; s.y = (y0 + y1) / 2; s.h = y1 - y0; } else S.push({ ...p }); } pc = S; }
    if (flatPics) { const G = []; for (const p of pc.filter(p => Math.min(p.w, p.h) > .35 && Math.max(p.w, p.h) > .7)) { const t = G.filter(g => g.some(q => Math.hypot(q.x - p.x, q.y - p.y) < .64)), u = [p].concat(...t); for (const g of t) G.splice(G.indexOf(g), 1); G.push(u); } pc = G.map(g => { const x0 = Math.min(...g.map(p => p.x - p.w / 2)), x1 = Math.max(...g.map(p => p.x + p.w / 2)), y0 = Math.min(...g.map(p => p.y - p.h / 2)), y1 = Math.max(...g.map(p => p.y + p.h / 2)); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, a: 0 }; }); }
    pc = pc.filter(p => Math.min(p.w, p.h) > .55);
    const late = [];
    const S2 = t.fci && flat(im, f, 2), CD = S2 && cards(S2, P * 2), at2 = {}; if (CD) { if (CD.length >= want * .6) { const m = k => { const v = CD.map(c => c[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, w = m('w'), h = m('h'); for (const [n, r] of Object.entries(L.found)) { if (n[0] === 'Z' || n === 'S' || !(r.s > .6)) continue; const o = mid(r, t.fci), x = o.x / P, y = o.y / P; if (!CD.some(c => Math.hypot(c.x - x, c.y - y) < .9)) CD.push({ x, y, w, h, a: r.a, col: .3, fill: .8 }); } } for (let n = 1; n <= max; n++) { const o = LP ? LP.own[n - 1] > .5 && LP.at[n - 1] : own[n - 1] && own[n - 1].v > .6 && own[n - 1]; if (t.map[n] && o && !CD.some(c => { const z = Math.cos(c.a), q = Math.sin(c.a), dx = o.x / P - c.x, dy = o.y / P - c.y; return Math.abs(dx * z + dy * q) < c.w / 2 - .06 && Math.abs(dy * z - dx * q) < c.h / 2 - .06; })) at2[n] = { x: o.x / P, y: o.y / P, v: LP ? LP.own[n - 1] : o.v }; } if (LP || CD.length >= want * .8) pc = CD; if (window.DBG) for (const c of CD) console.log('RW karte', c.x.toFixed(2), c.y.toFixed(2), c.w.toFixed(2), c.h.toFixed(2), c.a.toFixed(2)); }
    if (window.DBG && CD) for (let n = 1; n <= max; n++) { let b = 0, j = -1; rs.forEach((c, i) => { if (sc[i][n] > b) { b = sc[i][n]; j = i; } }); console.log('RW kreis', n, b.toFixed(2), 'own', (LP ? LP.own[n - 1] || 0 : own[n - 1] ? own[n - 1].v : 0).toFixed(2), j < 0 ? '' : (rs[j].x / P).toFixed(1) + ',' + (rs[j].y / P).toFixed(1), 'von', rs.length); }
    const DL = CD ? deal(S2, P * 2, CD, at2, n => show(t.map[n]), Object.keys(t.map).map(Number)) : {};
    res.dealt = Object.keys(DL).length >= want * .8; if (Object.keys(DL).length > want * .4) { for (const n of Object.keys(t.map).map(Number).sort((a, b) => !!(DL[a] && DL[a].same) - !!(DL[b] && DL[b].same))) { const q = DL[n], p = at2[n], s = q && q.same && res.obs.find(o => o.nums.includes(+q.same)), l = (!q || q.guess) && L.found[n], m = l && l.s > .6 && mid(l, t.fci); if (s) { s.nums = s.nums.concat(n).sort((a, b) => a - b); if (q.unsure) s.check = true; } else if (m && !Object.keys(DL).some(k => +k !== n && Math.hypot(DL[k].x - m.x / P, DL[k].y - m.y / P) < .8)) add(n, m.x / P, m.y / P, l.a - Math.PI / 2, false); else if (q) { let a = q.a; const p = at2[n] || q; if (!q.sure) { const b = at2[n + 1] || at2[n - 1], k = at2[n + 1] ? 1 : -1; if (b && Math.cos(a - Math.PI / 2 - Math.atan2(k * (b.y - p.y), k * (b.x - p.x))) < 0) a += Math.PI; } add(n, q.x, q.y, a - Math.PI / 2, q.unsure); } else if (p) late.push([n, p.x, p.y]); } }
    else if (LP) {
      for (let n = 1; n <= max; n++) { const r = LP.found[n], k = LP.own[n - 1] > .55 && LP.at[n - 1]; if (r && r.guess) { t.map[n] = { ...key(r.text, t.fci), d: 1 }; } if (!t.map[n]) continue; if (r) { const m = mid(r, t.fci); add(n, m.x / P, m.y / P, r.a - Math.PI / 2, r.guess || r.s < .45 || r.c > .45); } else if (k) late.push([n, k.x / P, k.y / P]); }
    } else if (good > want * .6 && !(t.fci && pc.length >= want * .8)) for (let n = 1; n <= max; n++) {
      if (!t.map[n]) continue; const r = L.found[n], o = own[n - 1];
      if (r) { const m = mid(r, t.fci); add(n, m.x / P, m.y / P, r.a - Math.PI / 2, r.s < .5 && near(n, m) < .1 || near(n, m) < -.2); } else if (o && o.v > .6) late.push([n, o.x / P, o.y / P]);
    } else {                                                   // Schildnummern im Feld unlesbar klein: über die Stationskreise gehen
      const N = Math.max(max, rs.length) + max, M = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => i >= max ? 0 : j < rs.length ? 1 - sc[j][i + 1] : .55)), as = D.hungarian(M), at = []; for (let i = 0; i < max; i++) if (as[i] < rs.length) at[i + 1] = { x: rs[as[i]].x / P, y: rs[as[i]].y / P };
      const ns = Object.keys(t.map).map(Number).filter(n => at[n]), K = Math.max(ns.length, pc.length) + ns.length, Q = Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => { if (i >= ns.length) return 0; const p = pc[j]; if (!p) return 2.6; const c = Math.cos(p.a), s = Math.sin(p.a), dx = at[ns[i]].x - p.x, dy = at[ns[i]].y - p.y; return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - p.w / 2), Math.max(0, Math.abs(dy * c - dx * s) - p.h / 2)) + .1 * Math.hypot(dx, dy); })), ps = pc.length ? D.hungarian(Q) : [];
      ns.forEach((n, i) => { const p = Q[i][ps[i]] < 2.5 && pc[ps[i]], b = at[n], q = at[n + 1] || at[n - 1] || b, k = at[n + 1] ? 1 : -1; const go = Math.atan2(k * (q.y - b.y), k * (q.x - b.x)), dia = Math.abs(p.w - p.h) < .2, rot = !flatPics ? p.a - Math.PI / 2 : dia ? go : p.w > p.h ? (Math.sin(go) > 0 ? 1 : -1) * Math.PI / 2 : Math.cos(go) > 0 ? 0 : Math.PI; if (p) { add(n, p.x, p.y, rot, false); if (flatPics) res.guess = true; } else late.push([n, b.x, b.y, Math.atan2(k * (q.y - b.y), k * (q.x - b.x))]); });
    }
    // Steht am Kreis kein eigenes Schild, aber dasselbe Schild einer anderen Station, wird es zweimal gelaufen
    for (const [n, x, y, rot = 0] of late) { const c = t.map[n], s = res.obs.filter(o => o.type === 'schild' && !o.check && o.code === c.code && (o.add || '') === (c.add || '') && Math.hypot(o.x - x, o.y - y) < 2.4).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; if (s) s.nums = s.nums.concat(n).sort((a, b) => a - b); else { add(n, x, y, rot, true); Object.defineProperty(res.obs[res.obs.length - 1], 'ring', { value: true }); } }      // ring: nur der Nummernkreis, das Schild selbst ist nicht gefunden
    // Auf Fotos steht das Schild neben dem Kreis, nicht darauf: das freie Schild dort suchen, samt Blickrichtung
    if ((photo || table) && !t.fci) { const R = res.obs.filter(o => o.ring), c = n => { const o = photo ? LP && LP.own[n - 1] > .55 && LP.at[n - 1] : own[n - 1] && own[n - 1].v > .55 && own[n - 1]; return o ? { x: o.x / P, y: o.y / P } : null; };
      const B = R.length ? beside2(marks(G), R.map(o => ({ n: o.nums[0], x: o.x, y: o.y, t: o.code })), res.obs.filter(o => o.type === 'schild' && !o.ring).map(o => ({ n: o.nums[0], x: o.x, y: o.y, k: c(o.nums[0]) })), G) : {};
      for (const o of R) { const m = B[o.nums[0]]; if (!m) continue; Object.defineProperty(o, 'kreis', { value: { x: o.x, y: o.y } }); o.x = m.x; o.y = m.y; if (m.a !== undefined) o.rot = m.a - Math.PI / 2; } }
    // Ähnliche Nummern vertauscht (316 und 326): beide stehen weit weg von ihren Nachbarstationen, getauscht stehen beide daneben
    if (!photo) { const S = res.obs.filter(o => o.type === 'schild' && o.nums.length === 1), code = o => String(o.code).slice(-3), like = (a, b) => [...code(a)].filter((c, i) => c !== code(b)[i]).length === 1, by = (n, p) => Math.min(99, ...S.filter(o => Math.abs(o.nums[0] - n) === 1).map(o => Math.hypot(o.x - p.x, o.y - p.y)));
      // Nur wenn ein klar gelesener Nummernkreis widerspricht und keines der beiden bei seinem eigenen steht
      const off = o => { const c = own[o.nums[0] - 1]; return c && c.v > .85 ? Math.hypot(o.x - c.x / P, o.y - c.y / P) : null; };
      for (const a of S) for (const b of S) { const m = a.nums[0], n = b.nums[0], d = [off(a), off(b)].filter(v => v !== null); if (n - m > 1 && d.length && d.every(v => v > 4) && like(a, b) && by(m, a) > 4 && by(n, b) > 4 && by(m, b) < 3 && by(n, a) < 3) { for (const k of ['x', 'y', 'rot']) [a[k], b[k]] = [b[k], a[k]]; a.check = b.check = true; if (window.DBG) console.log('RW tausch', m, n); } } }
    const has = new Set(res.obs.flatMap(o => o.nums)); res.miss = Array.from({ length: max }, (_, i) => i + 1).filter(n => !has.has(n));
    // Start und Ziel
    const st = n => res.obs.find(o => o.nums.includes(n)), last = Math.max(0, ...has), B = blobs(F, W, H, photo).map(b => ({ ...b, x: b.x / P, y: b.y / P })).filter(b => !res.obs.some(o => Math.hypot(o.x - b.x, o.y - b.y) < .9)), pick = (l, o) => o && l.sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0];
    // Internationale Pläne: Start und Ziel sind Bilder ganz ohne Rot, der Start fast ganz blau, der Stern nur zum Teil
    const free = (lo, hi, not) => pc.filter(p => { if (Math.min(p.w, p.h) < .7 || Math.max(p.w, p.h) > 2 || res.obs.concat(not || []).some(o => Math.hypot(o.x - p.x, o.y - p.y) < .9)) return false; let n = 0, b = 0, r = 0; const q = .38 * Math.min(p.w, p.h) * P; for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const x = Math.round(p.x * P + i), y = Math.round(p.y * P + j); if (x < 0 || y < 0 || x >= W || y >= H) continue; const z = (y * W + x) * 4, D0 = F.data; n++; if (D0[z + 2] > 80 && D0[z + 2] - D0[z] > 40) b++; if (D0[z] - D0[z + 2] > 60) r++; } return n && r < n * .01 && b > n * lo && b < n * hi; });
    // Ring mit leerer Mitte ist der Kreis um eine Pylone, nicht der rote Zielstern
    const ring = b => { let n = 0, k = 0; for (let j = -.12; j <= .121; j += .04) for (let i = -.12; i <= .121; i += .04) { const z = (Math.round((b.y + j) * P) * W + Math.round((b.x + i) * P)) * 4; n++; if (F.data[z] - F.data[z + 2] > 50 && F.data[z] - F.data[z + 1] > 50) k++; } return k < n * .4; };
    const first = st(Math.min(...has)), a = pick(B.filter(b => b.c === (t.fci ? 3 : 1) && b.fill > .7 && Math.min(b.w, b.h) > (photo ? .52 : .55)), first)
      || !t.fci && !photo && pick(B.filter(b => b.c === 1 && b.fill > .38 && b.fill < .62 && Math.min(b.w, b.h) > .9 && Math.abs(b.w - b.h) < .25), first) || t.fci && pick(free(.6, 1), first), z = pick(B.filter(b => b.c === (t.fci ? 3 : 2) && b.fill > (photo ? .2 : .27) && b.fill < .58 && Math.max(b.w, b.h) > .62 && (t.fci || !ring(b))), st(last)) || t.fci && pick(free(.14, .72, a), st(last)) || !t.fci && pick(blobs(F, W, H, photo, true).map(b => ({ ...b, x: b.x / P, y: b.y / P })).filter(b => b.c === 2 && b.fill > .26 && b.fill < .62 && Math.min(b.w, b.h) > .4 && Math.max(b.w, b.h) < 1.6 && Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.5 && !ring(b) && !res.obs.some(o => Math.hypot(o.x - b.x, o.y - b.y) < 1.3)), st(last)), o1 = st(Math.min(...has)), o2 = st(last);
    if (a) res.obs.unshift({ type: 'schild', code: 'start', nums: [], x: a.x, y: a.y, rot: Math.atan2(o1.y - a.y, o1.x - a.x), ...(a.w && { area: a }) });
    if (z) res.obs.push({ type: 'schild', code: 'ziel', nums: [], x: z.x, y: z.y, rot: Math.atan2(z.y - o2.y, z.x - o2.x) });
    // Pläne nach der Ordnung vor 2027: 302 mit Zusatz a bis e war „Umdrehen, aus dem Winkel in Vorsitz“ (jetzt 214), 116 war „Doppelkehrt“ (jetzt 36)
    if (!t.fci) for (const o of res.obs) { const c = t.map[o.nums[0]]; if (!c) continue; const to = o.code === '3-302' && c.add ? '2-214' : c.old; if (to) { (res.old = res.old || []).push([o.nums[0], +o.code.slice(-3), to === '2-214' ? '214' : '36']); o.code = to; } }
    for (const o of res.obs) if (o.type === 'schild' && Rally.SIGNS[o.code].add && !o.add) o.check = true;      // Zusatzschild ist Pflicht, war aber nicht zu lesen
    if (!t.fci) boxes(F, res.obs);
    // Geräte aus dem Plan. Wo der Plan sie zeigt, stellt die App zu diesem Schild nichts mehr selbst dazu
    const alt = o => o.kreis ? { ...o, ...o.kreis } : o, T = things(G, res.obs.map(alt), photo && LP.all.filter(w => w.v > .9 && w.u > -.2).map(w => { const m = mid(w, t.fci); return { x: m.x / P, y: m.y / P }; }), !!table && !photo, !!t.fci);
    if (photo && !t.fci) for (const b of B) if (b.c === 2 && Math.min(b.w, b.h) > .95 && Math.max(b.w, b.h) < 2.9 && Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.3 && b.fill > .12 && b.fill < .4 && ring(b) && !T.some(q => q.type === 'kegel' && Math.hypot(q.x - b.x, q.y - b.y) < 1)) { T.push({ type: 'kegel', x: b.x, y: b.y, rot: 0 }); if (!T.some(q => q.type === 'kreis' && Math.hypot(q.x - b.x, q.y - b.y) < 1)) T.push({ type: 'kreis', x: b.x, y: b.y, rot: 0 }); }
    if (table && !photo) lone(T, res.obs); res.T = T; equip(res, T, f);
    try { res.ways = ways(F, res.obs.map(alt), t.fci, !!table);
    // Foto: der gedruckte Feldrand und bräunliche Stellen vom Tisch sind keine Laufwege
    if (photo) { const X = W / P, Y = H / P, m = .55, pale = c => { const v = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)); return v[0] > v[2] + 20 && v[0] >= v[1] && Math.max(...v) - Math.min(...v) < 130; };
      res.ways = res.ways.filter(({ a, b, c }) => !(a[0] < m && b[0] < m || a[1] < m && b[1] < m || a[0] > X - m && b[0] > X - m || a[1] > Y - m && b[1] > Y - m) && !(/^#/.test(c) && pale(c))); }
   
    if (photo || table) res.obs = res.obs.filter(o => o.type !== 'sprung' || Math.min(o.x, o.y, f.w - o.x, f.h - o.y) > .45);
    redWays(res); } catch (e) { console.error(e); }
    straight(res, F);
    if (res.need && res.obs.some(o => o.type === 'sprung')) res.need = res.need.filter(q => q[1] !== 'Hürde'); res.small = !!table && !photo && res.obs.filter(o => o.check).length > max * .3;
    return res;
  }
  // Vergleichsziffern kommen mit der App, damit jedes Handy gleich liest
  const ready = () => Promise.all([Kern.ready(), document.fonts.load('20px Tabelle', 'Halt'), ...['A', 'C'].flatMap(f => ['', 'bold '].map(b => document.fonts.load(b + '20px "Ziffern ' + f + '"', '0123')))]).catch(() => {});
  window.RallyFoto = { CUT, key, unite, ready, hire, rest, STEP, photo, run, runAt, field, gray, straighten, pics, words };
})();
