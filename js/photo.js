/* Abfotografierte Rally-Pläne: grünen Feldrahmen suchen, geraderücken, Licht und Farbstich ausgleichen, am Meterraster feinrichten.
 * Alles läuft im Browser, das Foto verlässt das Gerät nicht. */
(function () {
  'use strict';
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const meet = (a, b) => { const p = cross(a, b); return [p[0] / p[2], p[1] / p[2]]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function small(im, max) {                       // verkleinertes Bild durch Mitteln
    const k = Math.max(1, Math.round(Math.max(im.width, im.height) / max)), W = Math.floor(im.width / k), H = Math.floor(im.height / k), D = im.data, o = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = ((y * k + j) * im.width + x * k + i) * 4; r += D[q]; g += D[q + 1]; b += D[q + 2]; } const p = (y * W + x) * 3, n = k * k; o[p] = r / n; o[p + 1] = g / n; o[p + 2] = b / n; }
    return { W, H, k, o };
  }
  /* ---------- Feldrahmen ---------- */
  function frame(im, size = 900, min = 14, loose = .4, grey = false) {      // grey: Feldrahmen ist nur eine dünne graue Linie
    const { W, H, k, o } = small(im, size), M = new Uint8Array(W * H), green = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { const r = o[i * 3], g = o[i * 3 + 1], b = o[i * 3 + 2]; green[i] = grey ? (Math.max(r, g, b) - Math.min(r, g, b) < 45 ? Math.max(0, 255 - (r + g + b) / 3) : 0) : (g - Math.max(r, b) + .35 * Math.min(60, Math.max(r, b) - Math.min(r, b))) / Math.max(40, g) * 255; }
    const paper = (x, y) => { let n = 0; for (const [a, b] of [[-R, -R], [R, -R], [-R, R], [R, R]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const q = (Y * W + X) * 3, m = Math.max(o[q], o[q + 1], o[q + 2]); if (Math.min(o[q], o[q + 1], o[q + 2]) > 222) n++; } return n > 2; }, at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : green[y * W + x], R = 7, pts = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const v = green[y * W + x]; if (v < (grey ? 6 : 22) || grey && v > 170) continue; const e1 = Math.max(at(x - R, y), at(x + R, y)), e2 = Math.max(at(x, y - R), at(x, y + R)), s = Math.max(v - e1, v - e2); if (grey && (Math.min(e1, e2) > 25 || !paper(x, y))) continue; if (s > min) { M[y * W + x] = 1; pts.push([x, y]); } }
    if (pts.length < 200) return null;
    const NA = 360, RM = Math.hypot(W, H), NR = Math.ceil(RM) * 2, A = new Uint16Array(NA * NR), C = [], S = []; for (let a = 0; a < NA; a++) { C.push(Math.cos(a * Math.PI / NA)); S.push(Math.sin(a * Math.PI / NA)); }
    const step = Math.max(1, Math.floor(pts.length / 12000)); for (let i = 0; i < pts.length; i += step) for (let a = 0; a < NA; a++) A[a * NR + Math.round(pts[i][0] * C[a] + pts[i][1] * S[a] + RM)]++;
    const L = []; for (let n = 0; n < 26; n++) {
      let b = 0, bi = -1; for (let i = 0; i < A.length; i++) if (A[i] > b) { b = A[i]; bi = i; } if (b * step < Math.min(W, H) * loose * .4) break; const a = bi / NR | 0, r = bi % NR;
      for (let da = -8; da <= 8; da++) for (let dr = -7; dr <= 7; dr++) { let q = a + da, z = r + dr; if (q < 0) { q += NA; z = NR - z; } if (q >= NA) { q -= NA; z = NR - z; } if (z >= 0 && z < NR) A[q * NR + z] = 0; }
      let l = [C[a], S[a], RM - r]; for (const w of [4, 2.5, 2]) { const near = pts.filter(p => Math.abs(l[0] * p[0] + l[1] * p[1] + l[2]) < w); if (near.length < 30) break; let mx = 0, my = 0; for (const p of near) { mx += p[0]; my += p[1]; } mx /= near.length; my /= near.length; let xx = 0, yy = 0, xy = 0; for (const p of near) { xx += (p[0] - mx) ** 2; yy += (p[1] - my) ** 2; xy += (p[0] - mx) * (p[1] - my); } const t = Math.atan2(2 * xy, xx - yy) / 2 + Math.PI / 2; l = [Math.cos(t), Math.sin(t), -(mx * Math.cos(t) + my * Math.sin(t))]; }
      if (!L.some(m => Math.abs(m[0] * l[0] + m[1] * l[1]) > .9995 && Math.abs(Math.abs(m[2]) - Math.abs(l[2])) < 4)) L.push(l);
    }
    const cover = (p, q) => { const n = Math.ceil(dist(p, q) / 2); let c = 0, t = 0; for (let i = 0; i <= n; i++) { const x = Math.round(p[0] + (q[0] - p[0]) * i / n), y = Math.round(p[1] + (q[1] - p[1]) * i / n); if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue; t++; let hit = 0; for (let j = -5; j <= 5 && !hit; j++) for (let i2 = -5; i2 <= 5; i2++) if (M[(y + j) * W + x + i2]) { hit = 1; break; } c += hit; } return [t ? c / t : 0, t / (n + 1)]; };
    const hz = L.filter(l => Math.abs(l[1]) > .75), vt = L.filter(l => Math.abs(l[0]) > .75), e = 1, edge = { l: [1, 0, -e], r: [1, 0, -(W - 1 - e)], t: [0, 1, -e], b: [0, 1, -(H - 1 - e)] };
    let best = null; const all = [], HZ = [...hz.map(l => ({ l })), { l: edge.t, cut: 1 }, { l: edge.b, cut: 1 }], VT = [...vt.map(l => ({ l })), { l: edge.l, cut: 1 }, { l: edge.r, cut: 1 }];
    for (let i = 0; i < HZ.length; i++) for (let j = i + 1; j < HZ.length; j++) for (let m = 0; m < VT.length; m++) for (let n = m + 1; n < VT.length; n++) {
      const cuts = [HZ[i], HZ[j], VT[m], VT[n]].filter(x => x.cut).length; if (cuts > (grey ? 0 : 1)) continue; let [t, b, l, r] = [HZ[i], HZ[j], VT[m], VT[n]]; const mx = W / 2, my = H / 2, yy = q => -(q.l[0] * mx + q.l[2]) / q.l[1], xx = q => -(q.l[1] * my + q.l[2]) / q.l[0]; if (yy(t) > yy(b)) [t, b] = [b, t]; if (xx(l) > xx(r)) [l, r] = [r, l];
      const q = [meet(t.l, l.l), meet(t.l, r.l), meet(b.l, r.l), meet(b.l, l.l)]; if (q.some(p => p[0] < -W * .12 || p[1] < -H * .12 || p[0] > W * 1.12 || p[1] > H * 1.12)) continue;
      let area = 0; for (let z = 0; z < 4; z++) { const a = q[z], c = q[(z + 1) % 4]; area += a[0] * c[1] - a[1] * c[0]; } area /= 2 * W * H; if (area < .15) continue;
      const cs = [[t, 0, 1], [r, 1, 2], [b, 3, 2], [l, 0, 3]].map(([s, a, c]) => s.cut ? null : cover(q[a], q[c])), real = cs.filter(Boolean); if (real.some(c => c[0] < loose || c[1] < loose - .05)) continue;
      const s = real.reduce((a, c) => a + c[0], 0) / real.length * 3 + area * 1.2 - cuts * .55; if (grey) all.push({ s: s + Math.min(...cs.map(c => c[0])) * 4, m: Math.min(...cs.map(c => c[0])), q, cut: [false, false, false, false] }); if (!best || s > best.s) best = { s, q, cut: [t, r, b, l].map(x => !!x.cut) };
    }
    // Graue Linien gibt es viele (Papierkante, Tabelle): der Feldrahmen ist rundum durchgezogen. Um das Feld bleiben dort 2 m Rand
    if (grey) { best = all.sort((a, b) => b.s - a.s)[0]; if (!best || best.m < .8) return null; const [a, b, c, d] = best.q, r = (dist(a, b) + dist(d, c)) / (dist(a, d) + dist(b, c)); best.size = r > 1.2 ? [34, 24] : r < .83 ? [24, 34] : [24, 24]; }
    return best && { q: best.q.map(p => [(p[0] + .5) * k - .5, (p[1] + .5) * k - .5]), cut: best.cut, s: best.s, size: best.size };
  }
  /* ---------- Licht ---------- */
  // Papierweiß je Bildstelle schätzen und darauf beziehen: Schatten, Farbstich und Helligkeitsverlauf verschwinden
  function light(im) {
    const W = im.width, H = im.height, D = im.data, B = Math.max(12, Math.round(Math.max(W, H) / 60)), nx = Math.ceil(W / B), ny = Math.ceil(H / B), bg = [0, 1, 2].map(() => new Float32Array(nx * ny)), out = new Uint8ClampedArray(D.length);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const h = new Uint16Array(256), px = []; for (let j = y * B; j < Math.min(H, y * B + B); j += 2) for (let i = x * B; i < Math.min(W, x * B + B); i += 2) { const q = (j * W + i) * 4, l = (D[q] * 77 + D[q + 1] * 151 + D[q + 2] * 28) >> 8; h[l]++; px.push(q); } let n = px.length * .3, t = 255; while (t > 0 && (n -= h[t]) > 0) t--; const s = [0, 0, 0]; let c = 0; for (const q of px) if (((D[q] * 77 + D[q + 1] * 151 + D[q + 2] * 28) >> 8) >= t) { s[0] += D[q]; s[1] += D[q + 1]; s[2] += D[q + 2]; c++; } for (let k = 0; k < 3; k++) bg[k][y * nx + x] = Math.max(25, s[k] / Math.max(1, c)); }
    // farbige oder dunkle Flächen (Schilder) aus der Umgebung füllen: Median über 5 x 5 Felder, danach glätten
    const L = bg.map(b => { const m = new Float32Array(b.length), s = new Float32Array(b.length); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const l = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const u = x + i, v = y + j; if (u >= 0 && v >= 0 && u < nx && v < ny) l.push(b[v * nx + u]); } l.sort((p, q) => p - q); m[y * nx + x] = l[Math.floor(l.length * .6)]; } for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let t = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = x + i, v = y + j; if (u >= 0 && v >= 0 && u < nx && v < ny) { t += m[v * nx + u]; n++; } } s[y * nx + x] = t / n; } return s; });
    for (let y = 0; y < H; y++) { const v = Math.max(0, Math.min(ny - 1.001, y / B - .5)), j = v | 0, f = v - j, j2 = Math.min(ny - 1, j + 1); for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(nx - 1.001, x / B - .5)), i = u | 0, g = u - i, i2 = Math.min(nx - 1, i + 1), q = (y * W + x) * 4; for (let k = 0; k < 3; k++) { const b = L[k], w = (b[j * nx + i] * (1 - g) + b[j * nx + i2] * g) * (1 - f) + (b[j2 * nx + i] * (1 - g) + b[j2 * nx + i2] * g) * f, z = D[q + k] / w; out[q + k] = 255 * (z - .16) / (.97 - .16); } out[q + 3] = 255; } }
    return { data: out, width: W, height: H };
  }
  /* ---------- Raster ---------- */
  const lum = im => { const n = im.width * im.height, g = new Float32Array(n), d = im.data; for (let i = 0; i < n; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return g; };
  // wie sehr ist jede Spalte (vert) oder Zeile dunkler als ihre Nachbarschaft, nur im Streifen lo bis hi
  function dark(g, W, H, vert, lo, hi) { const n = vert ? W : H, P = new Float32Array(n), at = vert ? (a, b) => g[b * W + a] : (a, b) => g[a * W + b]; for (let a = 4; a < n - 4; a++) { let s = 0; for (let b = lo; b < hi; b++) { const m = Math.min(at(a - 4, b), at(a + 4, b)); if (m > 200) s += Math.max(-10, Math.min(60, m - at(a, b))); } P[a] = Math.max(0, s / (hi - lo)); } return P; }
  function comb(P, a, b, lo, hi) {               // Zahl der Kästchen zwischen a und b
    const all = []; for (let n = lo; n <= hi; n++) { const d = (b - a) / n; let on = 0, off = 0, c = 0; for (let i = 1; i < n; i++) { const p = a + i * d, r = Math.max(1, Math.round(d * .07)); let m = 0; for (let e = -r; e <= r; e++) m = Math.max(m, P[Math.round(p + e)] || 0); on += Math.min(m, 25); let z = 0; for (let e = -r; e <= r; e++) z = Math.max(z, P[Math.round(p + d / 2 + e)] || 0); off += Math.min(z, 25); c++; } all.push({ n, s: (on - off) / c }); }
    return all;
  }
  // Kästchenabstand von einem bekannten Rand aus, wenn der andere Rand nicht auf dem Foto ist
  function ruler(P, a, dir, len, d0) {
    let best = { s: -1 }; const M = P.map((_, i) => { let v = 0; for (let t = -2; t <= 2; t++) v = Math.max(v, P[i + t] || 0); return Math.min(v, 25); });
    for (let d = d0 * .8; d <= d0 * 1.25; d += d0 * .004) for (let e = -.006; e <= .0061; e += .0015) for (let z = -.24; z <= .25; z += .08) { let on = 0, off = 0, c = 0; for (let i = 1; ; i++) { const p = z * d + i * d * (1 + e * i); if (p > len - 4 || i > 60) break; on += M[Math.round(a + dir * p)] || 0; off += M[Math.round(a + dir * (p + d / 2))] || 0; c++; } const s = (on - off) / Math.max(1, c) - Math.abs(z) * .6 - Math.abs(e) * 40; if (s > best.s) best = { s, d, e, z }; }
    best.on = n => M[Math.round(a + dir * best.at(n))] || 0; best.at = n => best.z * best.d + n * best.d * (1 + best.e * n); return best;
  }
  function solve(A, b) { const n = b.length; A = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-9) return null; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k]; } } return A.map((r, i) => r[n] / r[i]); }
  const basis = (x, y) => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y];
  function fit(l) {                              // glatte Verschiebung aus vielen Einzelmessungen, Ausreißer fliegen raus
    let use = l, c = null; for (let go = 0; go < 5; go++) { if (use.length < 40) return c; const N = 10, A = Array.from({ length: N }, () => new Array(N).fill(0)), b = new Array(N).fill(0); for (const p of use) { const B = basis(p.x, p.y); for (let i = 0; i < N; i++) { b[i] += B[i] * p.d; for (let j = 0; j < N; j++) A[i][j] += B[i] * B[j]; } } for (let i = 1; i < N; i++) A[i][i] += .02 * use.length / 50; const n = solve(A, b); if (!n) return c; c = n; const e = l.map(p => Math.abs(p.d - basis(p.x, p.y).reduce((s, v, i) => s + v * c[i], 0))), m = e.slice().sort((p, q) => p - q)[e.length >> 1]; use = l.filter((_, i) => e[i] < Math.max(.03, m * 2.5)); } return c;
  }
  function draw(im, at, X0, Y0, W, H, k) {       // Bild neu abtasten: at liefert zu Metern die Stelle im Foto
    const D = im.data, w = im.width, h = im.height, o = new Uint8ClampedArray(W * H * 4).fill(255), S = 8, nx = Math.ceil(W / S) + 1, ny = Math.ceil(H / S) + 1, G = new Float32Array(nx * ny * 2);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = at(X0 + i * S / k, Y0 + j * S / k); G[(j * nx + i) * 2] = p[0]; G[(j * nx + i) * 2 + 1] = p[1]; }
    for (let y = 0; y < H; y++) { const j = y / S | 0, g = (y % S) / S; for (let x = 0; x < W; x++) { const i = x / S | 0, f = (x % S) / S, a = (j * nx + i) * 2, b = a + nx * 2, m = q => (G[a + q] * (1 - f) + G[a + 2 + q] * f) * (1 - g) + (G[b + q] * (1 - f) + G[b + 2 + q] * f) * g, u = m(0), v = m(1), X = Math.floor(u), Y = Math.floor(v); if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1) continue; const s = u - X, t = v - Y, q = (Y * w + X) * 4, z = (y * W + x) * 4; for (let c = 0; c < 3; c++) o[z + c] = (D[q + c] * (1 - s) + D[q + 4 + c] * s) * (1 - t) + (D[q + w * 4 + c] * (1 - s) + D[q + w * 4 + 4 + c] * s) * t; } }
    return { data: o, width: W, height: H };
  }
  // Aus vier Ecken wird ein gerades Bild samt Rand und Tabelle. size: Größe in Metern, falls bekannt
  function flatten(im, q, cut = [false, false, false, false], size = null, thin = false) {
    const D = window.Detect, turned = ((dist(q[0], q[1]) + dist(q[3], q[2])) < (dist(q[0], q[3]) + dist(q[1], q[2]))) !== !!(size && size[0] < size[1]); if (turned) { q = [q[3], q[0], q[1], q[2]]; cut = [cut[3], cut[0], cut[1], cut[2]]; }
    let w, h, ok = 0, z = 1; const A = 1200, L = Math.round(A * Math.min(1, (dist(q[0], q[3]) + dist(q[1], q[2])) / (dist(q[0], q[1]) + dist(q[3], q[2])))), hq = D.homography(A, L, q);
    if (size) { [w, h] = size; } else {
      const f = draw(im, hq, 0, 0, A, L, 1), g = lum(f), px = dark(g, A, L, true, 8, L - 8), py = dark(g, A, L, false, 8, A - 8), cx = cut[1] || cut[3], cy = cut[0] || cut[2];
      const X = cx ? [{ n: null, s: 0 }] : comb(px, 0, A, 12, 45), Y = cy ? [{ n: null, s: 0 }] : comb(py, 0, L, 8, 45); if (cx && cy) return null; let b = null;      // beide Richtungen zusammen, die Kästchen sind quadratisch
      for (const x of X) for (const y of Y) { if (x.n && y.n && Math.abs(Math.log(A / x.n / (L / y.n))) > (x.n === 30 && y.n === 20 ? .45 : .22)) continue; const v = x.s + y.s + (x.n === 30 ? .6 : 0) + (y.n === 20 ? .6 : 0) + (x.n === 30 && y.n === 20 ? 2.5 : 0); if (window.DBG) console.log('RW raster', x.n, y.n, v.toFixed(2)); if (!b || v > b.v) b = { v, w: x.n, h: y.n, ok: Math.min(x.n ? x.s : 99, y.n ? y.s : 99) }; } if (!b) return null; w = b.w; h = b.h; ok = b.ok; if (w && h && Math.abs(Math.log(A / w / (L / h))) > .22) z = L / h * w / A;
      // fehlt eine Seite, zählt das Raster oben und unten getrennt, daraus folgt deren Lage außerhalb des Fotos
      const far = (vert, hi, len, other, d0, std) => { const go = d0 => [.17, .83].map(m => ruler(dark(g, A, L, vert, Math.round(other * (m - .12)), Math.round(other * (m + .12))), hi ? len - 1 : 0, hi ? -1 : 1, len, d0)), low = R => Math.min(...R.map(r => r.s)), R1 = go(d0), R2 = vert ? go(d0 * 1.4) : R1, wide = low(R2) > low(R1) * 1.25 + .3, R = wide ? R2 : R1; if (window.DBG) console.log('RW lineal', vert, low(R1).toFixed(2), low(R2).toFixed(2)); if (wide) z = 1 / 1.4; let n = 0; for (let i = 1; i < 60 && R.some(r => r.at(i) < len + 2); i++) n = i; if (n > std) { const f = (a, b) => { let v = 0, c = 0; for (let i = a; i <= b; i++) for (const r of R) { v += r.on(i); c++; } return v / c; }; if (n === std + 1 || f(std + 2, n) < f(1, std) * .5) n = std; } else n = std; const [a, b] = R.map(r => hi ? len - r.at(n) : r.at(n)), m = (b - a) / .66; ok = Math.min(ok, ...R.map(r => r.s)); return [n, a - m * .17, a + m * .83]; };
      if (cx) { const [n, p, r] = far(true, cut[3], A, L, L / h, 30); w = n; q = cut[3] ? [hq(p, 0), q[1], q[2], hq(r, L)] : [q[0], hq(p, 0), hq(r, L), q[3]]; } if (cy) { const [n, p, r] = far(false, cut[0], L, A, A / w, 20); h = n; q = cut[0] ? [hq(0, p), hq(A, r), q[2], q[3]] : [q[0], q[1], hq(A, r), hq(0, p)]; }
      if (ok < 1.2) return null;
    }
    const H = D.homography(w, h, q); let cxs = null, cys = null; const at = (x, y) => { if (!cxs) return H(x, y); const c = (v, m) => Math.max(-1.05, Math.min(1.05, v / m * 2 - 1)), B = basis(c(x, w), c(y, h)); let a = 0, b = 0; for (let i = 0; i < 10; i++) { a += B[i] * cxs[i]; b += B[i] * cys[i]; } return H(x + a, y + b); };
    for (let go = 0; go < 3; go++) {               // Rasterlinien Stück für Stück suchen und das Papier glattziehen
      const k = 36, W = w * k, Hh = h * k, f = draw(im, at, 0, 0, W, Hh, k), g = lum(f), R = Math.round(k * (go ? .22 : .4)), mx = [], my = [];
      const scan = (vert, n, m, out) => { for (let i = 1; i < n; i++) for (let s = 0; s + 2 <= m; s++) { const P = new Float32Array(2 * R + 1); for (let b = s * k + 3; b < (s + 2) * k - 3; b++) for (let e = -R; e <= R; e++) { const a = i * k + e, z = vert ? [g[b * W + a], g[b * W + a - 4], g[b * W + a + 4]] : [g[a * W + b], g[(a - 4) * W + b], g[(a + 4) * W + b]], lo = Math.min(z[1], z[2]); if (lo > 205) P[e + R] += Math.max(0, Math.min(50, lo - z[0])); } let t = 0, sum = 0; P.forEach((v, j) => { sum += v; if (v > P[t]) t = j; }); const mean = sum / P.length; if (P[t] < 2 * k * 3 || P[t] < mean * 3.2 || t < 1 || t > 2 * R - 1) continue; const [a, b, c] = [P[t - 1], P[t], P[t + 1]], d = t - R + (a - c) / (2 * (a - 2 * b + c) || 1); out.push(vert ? { x: i / n * 2 - 1, y: (s + 1) / m * 2 - 1, d: d / k } : { x: (s + 1) / m * 2 - 1, y: i / n * 2 - 1, d: d / k }); } };
      scan(true, w, h, mx); scan(false, h, w, my); const a = fit(mx), b = fit(my); if (!a || !b) break; flatten.log = [mx.length, my.length, a[0], b[0]]; cxs = cxs ? cxs.map((v, i) => v + a[i]) : a; cys = cys ? cys.map((v, i) => v + b[i]) : b;
    }
    const k = Math.min(90, Math.max(40, (dist(q[0], q[1]) + dist(q[3], q[2])) / 2 / w)), M = { l: thin ? 9 : 1, t: turned ? 4 : 1.5, r: turned ? w * .3 : w < h * 1.3 ? w * (thin ? .5 : .75) : thin ? 6 : 1, b: h * .42 };
    const make = back => { const p = back === 1 || back === true ? (x, y) => at(w - x, h - y) : back === 2 ? (x, y) => at(y, h - x) : back === 3 ? (x, y) => at(w - y, x) : at, m = M, s = back > 1 ? 1 : z, W = Math.round((w + m.l + m.r) * k), Hh = Math.round((h + m.t + m.b) * k * s); return { im: draw(im, s === 1 ? p : (x, y) => p(x, y / s), -m.l, -m.t * s, W, Hh, k), f: { x0: m.l * k, x1: (m.l + w) * k, y0: m.t * k * s, y1: (m.t + h) * k * s, w, h, framed: true } }; };
    return { w, h, turned, make, ok };
  }
  window.Photo = { flatten, frame, light, lum, dark, comb, meet, dist };
})();
