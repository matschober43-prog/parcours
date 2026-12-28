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
    const w = im.width, h = im.height, X = lines(g, w, h, true, 0, Math.round(h * .8)), Y = X && lines(g, w, h, false, Math.max(0, X.a | 0), Math.min(w, X.b | 0)); if (!X || !Y || Math.abs(X.d / Y.d - 1) > .25) return null;
    const q = window.Detect.findFrame(im), snap = (a, b, L) => { const n = (b - a) / L.d; return Math.abs(n - Math.round(n)) < .25 && Math.round(n) >= L.n && Math.round(n) <= L.n + 3 ? [a, b, Math.round(n)] : null; };
    // sonst vom Raster aus höchstens drei Felder nach außen bis zum durchgezogenen Rand
    const solid = (v, vert) => { const [p, e] = vert ? [Y.a, Y.b] : [X.a, X.b]; let c = 0, n = 0; for (let t = p; t < e; t += 3) { n++; if (g[vert ? Math.round(t) * w + v : v * w + Math.round(t)] < 215) c++; } return c > n * .8; };
    const grow = (L, vert) => { const N = vert ? w : h, end = (o, s) => { let hit = null; for (let k = 0; k < 4; k++) for (let e = -Math.round(L.d * .2); e <= L.d * .2; e++) { const v = Math.round(o + s * (k * L.d + e)); if (hit === null && v > 1 && v < N - 1 && solid(v, vert)) hit = v; } return hit === null ? o : hit; }, a = end(L.a, -1), b = end(L.b, 1); return [a, b, Math.round((b - a) / L.d)]; };
    const x = (q && snap((q[0][0] + q[3][0]) / 2, (q[1][0] + q[2][0]) / 2, X)) || grow(X, true), y = (q && snap((q[0][1] + q[1][1]) / 2, (q[2][1] + q[3][1]) / 2, Y)) || grow(Y, false);
    return { x0: x[0], x1: x[1], y0: y[0], y1: y[1], w: x[2], h: y[2], framed: !!q };
  }

  /* ---------- Tabelle ---------- */
  const key = (c, fci) => { const m = /^0*(\d{1,3})\s*([a-e])?$/i.exec(c); if (!m) return null; const n = m[1].padStart(3, '0'), k = fci ? 'F' + n : (n < 100 ? 'B-' : n[0] + '-') + n; return Rally.SIGNS[k] ? { code: k, add: m[2] && m[2].toLowerCase() } : null; };
  function tableText(text, f) {
    const all = text.map(t => t.s).join(' '), fci = /FCI/i.test(all), T = text.filter(t => (t.y > f.y1 - 4 || t.x > f.x1 - 4) && Math.abs(t.r) < .1), out = {};
    for (const a of T) { const n = /^(\d{1,2})$/.exec(a.s.trim()); if (!n || +n[1] < 1 || +n[1] > 30) continue; const r = T.filter(b => b !== a && Math.abs(b.y - a.y) < a.h * .7 && b.x > a.x + 2 && b.x < a.x + f.w * .11 * (f.x1 - f.x0) / f.w).sort((p, q) => p.x - q.x)[0], k = r && (key(r.s.trim(), fci) || key(r.s.trim().split(/\s/)[0], fci)); if (k && !out[n[1]]) { out[n[1]] = k; if (k.code === '1-116' && T.some(b => /doppelkehrt/i.test(b.s) && Math.abs(b.y - r.y) < a.h * .7 && b.x >= r.x && b.x < r.x + f.w * .2 * (f.x1 - f.x0) / f.w)) k.old = 'B-036'; } }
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
  function seek(map, W, H, T, z, a, x, y) {
    const c = Math.cos(a) * z, s = Math.sin(a) * z, A = T.A, L = A.length; let q = 0, m = 0, e = 0; x += .5; y += .5;
    for (let k = 0; k < L; k += 3) { const u = A[k], v = A[k + 1], i = x + u * c - v * s | 0, j = y + u * s + v * c | 0; if (i < 0 || j < 0 || i >= W || j >= H) continue; const g = map[j * W + i]; if (g) { q += A[k + 2] * g; m += g; e += g * g; } }
    const n = L / 3; e -= m * m / n; return e < n * 150 ? 0 : q / Math.sqrt(e);
  }
  // Die Schildnummern sind einfarbig: auf VDH-Plänen dunkelblau (Pfeile reinblau), auf FCI-Plänen reinblau (Zeichnungen dunkelblau)
  function codeInk(im, pure) { const n = im.width * im.height, d = im.data, o = new Float32Array(n); for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], v = b - (r + g) / 2, al = (255 - (r + g) / 2) / 255; if (v < 14) continue; const cb = 255 - (255 - b) / al; o[i] = Math.min(150, pure ? v * .75 : v) * Math.max(0, Math.min(1, pure ? (cb - 160) / 22 : (222 - cb) / 25)); } return o; }
  function clusters(map, W, H) {
    const R = 2, M = new Uint8Array(W * H), out = []; for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (map[y * W + x] > 30) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) M[(y + j) * W + x + i] = 1;
    const st = new Int32Array(W * H); for (let k = 0; k < M.length; k++) { if (M[k] !== 1) continue; let n = 0; st[n++] = k; M[k] = 2; let sx = 0, sy = 0, sw = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0, v = map[q]; sx += x * v; sy += y * v; sw += v; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const p of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (p > 0 && p < M.length && M[p] === 1) { M[p] = 2; st[n++] = p; } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (Math.max(w, h) < 9 || sw < 1100 || Math.min(w, h) > 64 || Math.max(w, h) > 130) continue; out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, big: Math.hypot(w, h) > 38 }); }
    return out;
  }
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function read(map, W, H, c, text) {                          // die vier besten Lagen eines Textes an einer Stelle
    const L = []; const sx = c.big ? c.w / 2 : 2.5, sy = c.big ? c.h / 2 : 2.5;
    for (const font of FONTS) { const T = word(text, font), half = T.half || (T.half = { A: Float32Array.from(T.P.filter((_, i) => i % 2).flat()) }); for (const h of [8.3, 10.4]) for (let a = 0; a < 24; a++) for (let dy = -sy; dy <= sy; dy += 2.5) for (let dx = -sx; dx <= sx; dx += 2.5) { const v = seek(map, W, H, half, h / 10, a * Math.PI / 12, c.x + dx, c.y + dy); if (v > (c.big ? .25 : .12)) L.push({ v, x: c.x + dx, y: c.y + dy, h, a: a * Math.PI / 12, T }); } }
    L.sort((p, q) => q.v - p.v); const top = []; for (const l of L) { if (top.some(t => turn(t.a, l.a) < .5 && Math.hypot(t.x - l.x, t.y - l.y) < 9)) continue; top.push(l); if (top.length > 3) break; }
    return top.map(b => { b.v = seek(map, W, H, b.T, b.h / 10, b.a, b.x, b.y); for (const [d, da, dh] of [[1.2, .1, .8], [.5, .04, .3]]) for (let go = 0; go < 3; go++) { let t = b; for (const dx of [-d, 0, d]) for (const dy of [-d, 0, d]) for (const e of [-da, 0, da]) for (const g of [-dh, 0, dh]) { const v = seek(map, W, H, b.T, (b.h + g) / 10, b.a + e, b.x + dx, b.y + dy); if (v > t.v) t = { v, x: b.x + dx, y: b.y + dy, h: b.h + g, a: b.a + e, T: b.T }; } if (t === b) break; b = t; } return b; });
  }
  // Zweiter Blick in doppelter Auflösung: jede Ziffer einzeln, damit 408 und 409 oder 121 und 421 nicht verwechselt werden
  function digits(map, W, H, r, text, font) {
    const n = text.length, z = r.h / 10, c = Math.cos(r.a), s = Math.sin(r.a), adv = word(text, font).w / n; let sum = 0, low = 1;
    for (let i = 0; i < n; i++) { const T = word(text[i], font), u0 = (i - (n - 1) / 2) * adv; let b = -1; for (let du = -2; du <= 2; du += .5) for (let dv = -1; dv <= 1; dv += .5) { const u = (u0 + du) * z, v = dv * z, q = seek(map, W, H, T, z, r.a, r.x + u * c - v * s, r.y + u * s + v * c); if (q > b) b = q; } sum += b; low = Math.min(low, b); }
    return sum / n * .6 + low * .4;
  }
  // Wo liegt das Schildbild zur Nummer? VDH-Pläne: darunter. FCI-Pläne: darüber. Trennt 01 von einer auf dem Kopf stehenden 10
  function under(g, W, H, r) { const c = Math.cos(r.a), s = Math.sin(r.a); let a = 0, b = 0; for (let v = r.h * .9; v < 34; v += 2) for (let u = -14; u <= 14; u += 2) for (const q of [-v, v]) { const x = Math.round(r.x + u * c - q * s), y = Math.round(r.y + u * s + q * c), k = x < 0 || y < 0 || x >= W || y >= H ? 0 : Math.max(0, 235 - g[y * W + x]); if (q > 0) b += k; else a += k; } return (b - a) / (a + b + 1500); }
  // FCI-Pläne: die Nummer steht dicht über dem unteren Rand des Schildkastens
  function edge(g, W, H, r) { const c = Math.cos(r.a), s = Math.sin(r.a), row = v => { let t = 0; for (let u = -20; u <= 20; u++) { const x = Math.round(r.x + u * c - v * s), y = Math.round(r.y + u * s + v * c); t += x < 0 || y < 0 || x >= W || y >= H ? 0 : Math.min(120, 255 - g[y * W + x]); } return t / 41 / 120; }; let a = 0, b = 0; for (let v = r.h * .62; v < r.h * 1.4; v += .7) { a = Math.max(a, row(-v)); b = Math.max(b, row(v)); } return b - a; }
  // Schildmitte zur Lage der Nummer
  const mid = (r, pure) => { const up = pure ? 18 : r.u < -.25 ? 13 : -13; return { x: r.x + Math.sin(r.a) * up, y: r.y - Math.cos(r.a) * up }; };
  // Stationskreise: dünner Ring, innen und außen hell. Darin steht die Stationsnummer immer aufrecht
  function rings(F, g, W, H) {
    const D = F.data, sat = c => { let t = 0; for (const [a, b] of C) { let v = 0, w = 255; for (const r of [c.r, c.r + .6]) { const i = (Math.round(c.y + b * r) * W + Math.round(c.x + a * r)) * 4, q = Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2]); v = Math.max(v, q); } t += v; } return t / N; };
    const N = 24, C = Array.from({ length: N }, (_, k) => { const a = (k * 7 % N) / N * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; }), all = [], at = (x, y) => g[Math.round(y) * W + Math.round(x)];
    for (let r = 5.5; r < 10.5; r += .5) for (let y = 13; y < H - 13; y++) for (let x = 13; x < W - 13; x++) { let ok = 0, sum = 0; for (let k = 0; k < N; k++) { const [c, s] = C[k], v = Math.min(at(x + c * r, y + s * r), at(x + c * (r + .6), y + s * (r + .6))), d = Math.min(at(x + c * (r + 3), y + s * (r + 3)), 255) - v; if (d > 14) { ok++; sum += Math.min(d, 90); } if (k - ok > 7) break; } if (ok >= 17) all.push({ x, y, r, s: ok * 20 + sum / N }); }
    all.sort((a, b) => b.s - a.s); const out = []; for (const c of all) { if (out.length > 140) break; if (!out.some(o => Math.hypot(o.x - c.x, o.y - c.y) < 9) && sat(c) < 60) out.push(c); } return out;
  }
  function numbers(g, W, H, rs, max) {
    const m = new Float32Array(g.length); for (let i = 0; i < g.length; i++) m[i] = Math.max(0, 215 - g[i]);
    const font = 'normal $px Arial,Helvetica,sans-serif', sc = rs.map(c => { const l = [0]; for (let n = 1; n <= max; n++) { const T = word(String(n), font); let b = 0; for (const z of [.68, .78, .9]) for (let dy = -1.5; dy <= 1.5; dy += .75) for (let dx = -1.5; dx <= 1.5; dx += .75) { let q = 0, a = 0, e = 0, k = 0, ta = 0, te = 0; for (const [u, v, t] of T.P) { if (Math.hypot(u * z, v * z) > c.r - 1.2) continue; const w = m[Math.round(c.y + v * z + dy) * W + Math.round(c.x + u * z + dx)]; q += t * w; a += w; e += w * w; ta += t; te += t * t; k++; } e -= a * a / k; te -= ta * ta / k; if (e > k * 200) b = Math.max(b, (q - ta * a / k) / Math.sqrt(e * te)); } l.push(b); } return l; });
    return sc;
  }
  // Jede Nummer der Tabelle bekommt genau eine Fundstelle, jede Fundstelle höchstens eine Nummer
  function locate(F, G, list, pure, near) {
    const W = F.width, H = F.height, P = window.Detect.PPM, k2 = G.width / W, map = codeInk(F, pure), fine = codeInk(G, pure), cs = clusters(map, W, H), g = gray(F), T = [...new Set(list)], N = T.length, aux = T.map(t => t[0] === 'Z');
    const spots = []; cs.forEach((c, i) => { for (let k = Math.max(1, Math.round(Math.hypot(c.w, c.h) / 34 + .28)); k > 0; k--) spots.push(i); });
    const Q = T.map(t => cs.map(c => read(map, W, H, c, t))), h = med(Q.flatMap(r => { const b = r.flat().reduce((p, q) => q.v > p.v ? q : p, { v: -1 }); return b.v > .6 ? [b.h] : []; }).concat(10));
    const R = Q.map((l, i) => l.map(o => o.map(r => {
      const at = { x: r.x * k2, y: r.y * k2, h: r.h * k2, a: r.a }; r.d = Math.max(...FONTS.map(f => digits(fine, G.width, G.height, at, T[i], f)));
      r.s = r.v * .4 + r.d * .6 - Math.min(.3, Math.abs(r.h / h - 1) * .6) + (pure ? -.12 : T[i].length > 2 ? .04 : .12) * (r.u = under(g, W, H, r)) + (pure ? .2 * edge(g, W, H, r) : 0); r.t = r.s + (aux[i] ? 0 : Math.max(...list.map((t, n) => t === T[i] ? near(n + 1, mid(r, pure)) : 0)) * .6); return r;
    }).reduce((p, q) => q.s > p.s ? q : p, { s: 0, t: 0, v: 0, x: 0, y: 0, h, a: 0 })));
    // Jede Nummer der Tabelle bekommt höchstens eine Fundstelle und umgekehrt
    const none = i => aux[i] ? .42 : .9, cols = Math.max(N, spots.length) + N, M = T.map((_, i) => Array.from({ length: cols }, (_, j) => j >= spots.length ? none(i) : 1 - R[i][spots[j]].t)); while (M.length < cols) M.push(new Array(cols).fill(0));
    const as = window.Detect.hungarian(M).slice(0, N).map(j => j < spots.length ? j : -1);
    // Aufeinanderfolgende Stationen stehen nah beieinander: letzte Verwechslungen durch Umstecken auflösen
    const seq = list.filter(t => t[0] !== 'Z').map(t => T.indexOf(t)), way = () => { let e = 0, l = null; for (const i of seq) { if (as[i] < 0) { l = null; continue; } const c = R[i][spots[as[i]]]; if (l) e += Math.min(.3, Math.max(0, Math.hypot(c.x - l.x, c.y - l.y) / P - 6) * .012); l = c; } return e; };
    const cost = () => as.reduce((t, j, i) => t + (j < 0 ? none(i) + .3 : 1 - R[i][spots[j]].t), 0) + way(); let cur = cost();
    for (let go = 0, on = true; on && go < 12; go++) { on = false; for (let i = 0; i < N; i++) for (let j = -1; j < spots.length; j++) { const old = as[i]; if (j === old) continue; const k = j < 0 ? -1 : as.indexOf(j), free = k < 0 ? [null] : [old, -1, ...spots.map((_, q) => q).filter(q => !as.includes(q))]; for (const q of free) { const o = as[i]; as[i] = j; if (k >= 0) as[k] = q; const e = cost(); if (e < cur - 1e-6) { cur = e; on = true; break; } as[i] = o; if (k >= 0) as[k] = j; } } }
    const out = {}; T.forEach((t, i) => { const r = as[i] >= 0 ? R[i][spots[as[i]]] : null; if (r && r.t > (aux[i] ? .5 : .2)) out[t] = r; });
    return { found: out, h, cs, R, T, free: (t, n) => { const i = T.indexOf(t); let b = null; spots.forEach((c, j) => { const r = R[i][c]; if (!as.includes(j) && r.s > .5 && near(n, mid(r, pure)) > .1 && (!b || r.t > b.t)) b = r; }); return b; } };
  }
  const FONTS = ['bold $px Arial,Helvetica,sans-serif', 'bold $px Calibri,Carlito,Verdana,sans-serif'];
  const flat = (im, f, k = 1) => { const P = window.Detect.PPM * k; return window.Detect.warp(im, [[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1]], Math.round(f.w * P), Math.round(f.h * P)); };
  /* ---------- Tabelle aus dem Bild lesen (Foto, Screenshot, gescanntes PDF) ---------- */
  const BW = 10, BH = 14; let DT = null;
  function shape(get, x0, y0, x1, y1) { const v = [], w = x1 - x0, h = y1 - y0; for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) { let t = 0; for (const p of [.25, .75]) for (const q of [.25, .75]) { const x = x0 + (i + p) / BW * w - .5, y = y0 + (j + q) / BH * h - .5, a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b; t += get(a, b) * (1 - f) * (1 - g) + get(a + 1, b) * f * (1 - g) + get(a, b + 1) * (1 - f) * g + get(a + 1, b + 1) * f * g; } v.push(t); } const m = v.reduce((a, b) => a + b, 0) / v.length; let e = 0; for (let i = 0; i < v.length; i++) { v[i] -= m; e += v[i] * v[i]; } e = Math.sqrt(e) || 1; return { v: v.map(q => q / e), r: Math.log(w / h) }; }
  function digitForms() {
    if (DT) return DT; DT = []; const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 90;
    for (const f of ['$px Arial,Helvetica,sans-serif', 'bold $px Arial,Helvetica,sans-serif', '$px Calibri,Carlito,Verdana,sans-serif', 'bold $px Calibri,Carlito,Verdana,sans-serif']) for (const d of '0123456789abcde') { x.clearRect(0, 0, 90, 90); x.font = f.replace('$', 60); put(x, d, 20, 70, x.measureText('0').actualBoundingBoxAscent, /bold/.test(f), /Arial/.test(f)); const a = x.getImageData(0, 0, 90, 90).data; let x0 = 90, x1 = 0, y0 = 90, y1 = 0; for (let j = 0; j < 90; j++) for (let i = 0; i < 90; i++) if (a[(j * 90 + i) * 4 + 3] > 127) { x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); y0 = Math.min(y0, j); y1 = Math.max(y1, j + 1); } DT.push({ d, ...shape((p, q) => p < 0 || q < 0 || p > 89 || q > 89 ? 0 : a[(q * 90 + p) * 4 + 3], x0, y0, x1, y1) }); }
    return DT;
  }
  function tableImage(im, f) {      // Fotos sind blasser: mehrere Schwellen, die mit den meisten Treffern zählt
    const all = [85, 70, 55, 40, 28, 115].map(c => tableAt(im, f, c)), size = o => Object.keys(o).length, q = o => { const v = Object.values(o); return v.length + (v.length ? v.reduce((t, a) => t + a.s + a.cs, 0) / v.length : 0); }, b = { ...all.reduce((p, o) => q(o) > q(p) + .02 ? o : p) };
    if (size(b) < 5) return b; const xs = Object.values(b).map(a => a.x), hs = med(Object.values(b).map(a => a.h));      // Lücken aus den anderen Schwellen füllen, nur in denselben Spalten
    for (const o of all) for (const n in o) { const a = o[n]; if (xs.some(x => Math.abs(x - a.x) < hs * 1.4) && (!b[n] || b[n].extra && a.s + a.cs > b[n].s + b[n].cs)) b[n] = { ...a, extra: true }; } return b;
  }
  function tableAt(im, f, cut) {
    const W = im.width, H = im.height, D = im.data, Y = Math.max(0, Math.round(f.y1 - 2)), h = H - Y; if (h < 20) return {}; const m = new Uint8Array(W * h); for (let i = 0; i < W * h; i++) { const k = (i + Y * W) * 4, l = D[k] * .3 + D[k + 1] * .59 + D[k + 2] * .11; m[i] = Math.max(0, Math.min(200, 215 - l)); }
    const seen = new Uint8Array(W * h), st = new Int32Array(W * h), C = []; for (let k = 0; k < m.length; k++) { if (seen[k] || m[k] < cut) continue; let n = 0, x0 = W, x1 = 0, y0 = h, y1 = 0; st[n++] = k; seen[k] = 1; while (n) { const q = st[--n], x = q % W, y = q / W | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const p of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (p > 0 && p < m.length && !seen[p] && m[p] >= cut) { seen[p] = 1; st[n++] = p; } } const b = y1 - y0 + 1, a = x1 - x0 + 1; if (b > 6 && b < W / 30 && a < b * 4) C.push({ x0, x1: x1 + 1, y0, y1: y1 + 1, h: b, w: a }); }
    if (C.length < 10) return {}; const get = (x, y) => x < 0 || y < 0 || x >= W || y >= h ? 0 : m[y * W + x], F = digitForms(), out = {}, L = [];
    for (const c of C) { const n = Math.max(1, Math.round(c.w / c.h / .64)); if (n > 3) continue; for (let i = 0; i < n; i++) { const a = c.x0 + c.w * i / n, b = c.x0 + c.w * (i + 1) / n, S = shape(get, a, c.y0, b, c.y1), v = {}; for (const t of F) { let q = 0; for (let z = 0; z < t.v.length; z++) q += t.v[z] * S.v[z]; q -= Math.min(.5, Math.abs(S.r - t.r) * .45); if (!(v[t.d] > q)) v[t.d] = q; } L.push({ x0: a, x1: b, y: c.y1, h: c.h, v }); } }
    // Ziffern zu Zeichenketten verbinden
    L.sort((a, b) => a.x0 - b.x0); const used = new Set(), W2 = []; for (const a of L) { if (used.has(a)) continue; const w = [a]; used.add(a); for (;;) { const l = w[w.length - 1], b = L.find(q => !used.has(q) && q.x0 >= l.x1 - 1 && q.x0 - l.x1 < l.h * .42 && Math.abs(q.y - l.y) < l.h * .25 && Math.abs(q.h - a.h) < a.h * .45); if (!b) break; w.push(b); used.add(b); } W2.push({ w, x0: a.x0, x1: w[w.length - 1].x1, y: a.y, h: a.h }); }
    const num = (w, t) => t.length === w.length ? [...t].reduce((s, d, i) => s + (w[i].v[d] || 0), 0) / t.length : -1, codes = new Set(Object.keys(Rally.SIGNS).filter(k => /\d{3}$/.test(k)).map(k => k.slice(-3))), alt = new Map([...codes].flatMap(k => { const e = Object.keys(Rally.SIGNS).some(q => /^\d-|^B-/.test(q) && q.endsWith(k) && Rally.SIGNS[q].add) || k === '302' ? ['', ...'abcde'] : ['']; return k[0] === '0' ? [[String(+k), e], [k.slice(1), e]] : [[k, e]]; }));
    const A = [], taken = new Set(); for (const a of W2) { if (a.w.length > 2 || taken.has(a)) continue; let n = 0, s = 0; for (let k = 1; k <= 30; k++) { const v = num(a.w, String(k)); if (v > s) { s = v; n = k; } } if (s < .62) continue; const b = W2.filter(q => q !== a && Math.abs(q.y - a.y) < a.h * .5 && q.x0 > a.x1 + a.h * .9 && q.x0 - a.x1 < a.h * 9).sort((p, q) => p.x0 - q.x0)[0]; if (!b || b.w.length > 4) continue; let c = null, cs = 0, c2 = 0; for (const [t, E] of alt) for (const e of E) { const v = num(b.w, t + e) - (e ? .03 : 0) - (t[0] === '0' ? .08 : 0); if (v > cs) { c2 = cs; cs = v; c = t + e; } else if (v > c2) c2 = v; } if (cs > .6) { taken.add(b); A.push({ n, s, c, cs, d: cs - c2, h: a.h, x: a.x0, y: a.y }); } }
    for (const a of A.sort((p, q) => q.s + q.cs - p.s - p.cs)) if (!out[a.n]) out[a.n] = a;
    return out;
  }
  const CUT = .03, CUT2 = .07;                    // so knapp muss eine Schildnummer vor der zweitbesten liegen, damit sie als unsicher gilt
  function blobs(F, W, H) {          // Start- und Zielzeichen: gefülltes Feld oder Stern
    const D = F.data, m = new Uint8Array(W * H), out = []; for (let i = 0; i < W * H; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2]; m[i] = r > 170 && g > 120 && b < 110 ? 1 : r > 140 && g < 90 && b < 90 ? 2 : b > 90 && r < 90 && g < 90 && b - r > 50 ? 3 : 0; }
    const st = new Int32Array(W * H); for (let k = 0; k < m.length; k++) { const c = m[k]; if (!c) continue; let n = 0, a = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0; a++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const p of [x && q - 1, x < W - 1 && q + 1, q - W, q + W]) if (p > 0 && p < m.length && m[p] === c) { m[p] = 0; st[n++] = p; } } const w = (x1 - x0 + 1) / 30, h = (y1 - y0 + 1) / 30; if (Math.min(w, h) > .45 && Math.max(w, h) < 2.2 && Math.max(w, h) / Math.min(w, h) < 1.8) out.push({ c, w, h, fill: a / 900 / w / h, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }); }
    return out;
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
  function things(G, signs) {
    const W = G.width, H = G.height, D = G.data, U = 2 * window.Detect.PPM, out = [], dark = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; return Math.max(D[i], D[i + 1], D[i + 2]) < 115; };
    const kind = (r, g, b) => r > 165 && g < 95 && b < 95 ? 1 : r > 170 && g > 140 && b < 120 && r - b > 90 ? 2 : g > 90 && g - r > 55 && g - b > 35 ? 3 : 0;
    const parts = (m, reach) => { const L = [], st = new Int32Array(W * H); for (let k = 0; k < m.length; k++) { const c = m[k]; if (!c) continue; let n = 0; const p = []; st[n++] = k; m[k] = 0; while (n) { const q = st[--n], x = q % W, y = q / W | 0; p.push(q); for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = v * W + u; if (m[z] === c) { m[z] = 0; st[n++] = z; } } } if (p.length > 40) L.push({ c, p }); } return L; };
    const box = p => { let x0 = W, x1 = 0, y0 = H, y1 = 0; for (const q of p) { const x = q % W, y = q / W | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
    const shade = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; return Math.max(D[i], D[i + 1], D[i + 2]) < 185; }, kd = (x, y) => { const i = (Math.round(y) * W + Math.round(x)) * 4; return kind(D[i], D[i + 1], D[i + 2]); };
    const plain = p => { const a = [0, 1, 2].map(k => med(p.map(q => D[q * 4 + k]))); return p.filter(q => Math.abs(D[q * 4] - a[0]) + Math.abs(D[q * 4 + 1] - a[1]) + Math.abs(D[q * 4 + 2] - a[2]) < 40).length > p.length * .72; };   // Punkte sind einfarbig, Schildbilder schattiert
    const m = new Uint8Array(W * H), red = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2]; m[i] = kind(a, b, c); red[i] = a > 110 && a - b > 45 && a - c > 45 && Math.abs(b - c) < 60 ? 1 : 0; }
    const red1 = []; for (const { c, p } of parts(m, 1)) {
      const b = box(p), n = p.length;
      // Kreis um die große Pylone: dünner roter Ring
      if (c === 1 && Math.min(b.w, b.h) > 1.3 * U && Math.max(b.w, b.h) < 2.9 * U && Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.35 && p.filter(q => Math.abs(Math.hypot((q % W - b.x) / b.w * 2, ((q / W | 0) - b.y) / b.h * 2) - 1) < .14).length > n * .8) { out.push({ type: 'kreis', x: b.x / U, y: b.y / U, rot: 0 }); continue; }
      if (c < 3 && Math.min(b.w, b.h) > .22 * U && Math.max(b.w, b.h) < .62 * U && Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.9 && n / (b.w * b.h) > .62 && (c === 1 || plain(p))) {
        let rim = 0; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; const u = Math.cos(a), v = Math.sin(a); let e = 2, d = false; while (e < .5 * U && kd(b.x + u * e, b.y + v * e) === c) e += .7; for (let t = 0; t < 4 && !d; t += .7) d = shade(b.x + u * (e + t), b.y + v * (e + t)); if (d) rim++; }
        if (rim > (Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.3 ? 13 : 11)) { out.push({ type: c === 1 ? 'pylone' : 'schale', x: b.x / U, y: b.y / U, rot: 0 }); continue; }
      }
      // Klebt eine Linie außen an einem roten Rahmen, zählt nur, was über den Rahmen hinausragt
      if (c === 1 && Math.min(b.w, b.h) > .6 * U && n > 4 * U) {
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
    out.push(...strokes(red1, W / U, H / U));
    for (const { p } of parts(red, 9)) {                      // Kegel: läuft in einer Richtung schmal zu
      const b = box(p); if (Math.max(b.w, b.h) < .42 * U || Math.max(b.w, b.h) > 1.1 * U || Math.min(b.w, b.h) < .16 * U || Math.max(b.w, b.h) / Math.min(b.w, b.h) < 1.12) continue;
      const x = b.x / U, y = b.y / U; if (signs.some(o => Math.hypot(o.x - x, o.y - y) < 1.2) || out.some(o => o.type !== 'kreis' && o.type !== 'linie' && Math.hypot(o.x - x, o.y - y) < .3)) continue;
      const up = b.h >= b.w, N = up ? b.h : b.w, lo = new Array(N).fill(1e9), hi = new Array(N).fill(-1e9), y0 = up ? b.y - (b.h - 1) / 2 : b.x - (b.w - 1) / 2; for (const q of p) { const i = q % W, j = q / W | 0, t = Math.round((up ? j : i) - y0), e = up ? i : j; if (e < lo[t]) lo[t] = e; if (e > hi[t]) hi[t] = e; }
      const span = (f, t) => { const l = []; for (let i = Math.floor(N * f); i < N * t; i++) if (hi[i] >= lo[i]) l.push(hi[i] - lo[i] + 1); return l.length ? med(l) : 0; }, e1 = span(0, .3), e2 = span(.7, 1), mi = span(.4, .6), g = Math.max(e1, e2), k = Math.min(e1, e2); if (!k || g / k < 1.45 || mi && (mi > g * 1.15 || mi < k * .7) || p.length / (b.w * b.h) < .25) continue;
      out.push({ type: 'kegel', x, y, rot: 0 });
    }
    for (const k of out) if (k.type === 'kreis') { const c = out.find(q => q.type === 'kegel' && Math.hypot(q.x - k.x, q.y - k.y) < .7); if (c) { k.x = c.x; k.y = c.y; } }      // genau um die Pylone
    return out;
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
  function run(im, { text = [], pics = [], f = null } = {}) {
    f = f || field(im, gray(im)); if (!f) return null; const D = window.Detect, P = D.PPM; let t = tableText(text, f);
    if (Object.keys(t.map).length < 5) { const m = tableImage(im, f), v = Object.values(m), fci = t.fci || v.some(a => +a.c >= 400); t = { fci, klasse: fci ? 'F' : t.klasse, map: {} }; for (const [n, a] of Object.entries(m)) { const k = key(a.c, fci); if (k) t.map[n] = { ...k, d: a.d }; } }
    if (!t.klasse) { const c = Object.values(t.map).map(k => k.code[0]); t.klasse = c.includes('3') ? '3' : c.includes('2') ? '2' : c.includes('1') ? '1' : 'B'; }
    const F = flat(im, f), W = F.width, H = F.height, res = { f, klasse: t.klasse, obs: [], table: t.map, F, miss: [] }; let max = 0; for (let n = 1, k = 0; n <= 30; n++) if (t.map[n] && ++k >= n * .6 && (n < 3 || t.map[n - 1] || t.map[n - 2])) max = n; for (const n in t.map) if (+n > max) delete t.map[n]; if (max < 5) return res;
    const mx = f.w / (f.x1 - f.x0), my = f.h / (f.y1 - f.y0), dots = pics.map(p => ({ x: (p.x - f.x0) * mx * P, y: (p.y - f.y0) * my * P, w: p.w * mx, h: p.h * my, r: p.w * mx * P * .47 })).filter(p => p.w > .3 && p.w < .6 && Math.abs(p.w - p.h) < .06 && p.x > 9 && p.y > 9 && p.x < W - 9 && p.y < H - 9), drawn = Math.abs(dots.length - max) <= Math.max(2, max * .15);
    // Stationskreise: im PDF oft einzelne Bilder, meist in der Reihenfolge der Stationen abgelegt; sonst im Bild gesucht
    const g = gray(F), rs = drawn ? dots : rings(F, g, W, H), sc = numbers(g, W, H, rs, max); if (drawn) sc.forEach((l, i) => { l[i + 1] += .25; }); const near = (n, p) => { let b = 0; rs.forEach((c, i) => { const d = Math.hypot(c.x - p.x, c.y - p.y) / P; if (d < 3) b = Math.max(b, (sc[i][n] - .45) * (1 - Math.max(0, d - 1.7) / 1.4)); }); return b; };
    const G = flat(im, f, 2), show = c => c.code[0] === 'B' ? c.code.slice(-2) : c.code.slice(-3), list = []; for (let n = 1; n <= max; n++) list.push(t.map[n] ? show(t.map[n]) : '?'); const adds = [...new Set(Object.values(t.map).filter(c => c.add).map(c => 'Z' + c.add))], L = locate(F, G, list.concat(adds), t.fci, near);
    const add = (n, x, y, rot, check) => { const c = t.map[n]; res.obs.push({ type: 'schild', code: c.code, ...(c.add && { add: c.add }), nums: [n], x: Math.min(f.w - .3, Math.max(.3, x)), y: Math.min(f.h - .3, Math.max(.3, y)), rot, ...((check || c.d < (Object.keys(t.map).length < max ? CUT2 : CUT)) && { check: true }) }); };
    const good = Object.entries(L.found).filter(([k, r]) => k[0] !== 'Z' && r.s > .6).length, want = new Set(Object.values(t.map).map(show)).size;
    // Schilder als Bilder im PDF; manche Pläne zerlegen jedes Schild in ungedrehte Streifen, dann bleibt die Blickrichtung geschätzt
    let pc = pics.map(p => ({ x: (p.x - f.x0) * mx, y: (p.y - f.y0) * my, w: p.w * mx, h: p.h * my, a: p.a })).filter(p => p.x > 0 && p.y > 0 && p.x < f.w && p.y < f.h && Math.max(p.w, p.h) < 2.6); const flatPics = pc.every(p => Math.abs(p.a) < .02);
    if (flatPics) { const G = []; for (const p of pc.filter(p => Math.min(p.w, p.h) > .35 && Math.max(p.w, p.h) > .7)) { const t = G.filter(g => g.some(q => Math.hypot(q.x - p.x, q.y - p.y) < .64)), u = [p].concat(...t); for (const g of t) G.splice(G.indexOf(g), 1); G.push(u); } pc = G.map(g => { const x0 = Math.min(...g.map(p => p.x - p.w / 2)), x1 = Math.max(...g.map(p => p.x + p.w / 2)), y0 = Math.min(...g.map(p => p.y - p.h / 2)), y1 = Math.max(...g.map(p => p.y + p.h / 2)); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, a: 0 }; }); }
    pc = pc.filter(p => Math.min(p.w, p.h) > .55);
    if (good > want * .6 && !(t.fci && pc.length >= want * .8)) for (let n = 1; n <= max; n++) {
      const c = t.map[n]; if (!c) continue; const same = res.obs.find(o => o.code === c.code), pos = r => { const m = mid(r, t.fci); return { x: m.x / P, y: m.y / P, rot: r.a - Math.PI / 2 }; }; let r = same ? L.free(show(c), n) : L.found[show(c)];
      if (same && !r) { const q = L.free(show(c), same.nums[0]); if (q) { const old = { ...same }; Object.assign(same, pos(q)); delete same.check; add(n, old.x, old.y, old.rot, old.check); continue; } }   // zweites Exemplar gehört zur früheren Station
      if (r) { const m = mid(r, t.fci); add(n, m.x / P, m.y / P, r.a - Math.PI / 2, r.s < .5 && near(n, m) < .1); } else if (same) same.nums.push(n);
    } else {                                                   // Schildnummern im Feld unlesbar klein: über die Stationskreise gehen
      const N = Math.max(max, rs.length) + max, M = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => i >= max ? 0 : j < rs.length ? 1 - sc[j][i + 1] : .55)), as = D.hungarian(M), at = []; for (let i = 0; i < max; i++) if (as[i] < rs.length) at[i + 1] = { x: rs[as[i]].x / P, y: rs[as[i]].y / P };
      const ns = Object.keys(t.map).map(Number).filter(n => at[n]), K = Math.max(ns.length, pc.length) + ns.length, Q = Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => { if (i >= ns.length) return 0; const p = pc[j]; if (!p) return 2.6; const c = Math.cos(p.a), s = Math.sin(p.a), dx = at[ns[i]].x - p.x, dy = at[ns[i]].y - p.y; return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - p.w / 2), Math.max(0, Math.abs(dy * c - dx * s) - p.h / 2)) + .1 * Math.hypot(dx, dy); })), ps = pc.length ? D.hungarian(Q) : [];
      ns.forEach((n, i) => { const p = Q[i][ps[i]] < 2.5 && pc[ps[i]], b = at[n], q = at[n + 1] || at[n - 1] || b, k = at[n + 1] ? 1 : -1; const go = Math.atan2(k * (q.y - b.y), k * (q.x - b.x)), dia = Math.abs(p.w - p.h) < .2, rot = !flatPics ? p.a - Math.PI / 2 : dia ? go : p.w > p.h ? (Math.sin(go) > 0 ? 1 : -1) * Math.PI / 2 : Math.cos(go) > 0 ? 0 : Math.PI; if (p) { add(n, p.x, p.y, rot, false); if (flatPics) res.guess = true; } else add(n, b.x, b.y, Math.atan2(k * (q.y - b.y), k * (q.x - b.x)), true); });
    }
    const has = new Set(res.obs.flatMap(o => o.nums)); res.miss = Array.from({ length: max }, (_, i) => i + 1).filter(n => !has.has(n));
    // Start und Ziel
    const st = n => res.obs.find(o => o.nums.includes(n)), last = Math.max(0, ...has), B = blobs(F, W, H).map(b => ({ ...b, x: b.x / P, y: b.y / P })).filter(b => !res.obs.some(o => Math.hypot(o.x - b.x, o.y - b.y) < .9)), pick = (l, o) => o && l.sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0];
    const a = pick(B.filter(b => b.c === (t.fci ? 3 : 1) && b.fill > .7 && b.w > .6 && b.h > .6), st(Math.min(...has))), z = pick(B.filter(b => b.c === (t.fci ? 3 : 2) && b.fill > .27 && b.fill < .58 && Math.max(b.w, b.h) > .7), st(last)), o1 = st(Math.min(...has)), o2 = st(last);
    if (a) res.obs.unshift({ type: 'schild', code: 'start', nums: [], x: a.x, y: a.y, rot: Math.atan2(o1.y - a.y, o1.x - a.x) });
    if (z) res.obs.push({ type: 'schild', code: 'ziel', nums: [], x: z.x, y: z.y, rot: Math.atan2(z.y - o2.y, z.x - o2.x) });
    // Pläne nach der Ordnung vor 2027: 302 mit Zusatz a bis e war „Umdrehen, aus dem Winkel in Vorsitz“ (jetzt 214), 116 war „Doppelkehrt“ (jetzt 36)
    if (!t.fci) for (const o of res.obs) { const c = t.map[o.nums[0]]; if (!c) continue; const to = o.code === '3-302' && c.add ? '2-214' : c.old; if (to) { (res.old = res.old || []).push([o.nums[0], +o.code.slice(-3), to === '2-214' ? '214' : '36']); o.code = to; } }
    // Geräte aus dem Plan. Wo der Plan sie zeigt, stellt die App zu diesem Schild nichts mehr selbst dazu
    const T = things(G, res.obs), by = (o, l, R) => T.filter(q => l.includes(q.type) && Math.hypot(q.x - o.x, q.y - o.y) < R).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
    for (const o of res.obs) {
      const k = Rally.kit(o).map(q => q[0]); if (!k.length) continue; const jump = k.includes('sprung'), l = jump ? by(o, ['sprung'], 13) : k.includes('kegel') ? by(o, ['kegel', 'pylone'], 13) : by(o, ['pylone', 'schale', 'kegel'], k.length > 1 ? 8 : 9);
      if (l.length < Math.min(2, k.length) && !(jump && l.length)) continue; o.bare = true;
      if (jump) for (const h of l.slice(0, k.length)) if (!h.of) { h.of = o; if (Math.cos(h.rot - o.rot) < 0) h.rot += Math.PI; }
    }
    res.things = T.length; for (const { of, ...q } of T) res.obs.push({ ...q, nums: [], x: Math.min(f.w - .2, Math.max(.2, q.x)), y: Math.min(f.h - .2, Math.max(.2, q.y)) });
    return res;
  }
  window.RallyRead = { run, field, gray, straighten, pics, words };
})();
