/* Planerkennung: läuft komplett im Browser, ohne Server.
 * Eingabe: ein entzerrtes Bild des Feldes (nur die Fläche innerhalb des Rahmens).
 * Ausgabe: Geräte in Metern, Ursprung oben links im Plan, y nach unten.
 * Farben spielen keine Rolle, gesucht wird nach den Umrissen der Symbole. */
(function (root) {
  'use strict';
  const PPM = 30;                 // Arbeitsauflösung: Pixel pro Meter
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* ---------- Bildgrundlagen ---------- */

  // Homographie: bildet das Rechteck (0,0)-(w,h) auf vier Bildpunkte ab.
  function homography(w, h, q) {
    const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = q[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (let i = 0; i < 8; i++) {
      let p = i;
      for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      for (let r = 0; r < 8; r++) {
        if (r === i) continue;
        const f = A[r][i] / A[i][i];
        for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c];
        b[r] -= f * b[i];
      }
    }
    const m = b.map((v, i) => v / A[i][i]);
    return (x, y) => {
      const d = m[6] * x + m[7] * y + 1;
      return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d];
    };
  }

  // Schneidet das Viereck q aus img aus und zieht es auf w×h Pixel gerade.
  function warp(img, q, w, h) {
    const H = homography(w, h, q), out = new Uint8ClampedArray(w * h * 4);
    const { data: s, width: W, height: Hh } = img;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let [u, v] = H(x + .5, y + .5);
      if (u < -3 || v < -3 || u > W + 3 || v > Hh + 3) { const o = (y * w + x) * 4; out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 255; continue; }
      u = clamp(u - .5, 0, W - 1.001); v = clamp(v - .5, 0, Hh - 1.001);
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, i = (y0 * W + x0) * 4, o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        out[o + c] = (s[i + c] * (1 - fx) + s[i + 4 + c] * fx) * (1 - fy)
          + (s[i + W * 4 + c] * (1 - fx) + s[i + W * 4 + 4 + c] * fx) * fy;
      }
      out[o + 3] = 255;
    }
    return { data: out, width: w, height: h };
  }

  // Gleicht Schatten und graues Papier aus: das Weiß jeder Kachel wird auf 255 gezogen.
  function flatten(img) {
    const { data, width: w, height: h } = img, T = 60, gw = Math.ceil(w / T) + 1, gh = Math.ceil(h / T) + 1;
    const g = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const v = [];
      for (let y = Math.max(0, (j - 1) * T); y < Math.min(h, (j + 1) * T); y += 5)
        for (let x = Math.max(0, (i - 1) * T); x < Math.min(w, (i + 1) * T); x += 5) {
          const o = (y * w + x) * 4; v.push(Math.min(data[o], data[o + 1], data[o + 2]));
        }
      v.sort((a, b) => a - b); g[j * gw + i] = v.length ? Math.max(90, v[v.length * .8 | 0]) : 255;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = x / T, b = y / T, i = a | 0, j = b | 0, fx = a - i, fy = b - j, i1 = Math.min(i + 1, gw - 1), j1 = Math.min(j + 1, gh - 1);
      const p = (g[j * gw + i] * (1 - fx) + g[j * gw + i1] * fx) * (1 - fy) + (g[j1 * gw + i] * (1 - fx) + g[j1 * gw + i1] * fx) * fy;
      if (p > 250) continue;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = data[o + c] * 252 / p;
    }
    return img;
  }

  /* ---------- Rahmen und Maßstab ---------- */

  // Sucht den rechteckigen Rahmen des Feldes. Liefert vier Ecken oder null.
  function findFrame(img) { return frameAt(img, 185) || frameAt(img, 215) || frameAt(img, 235); }     // blasse Rahmen erst, wenn kein kräftiger da ist
  function frameAt(img, lim) {
    const { data, width: w, height: h } = img, at = (x, y) => {
      const o = (y * w + x) * 4; return Math.min(data[o], data[o + 1], data[o + 2]) < lim;
    };
    const run = (n, f) => { let best = 0, cur = 0, gap = 0; for (let i = 0; i < n; i++) { if (f(i)) { cur += gap + 1; gap = 0; best = Math.max(best, cur); } else if (++gap > 2) { cur = 0; gap = 0; } } return best; };
    const rows = [], cols = [];
    for (let y = 0; y < h; y++) if (run(w, x => at(x, y)) > w * .6) rows.push(y);
    for (let x = 0; x < w; x++) if (run(h, y => at(x, y)) > h * .45) cols.push(x);
    if (rows.length < 2 || cols.length < 2) return null;
    const t = rows[0], b = rows[rows.length - 1], l = cols[0], r = cols[cols.length - 1];
    if (b - t < h * .3 || r - l < w * .5) return null;
    // Bei Fotos ist der Rand oft der dunkle Tisch: innen neben der Linie muss Papier sein
    const paper = (n, f) => { let k = 0; for (let i = 1; i < 60; i++) if (!f(Math.round(i * n / 60))) k++; return k > 36; };
    const e = Math.max(5, Math.round(w / 150)); if (![t + e, b - e].every(y => paper(r - l, i => at(l + i, y))) || ![l + e, r - e].every(x => paper(b - t, i => at(x, t + i)))) return null;
    return [[l, t], [r + 1, t], [r + 1, b + 1], [l, b + 1]];
  }

  // Plan ohne Kasten: Fläche um alles Gezeichnete, 40 × 20 m, darin 2 m Sicherheitsabstand. null bei Fotos.
  function contentBox(img) {
    const { data, width: w, height: h } = img, lo = (x, y) => { const o = (y * w + x) * 4; return Math.min(data[o], data[o + 1], data[o + 2]) < 200; };
    let edge = 0, n = 0; for (let x = 0; x < w; x += 3) for (const y of [2, h - 3]) { n++; if (lo(x, y)) edge++; } for (let y = 0; y < h; y += 3) for (const x of [2, w - 3]) { n++; if (lo(x, y)) edge++; }
    if (edge > n * .1) return null;
    const cx = new Uint32Array(w), cy = new Uint32Array(h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lo(x, y)) { cx[x]++; cy[y]++; }
    const lim = a => { let i = 0, j = a.length - 1; while (i < j && a[i] < 2) i++; while (j > i && a[j] < 2) j--; return [i, j]; }, [l, r] = lim(cx), [t, b] = lim(cy);
    if (r - l < 50 || b - t < 30) return null;
    // Lange Seite 40 m; die kurze ist 20 m, außer die Zeichnung ist so tief, dass die Abstände sonst nicht mehr stimmen
    const a = r - l, d = b - t, up = d > a, k = Math.max(a, d) / 36, short = Math.max(20, Math.ceil(Math.min(a, d) / k + 4)), [fw, fh] = up ? [short, 40] : [40, short], x = (l + r) / 2, y = (t + b) / 2, W = fw * k / 2, H = fh * k / 2;
    return { q: [[x - W, y - H], [x + W, y - H], [x + W, y + H], [x - W, y + H]], w: fw, h: fh };
  }

  // Feldgröße: zuerst die Meterzahlen an X- und Y-Achse (innen oder außen am Rahmen), sonst das Standardfeld mit 40 m langer Seite.
  function guessSize(img, q, glyph) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), w = (d(q[0], q[1]) + d(q[3], q[2])) / 2, h = (d(q[0], q[3]) + d(q[1], q[2])) / 2;
    const W = 1600, Hh = Math.round(h * W / w), E = 60, X = homography(W, Hh, q), r2 = v => Math.abs(v - Math.round(v)) < .3 ? Math.round(v) : Math.round(v * 10) / 10;
    const im = flatten(warp(img, [X(-E, -E), X(W + E, -E), X(W + E, Hh + E), X(-E, Hh + E)], W + 2 * E, Hh + 2 * E));
    const a = readAxis(im, W, Hh, E, false, glyph), b = a && a.s > .68 ? null : readAxis(im, W, Hh, E, true, glyph);     // eine klar gelesene Achse genügt
    // Beide Achsen gelesen: jede gilt für ihre Seite, wenn sie zusammenpassen; sonst zählt die deutlichere
    if (a && b && Math.abs(a.m / b.m / (W / Hh) - 1) < .06) return { w: r2(a.m), h: r2(b.m) };
    if (a && (!b || a.s >= b.s)) return { w: r2(a.m), h: r2(a.m * Hh / W) };
    if (b) return { w: r2(b.m * W / Hh), h: r2(b.m) };
    const k = 40 / Math.max(w, h); return { w: Math.round(w * k), h: Math.round(h * k), est: true };
  }

  // Liest die Meterzahlen entlang einer Achse. Rückgabe: Länge der Feldseite in Metern und Güte, oder null.
  function readAxis(im, W, H, E, vert, glyph) {
    const S = 17, tw = im.width, th = im.height, g = new Float32Array(tw * th); for (let i = 0; i < tw * th; i++) g[i] = 255 - Math.min(im.data[i * 4], im.data[i * 4 + 1], im.data[i * 4 + 2]);
    const N0 = vert ? H : W, D = vert ? W : H;                       // Länge entlang, Tiefe quer
    const Ls = [];                                                   // mögliche Abstände der Meterzahlen
    for (const [a, b] of [[8, 28], [16, 44], [-28, -7], [-50, -20]]) for (const far of [0, 1]) {
      const p = new Float32Array(N0); for (let x = 12; x < N0 - 12; x++) for (let y = a; y < b; y++) { const c = (far ? D - y : y) + E, i = vert ? (x + E) * tw + c : c * tw + x + E; if (g[i] > 32) p[x]++; }
      let m = 0; for (const v of p) m += v; m /= N0; for (let i = 0; i < N0; i++) p[i] = Math.min(p[i], m * 4) - m; let e = 0; for (const v of p) e += v * v; if (!e) continue;
      const v = [], top = Math.min(500, N0 >> 1); for (let L = 0; L < top; L++) { let t = 0; if (L > 13) for (let x = 0; x + L < N0; x++) t += p[x] * p[x + L]; v[L] = t / e * N0 / (N0 - L); }
      const c = []; for (let L = 18; L < Math.min(260, top / 2); L += .1) { let t = 0, n = 0; for (let k = 1; k * L < top - 10 && k < 9; k++) { t += v[Math.round(k * L)]; n++; } c.push([t / n, L]); }
      c.sort((x, y) => y[0] - x[0]); let n = 0; for (const [t, L] of c) { if (t < .1 || n > 4) break; if (!Ls.some(q => Math.abs(q - L) < L * .02)) { Ls.push(L); n++; } }   // Kammsumme: passt auch bei den Vielfachen
    }
    const norm = v => { let a = 0, e = 0; for (const x of v) a += x; a /= v.length; for (let i = 0; i < v.length; i++) { v[i] -= a; e += v[i] * v[i]; } e = Math.sqrt(e); if (e < 60) return null; for (let i = 0; i < v.length; i++) v[i] /= e; return v; };
    const T = {}, tpl = n => T[n] || (T[n] = norm(Float32Array.from(glyph(n, S, 1)))), P = new Map();
    const patch = (l, d, z) => { const k = l * 1e5 + (d + 90) * 100 + z * 10; if (P.has(k)) return P.get(k); const x = (vert ? d : l) + E, y = (vert ? l : d) + E, v = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const X = Math.round(x + (i - 8) * z), Y = Math.round(y + (j - 8) * z); v[j * S + i] = X < 0 || Y < 0 || X >= tw || Y >= th ? 0 : g[Y * tw + X]; } const r = norm(v); P.set(k, r); return r; };
    const rows = []; for (let d = -50; d < 50; d += 3) if (Math.abs(d) > 6) rows.push(d, D - d);
    const tried = [], cand = [];
    for (const L0 of Ls) for (const m of [1, 2, 3, 4, 5]) for (const k of [1, 2, 3, 4, 5, 10]) { const L = L0 / m, w = N0 / L * k; if (L < 18 || w < 10 || w > 80 || tried.some(t => t[1] === k && Math.abs(t[0] - w) < w * .008)) continue; tried.push([w, k]); cand.push({ w, L, k }); }
    const score = (c, y, z, rev, few) => {
      let s = 0, n = 0; const N = Math.floor((N0 - 12) / c.L);
      for (let i = 1; i <= N; i++) { if (few && i % Math.ceil(N / 6)) continue; const t = tpl(i * c.k); let b = 0; for (const dx of [-4, -2, 0, 2, 4]) { const p = patch(Math.round((rev ? N0 - i * c.L : i * c.L) + dx), y, z); if (p) { let q = 0; for (let j = 0; j < p.length; j++) q += p[j] * t[j]; if (q > b) b = q; } } s += b; n++; if (few && n === 2 && s < .7) return 0; }
      return n > 2 ? s / n : 0;
    };
    let best = { s: 0 }, second = 0;
    for (const c of cand) {
      let top = { s: 0 }; for (const rev of [0, 1]) for (const z of [.8, 1, 1.3, 1.6, 2]) for (const y of rows) { const s = score(c, y, z, rev, true); if (s > top.s) top = { s, y, z, rev }; }
      if (top.s < .4) continue; for (const dy of [-1, 1]) { const s = score(c, top.y + dy, top.z, top.rev, true); if (s > top.s) top = { ...top, s, y: top.y + dy }; }
      const s = score(c, top.y, top.z, top.rev);
      if (s > best.s) { if (Math.abs(best.w - c.w) > c.w * .03) second = best.s; best = { ...c, ...top, s }; } else if (Math.abs(best.w - c.w) > c.w * .03) second = Math.max(second, s);
    }
    if (best.s < .5 || best.s < second + .06) return null;
    let fine = best; for (let f = -.012; f <= .012; f += .001) { const c = { ...best, L: best.L * (1 + f), w: best.w / (1 + f) }, s = score(c, best.y, best.z, best.rev); if (s > fine.s) fine = { ...c, s }; }
    return { m: fine.w, s: fine.s };
  }

  /* ---------- Karten ---------- */

  function prepare(img) {
    flatten(img);
    const { data, width: w, height: h } = img, n = w * h;
    const dark = new Float32Array(n), min = new Uint8Array(n), gray = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      dark[i] = clamp((205 - Math.max(r, g, b)) / 120, 0, 1);
      min[i] = Math.min(r, g, b); gray[i] = .3 * r + .59 * g + .11 * b;
    }
    // Farbige Umrisse: schmale Linien, die in irgendeinem Farbkanal dunkler sind als beide Nachbarseiten
    const line = Float32Array.from(dark), D = 4;
    for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) {
      const i = y * w + x; if (dark[i] > .9 || min[i] > 205) continue; let best = 0;
      for (const d of [D, D * w, 3 * w + 3, 3 * w - 3]) for (let c = 0; c < 3; c++) {
        const v = data[i * 4 + c], q = Math.min(data[(i + d) * 4 + c], data[(i - d) * 4 + c]) - v; if (q > best) best = q;
      }
      line[i] = Math.max(line[i], clamp((best - 40) / 70, 0, 1));
    }
    const ink = new Float32Array(n);     // Linien um ein Pixel verbreitert, das gibt Toleranz
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      ink[i] = Math.max(line[i], line[i - 1], line[i + 1], line[i - w], line[i + w]);
    }
    return { w, h, dark: line, ink, min, gray };
  }

  // Zweite Karte für blass gezeichnete Pläne: hier zählen auch schwache Linien voll
  function pale(img, m) {
    const { data } = img, { w, h, min } = m, n = w * h, line = new Float32Array(n), ink = new Float32Array(n), D = 4;
    for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) {
      const i = y * w + x; if (min[i] > 232) continue; let best = 0;
      for (const d of [D, D * w, 3 * w + 3, 3 * w - 3]) for (let c = 0; c < 3; c++) { const v = data[i * 4 + c], q = Math.min(data[(i + d) * 4 + c], data[(i - d) * 4 + c]) - v; if (q > best) best = q; }
      for (const d of [3, -3, 3 * w, -3 * w]) for (let c = 0; c < 3; c++) best = Math.max(best, data[(i + d) * 4 + c] - data[i * 4 + c]);      // auch der Rand gefüllter Flächen ohne Umriss
      line[i] = clamp((best - 10) / 25, 0, 1);
    }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; ink[i] = Math.max(line[i], line[i - 1], line[i + 1], line[i - w], line[i + w]); }
    return { ...m, dark: line, ink };
  }

  /* ---------- Nummernkreise ---------- */

  // Sucht runde oder eckige Nummernmarken. Die Größe ist je nach Plan verschieden, aber innerhalb eines Plans gleich.
  function circles(m, r0, r1) {
    const { w, h, gray } = m, E = [];
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x, gx = gray[i + 1] - gray[i - 1] + (gray[i + 2] - gray[i - 2]) / 2, gy = gray[i + w] - gray[i - w] + (gray[i + 2 * w] - gray[i - 2 * w]) / 2, g = Math.hypot(gx, gy);
      if (g > 22) E.push(x, y, gx / g, gy / g);
    }
    let best = [], bs = 0;
    for (let r = r0; r <= r1; r += 1) {
      const acc = new Uint16Array(w * h), c = [], out = [];
      for (let e = 0; e < E.length; e += 4) for (const q of [r - 1.2, r - .4]) {
        const u = Math.round(E[e] - E[e + 2] * q), v = Math.round(E[e + 1] - E[e + 3] * q); if (u > 0 && v > 0 && u < w - 1 && v < h - 1) acc[v * w + u]++;
      }
      for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { const i = y * w + x; if (!acc[i]) continue; let t = 0; for (let j = -1; j < 2; j++) t += acc[i + j * w - 1] + acc[i + j * w] + acc[i + j * w + 1]; if (t > r * 1.1) c.push([t, x, y]); }
      c.sort((a, b) => b[0] - a[0]);
      for (const [, x, y] of c.slice(0, 5000)) {
        if (out.some(o => Math.hypot(o.x - x, o.y - y) < r * 1.25)) continue;
        const a = ringScore(m, x, y, r, false), b = a.s > .85 ? a : ringScore(m, x, y, r, true), k = b.s > a.s ? b : a; if (k.s > .85) out.push({ x, y, r, s: k.s, sq: k === b && b !== a });
      }
      // Nur Marken derselben Form zählen
      const sq = out.filter(o => o.sq), ro = out.filter(o => !o.sq), l = sq.length > 1.5 * ro.length ? sq : ro, sc = l.reduce((t, o) => t + (o.s - .7), 0) * (1 + .01 * r);
      if (sc > bs) { bs = sc; best = l; }
    }
    return best;
  }

  // Anteil der Richtungen, in denen auf dem Rand eine Kante "innen dunkel, außen hell" liegt
  function ringScore(m, x, y, r, square) {
    let ok = 0, miss = 0; const N = 36;
    for (let k = 0; k < N; k++) {
      const a = k / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), f = square ? Math.min(1 / Math.max(Math.abs(c), Math.abs(s)), 1.27) : 1; let best = 0;
      for (const d of [-1, 0, 1]) best = Math.max(best, px(m, m.gray, x + c * ((r + d) * f + 1.5), y + s * ((r + d) * f + 1.5)) - px(m, m.gray, x + c * ((r + d) * f - 1.2), y + s * ((r + d) * f - 1.2)));
      if (best > 20) ok++; else if (++miss > 6) return { s: 0 };
    }
    return { s: ok / N };
  }
  const px = (m, a, x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= m.w || y >= m.h ? 0 : a[y * m.w + x]; };

  // Vergleicht jeden Kreis mit den Zahlen 1..N und vergibt jede Zahl genau einmal.
  function readNumbers(m, cs, glyph) {
    const S = 17, n = cs.length, norm = v => { let a = 0; for (const x of v) a += x; a /= v.length; let e = 0; const o = v.map(x => { x -= a; e += x * x; return x; }); e = Math.sqrt(e) || 1; return o.map(x => x / e); };
    if (!n) return cs;
    const patch = (cx, cy, z) => {
      const v = [];
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const dx = (i - 8) * z, dy = (j - 8) * z, x = cx + dx, y = cy + dy, a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b;
        v.push(-(px(m, m.gray, a, b) * (1 - fx) * (1 - fy) + px(m, m.gray, a + 1, b) * fx * (1 - fy) + px(m, m.gray, a, b + 1) * (1 - fx) * fy + px(m, m.gray, a + 1, b + 1) * fx * fy));
      }
      return v;
    };
    const mask = []; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) mask.push(Math.hypot(i - 8, j - 8) <= 9); const only = v => v.filter((_, i) => mask[i]);
    const X = 3, T = []; for (let k = 1; k <= n + X; k++) T.push([.82, .91, 1, 1.1, 1.21].map(z => norm(only(glyph(k, S, z)))));
    const all = cs.map(c => {
      const P = []; for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) P.push(norm(only(patch(c.x + dx, c.y + dy, c.r / 12))));
      return T.map(ts => ts.map(t => { let b = -1; for (const p of P) { let s = 0; for (let i = 0; i < t.length; i++) s += t[i] * p[i]; if (s > b) b = s; } return b; }));
    });
    // Schriftgröße ist auf dem ganzen Plan gleich: die am besten passende nehmen
    let z = 0, zb = -1; for (let q = 0; q < 5; q++) { const s = all.reduce((t, r) => t + Math.max(...r.map(v => v[q])), 0); if (s > zb) { zb = s; z = q; } }
    let rows = all.map(r => r.map(v => 1 - v[z])), keep = cs.slice();
    // Zahlen 1..N je einmal; einzelne dürfen fehlen, falls eine Marke übersehen wurde
    const solve = R => { const k = R.length, N = k + X, M = R.map(r => r.slice(0, N)); for (let i = 0; i < X; i++) M.push(Array.from({ length: N }, (_, j) => j < k ? .04 : 0)); const a = hungarian(M); return { a, sum: M.reduce((t, r, i) => t + r[a[i]], 0) }; };
    let cur = solve(rows);
    for (;;) {                                 // falsche Kreise entfernen: ohne sie passt der Rest besser
      const k = rows.length; if (k < 2) break;
      const order = rows.map((_, i) => i).sort((i, j) => rows[j][cur.a[j]] - rows[i][cur.a[i]]).slice(0, 4); let best = null;
      for (const w of order) { const R = rows.filter((_, i) => i !== w), t = solve(R), gain = cur.sum - rows[w][cur.a[w]] - t.sum; if ((rows[w][cur.a[w]] > .68 || gain > .05) && (!best || gain > best.gain)) best = { w, R, t, gain }; }
      if (!best) break; rows = best.R; cur = best.t; keep = keep.filter((_, i) => i !== best.w);
    }
    keep.forEach((c, i) => { const j = cur.a[i], v = rows[i][j]; c.n = j + 1; c.fit = 1 - v; c.sure = v < .55 && rows[i].every((q, k) => k === j || q > v - .02); });
    return keep;
  }

  function hungarian(c) {
    const n = c.length, u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = Array(n + 1).fill(1e9), used = Array(n + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let d = 1e9, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) {
          const cur = c[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < d) { d = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const r = []; for (let j = 1; j <= n; j++) r[p[j] - 1] = j - 1; return r;
  }

  /* ---------- Symbole mit fester Größe ---------- */

  const range = (a, b, s) => { const r = []; for (let v = a; v <= b + 1e-6; v += s) r.push(v); return r; };
  const both = f => [1, -1].flatMap(s => f(s));
  const quad = (us, vs) => us.flatMap(u => vs.flatMap(v => both(a => both(b => [[a * u, b * v]]))));
  // p: hier muss eine Linie sein, n: hier darf keine sein. u = lange Achse, Meter.
  const SHAPES = [
    { type: 'steg', min: .62, step: .6, L: 10.65, W: .36,
      p: [...quad(range(2.2, 5.2, .25), [.165]), ...quad([1.88, 4.48, 5.32], [0, .1])], n: [...quad(range(2.6, 5.2, .3), [.36]), ...quad(range(2.4, 4.2, .3), [0])] },
    { type: 'wand', min: .6, step: 1.5, L: 4.2, W: 1.1,
      p: [...quad(range(.3, 2, .2), [0]).map(([u]) => u).flatMap(u => both(s => [[u, s * (.45 + .057 * Math.abs(u))]])), ...quad([1.3, 2.1], [0, .2, .4]), [0, 0], [0, .2], [0, -.2], [0, .35], [0, -.35]],
      n: [...quad(range(.4, 2, .4), [.75]), ...quad([.65, 1.7], [0, .2])] },
    { type: 'wippe', min: .76, step: 1.5, L: 3.6, W: .4,
      p: [...quad(range(.55, 1.7, .15), [.17]), ...quad([.9, 1.78], [0, .1])], n: [...quad(range(.6, 1.7, .2), [.37]), ...quad([1.2, 1.4, 1.55, 2], [0])] },
    { type: 'slalom', min: .82, step: .7, L: 7.07, W: .3, minP: .35,
      p: range(-5.5, 5.5, 1).map(k => [k * .643, 0]), n: [...range(-5, 5, 1).map(k => [k * .643, 0]), ...range(-5.5, 5.5, 1).flatMap(k => both(s => [[k * .643, s * .24]]))] },
    { type: 'weit', min: .56, step: 3, L: 1.2, W: 1.4,
      p: quad([.1, .25, .4, .52], [.19, .57]).flatMap(([u, v]) => [[u, v - .05], [u, v + .05]]), n: [...quad([.1, .25, .4], [0, .38]), ...quad([.2, .4], [.76])] },
    { type: 'mauer', min: .76, step: 3, L: 1.8, W: .35,
      p: [...quad([.1, .25, .4, .5], [.04]), ...quad([.65, .75, .85], [.13]), ...quad([.61, .89], [0, .08])], n: [...quad([.15, .3, .45], [.22]), ...quad([.75], [.32]), ...quad([1.1], [0, .1])] },
    { type: 'reifen', min: .72, step: 3, L: 1, W: .65,
      p: [...quad([.46], [.05, .15, .25]), ...range(0, 345, 15).map(a => [.34 * Math.cos(a * Math.PI / 180), .22 * Math.sin(a * Math.PI / 180)])], n: [[0, 0], [.1, 0], [-.1, 0], ...quad([.25, .15], [.42]), ...quad([.65], [0, .15])] },
    { type: 'huerde', min: .72, step: 3, L: 2.1, W: .2,
      p: [...quad(range(.05, .55, .1), [0]), ...quad([.65, .75, .85, .95], [.08])], n: [...quad(range(.1, 1, .15), [.2]), ...quad(range(.1, .5, .13), [.13]), ...quad([1.25], [0])] },
  ];

  function findShape(m, sh, taken, ok) {
    const { w, h, ink } = m, nA = Math.round(180 / sh.step), hits = [];
    const mixed = sh.p.map((p, i) => [p, (i * 7919) % sh.p.length]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
    const anchor = sh.p[0];
    // Anker sind dunkle Pixel, davon ausgehend werden Lage und Winkel geprüft
    const an = []; for (let y = 2; y < h - 2; y += 1) for (let x = 2; x < w - 2; x += 1) if ((x + y) % 2 === 0 && m.dark[y * w + x] > .3 && !taken[y * w + x]) an.push([x, y]);
    const rot = (list, c, s) => { const o = new Float32Array(list.length * 2); list.forEach(([u, v], i) => { o[i * 2] = (u * c - v * s) * PPM; o[i * 2 + 1] = (u * s + v * c) * PPM; }); return o; };
    const val = (cx, cy, dx, dy) => { const x = Math.round(cx + dx), y = Math.round(cy + dy); return x < 0 || y < 0 || x >= w || y >= h ? 0 : taken[y * w + x] === 2 ? -1 : taken[y * w + x] ? .35 : ink[y * w + x]; };   // -1: von einer Nummer verdeckt, zählt nicht mit
    const minP = sh.minP || .5;
    const score = (cx, cy, P, N, full) => {
      let s = 0, c = 0; const k = P.length / 2, early = Math.min(10, k);
      for (let i = 0; i < k; i++) { const v = val(cx, cy, P[i * 2], P[i * 2 + 1]); if (v < 0) c++; else s += v; if (!full && i === early - 1 && s < (early - c) * minP) return -1; }
      if (c > k * (sh.hid || .4)) return -1; s = s / (k - c) - .12 * c / k; let t = 0, e = 0; const q = N.length / 2;
      for (let i = 0; i < q; i++) { const v = val(cx, cy, N[i * 2], N[i * 2 + 1]); if (v < 0) e++; else t += v; }
      return e > q * .3 ? -1 : s - t / (q - e);
    };
    for (let a = 0; a < nA; a++) {
      const t = a / nA * Math.PI, c = Math.cos(t), s = Math.sin(t), P = rot(mixed, c, s), N = rot(sh.n, c, s);
      const ax = (anchor[0] * c - anchor[1] * s) * PPM, ay = (anchor[0] * s + anchor[1] * c) * PPM;
      for (const [x, y] of an) { const cx = x - ax, cy = y - ay; if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue; const v = score(cx, cy, P, N); if (v > sh.min * .75) hits.push([v, cx, cy, t]); }
    }
    hits.sort((a, b) => b[0] - a[0]);
    const out = [], fail = []; let miss = 0; const near = (o, x, y) => Math.hypot(o.x - x, o.y - y) < sh.L * PPM * .3;
    for (const [v0, x0, y0, t0] of hits) {
      if (out.some(o => near(o, x0, y0)) || out.length > 40 || fail.some(o => Math.hypot(o.x - x0, o.y - y0) < 3 && Math.abs(Math.sin(o.a - t0)) < .08)) continue;
      let b = [v0, x0, y0, t0];                    // Feinsuche
      for (const [d, da] of [[1, sh.step / 2], [.5, sh.step / 4]]) for (let it = 0; it < 4; it++) {
        const [v, x, y, t] = b;
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
          const tt = t + k * da * Math.PI / 180, c = Math.cos(tt), s = Math.sin(tt), q = score(x + i * d, y + j * d, rot(mixed, c, s), rot(sh.n, c, s), true);
          if (q > b[0]) b = [q, x + i * d, y + j * d, tt];
        }
        if (b[0] === v) break;
      }
      if (b[0] < sh.min || out.some(o => near(o, b[1], b[2]))) { if (b[0] < sh.min) out.push({ x: x0, y: y0, dead: true }); continue; }
      const o = { type: sh.type, x: b[1], y: b[2], a: b[3], s: b[0], L: sh.L, W: sh.W };
      if (ok && !ok(o)) { if (++miss > 400) break; fail.push(o); continue; }        // verworfene Treffer sperren die Nachbarschaft nicht
      out.push(o);
    }
    // zweite Auswahl nach der Feinsuche: von überlappenden Treffern bleibt der beste
    const fin = []; for (const o of out.filter(o => !o.dead).sort((a, b) => b.s - a.s)) if (!fin.some(f => Math.hypot(f.x - o.x, f.y - o.y) < Math.max(sh.L * .8, 1.2) * PPM && Math.abs(Math.sin(f.a - o.a)) < .35)) fin.push(o);
    return fin;
  }

  const paint = (m, o, arr, pad) => {
    const c = Math.cos(o.a), s = Math.sin(o.a), hu = (o.L / 2 + pad) * PPM, hv = (o.W / 2 + pad) * PPM, r = Math.hypot(hu, hv);
    for (let y = Math.max(0, o.y - r | 0); y < Math.min(m.h, o.y + r); y++) for (let x = Math.max(0, o.x - r | 0); x < Math.min(m.w, o.x + r); x++) {
      const dx = x - o.x, dy = y - o.y; if (Math.abs(dx * c + dy * s) <= hu && Math.abs(-dx * s + dy * c) <= hv) arr[y * m.w + x] = 1;
    }
  };

  /* ---------- Tunnel: gefüllte Bänder von rund 60 cm Breite ---------- */

  function distance(mask, w, h) {          // Abstand zum Rand der Maske (Chamfer)
    const d = new Float32Array(w * h), D = 1.4;
    for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 1e6 : 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + D, d[i - w + 1] + D); }
    for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + w] + 1, d[i + w + 1] + D, d[i + w - 1] + D); }
    return d;
  }

  function tunnels(m, contacts, cs) {
    const { w, h } = m, n = w * h, mask = new Uint8Array(n), hide = new Uint8Array(n);
    contacts.forEach(o => paint(m, o, hide, .05));
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; mask[i] = !hide[i] && m.min[i] < 226 ? 1 : 0; }
    for (const c of cs) { const R = Math.ceil(c.r * (c.sq ? 1.25 : 1) + 2); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y <= R * R) { const X = c.x + x, Y = c.y + y; if (X >= 0 && Y >= 0 && X < w && Y < h) mask[Y * w + X] = 0; } }
    const d = distance(mask, w, h), core = new Uint8Array(n);
    for (let i = 0; i < n; i++) core[i] = d[i] >= 4.5 ? 1 : 0;       // dünne Linien fallen weg
    const lab = new Int32Array(n), parts = [];
    for (let i = 0; i < n; i++) if (core[i] && !lab[i]) {
      const id = parts.length + 1, st = [i], pts = []; lab[i] = id; let mx = 0;
      while (st.length) { const j = st.pop(); pts.push(j); mx = Math.max(mx, d[j]); for (const k of [j - 1, j + 1, j - w, j + w, j - w - 1, j - w + 1, j + w - 1, j + w + 1]) if (core[k] && !lab[k]) { lab[k] = id; st.push(k); } }
      parts.push({ pts, mx, id });
    }
    const bfs = (start, id) => { const g = new Map([[start, 0]]); let q = [start], last = start; while (q.length) { const nx = []; for (const j of q) for (const k of [j - 1, j + 1, j - w, j + w]) if (lab[k] === id && !g.has(k)) { g.set(k, g.get(j) + 1); nx.push(k); last = k; } q = nx; } return [last, g]; };
    let seg = [];
    for (const p of parts) {
      const stub = p.mx < 8 && p.pts.length >= 6 && p.pts.length < 400 && p.pts.some(j => { for (let k = 1; k < 9; k++) if (hide[j - k] || hide[j + k] || hide[j - k * w] || hide[j + k * w]) return true; return false; });
      if (!stub && (p.mx < 7 || p.mx > 13.5 || p.pts.length < 15)) continue;    // halbe Breite 23–45 cm
      const [e1] = bfs(p.pts[0], p.id), [e2] = bfs(e1, p.id);
      // Mittellinie: von einem Ende zum anderen über die Pixel mit dem größten Randabstand
      const line = ridge(p, e1, e2, d, w, lab);
      let len = 0; for (let i = 1; i < line.length; i++) len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const wid = p.pts.length / Math.max(len + 8, 8);               // Bänder haben überall gleiche Breite
      seg.push({ line, len: len / PPM, mx: p.mx, wid });
    }
    // Teile, die unter Steg oder Wand verschwinden, wieder verbinden
    const dir = (l, end) => { const k = Math.min(l.length - 1, 5), a = end ? l[l.length - 1] : l[0], b = end ? l[l.length - 1 - k] : l[k]; return Math.atan2(a[1] - b[1], a[0] - b[0]); };
    const dif = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    for (let again = true; again;) {
      again = false; let best = null;
      for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) for (const ei of [0, 1]) for (const ej of [0, 1]) {
        const A = seg[i], B = seg[j], a = ei ? A.line[A.line.length - 1] : A.line[0], b = ej ? B.line[B.line.length - 1] : B.line[0];
        const gap = Math.hypot(a[0] - b[0], a[1] - b[1]) / PPM, g = Math.atan2(b[1] - a[1], b[0] - a[0]);
        let hid = 0; for (let k = 1; k < 10; k++) hid += hide[Math.round(a[1] + (b[1] - a[1]) * k / 10) * w + Math.round(a[0] + (b[0] - a[0]) * k / 10)];
        if (gap > 2.8 || hid < 2) continue;
        const cost = gap + (A.len > .8 ? dif(dir(A.line, ei), g) : .3) + (B.len > .8 ? dif(dir(B.line, ej), g + Math.PI) : .3);
        if (cost < 3.2 && (!best || cost < best.cost)) best = { cost, i, j, ei, ej };
      }
      if (best) {
        const A = seg[best.i].line, B = seg[best.j].line, l = (best.ei ? A : A.slice().reverse()).concat(best.ej ? B.slice().reverse() : B);
        const s = { line: l, len: 0, mx: seg[best.i].mx, joined: true }; for (let i = 1; i < l.length; i++) s.len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) / PPM;
        seg = seg.filter((_, k) => k !== best.i && k !== best.j).concat(s); again = true;
      }
    }
    return seg.filter(s => s.len > 1.2 && s.len < 9 && (s.joined || (s.wid > 9 && s.wid < 24)))
      .map(s => ({ type: 'tunnel', line: smooth(extend(s.line, m, mask)), s: .8, len: s.len, wid: s.wid }));
  }

  // Weg entlang der Bandmitte (Dijkstra mit Strafe für Randnähe)
  function ridge(p, a, b, d, w, lab) {
    const cost = new Map([[a, 0]]), from = new Map(), B = [[a]]; let cur = 0;
    for (; cur < B.length && !(from.has(b) && cost.get(b) < cur); cur++) for (const j of B[cur] || []) {
      if (cost.get(j) < cur) continue;
      for (const k of [j - 1, j + 1, j - w, j + w, j - w - 1, j - w + 1, j + w - 1, j + w + 1]) if (lab[k] === p.id) {
        const diag = Math.abs(k - j) !== 1 && Math.abs(k - j) !== w, c = cur + Math.round((diag ? 14 : 10) * (1 + 1.5 * (p.mx - d[k])));
        if (!cost.has(k) || c < cost.get(k)) { cost.set(k, c); from.set(k, j); (B[c] = B[c] || []).push(k); }
      }
    }
    const path = []; for (let j = b; j !== undefined; j = from.get(j)) path.push([j % w, j / w | 0]);
    const o = path.filter((_, i) => i % 9 === 0); if (path.length > 1 && (path.length - 1) % 9) o.push(path[path.length - 1]);
    return o;
  }
  // Die Mittellinie endet vor dem Rand, bis zur echten Öffnung verlängern
  function extend(l, m, mask) {
    const go = (a, b) => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, u = (a[0] - b[0]) / L, v = (a[1] - b[1]) / L; let k = 0; while (k < 14 && mask[Math.round(a[1] + v * k) * m.w + Math.round(a[0] + u * k)]) k++; return [a[0] + u * (k - 1), a[1] + v * (k - 1)]; };
    if (l.length < 3) return l;
    // die letzten Punkte am Ende knicken gern zur Ecke hin ab, daher Richtung aus dem Inneren
    const t = l.length > 5 ? l.slice(1, -1) : l;
    return [go(t[0], t[Math.min(2, t.length - 1)]), ...t, go(t[t.length - 1], t[Math.max(0, t.length - 3)])];
  }
  function smooth(l) {
    for (let k = 0; k < 2; k++) l = l.map((p, i) => i && i < l.length - 1 ? [(l[i - 1][0] + 2 * p[0] + l[i + 1][0]) / 4, (l[i - 1][1] + 2 * p[1] + l[i + 1][1]) / 4] : p);
    const cum = [0]; for (let i = 1; i < l.length; i++) cum.push(cum[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
    const T = cum[cum.length - 1], o = [];     // auf 7 gleichmäßige Punkte bringen
    for (let k = 0; k < 7; k++) { const t = T * k / 6; let i = 1; while (i < l.length - 1 && cum[i] < t) i++; const f = (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); o.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * f, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f]); }
    return o;
  }

  /* ---------- Alles zusammen ---------- */

  const PALE = { min: .6, jump: .62, lead: .05, hid: .15 };
  const RUN_ALONG = { steg: 1, wand: 1, wippe: 1, slalom: 1 };   // Laufrichtung entlang der langen Achse

  function detect(img, wm, hm, glyph) {
    const m = prepare(img); let cs = circles(m, 9, 19);
    if (cs.length) cs = readNumbers(m, cs, glyph);
    // Blässe-Korrektur: Bleiben Nummern ohne Gerät, wird mit angehobenem Kontrast noch einmal gesucht. Es zählt, was mehr Nummern erklärt.
    let run = devices(img, m, cs, null);
    if (run.alone > 2 || run.weak) { const b = devices(img, m, cs, pale(img, m), run.obs.filter(o => !o.pale)); if (b.alone <= run.alone) run = b; }
    let obs = run.obs;

    // Nummern zuordnen: Abstand vom Kreis zum Gerät, bei langen Geräten zum Eingang
    const ends = o => {
      if (o.line) return [o.line[0], o.line[o.line.length - 1]];
      const l = RUN_ALONG[o.type] ? o.L / 2 * PPM : 0; return [[o.x - Math.cos(o.a) * l, o.y - Math.sin(o.a) * l], [o.x + Math.cos(o.a) * l, o.y + Math.sin(o.a) * l]];
    };
    const dist = (c, o) => {
      if (o.line || RUN_ALONG[o.type]) return Math.min(...ends(o).map(e => Math.hypot(e[0] - c.x, e[1] - c.y))) / PPM;
      const co = Math.cos(o.a), s = Math.sin(o.a), u = clamp((c.x - o.x) * co + (c.y - o.y) * s, -o.L / 2 * PPM, o.L / 2 * PPM);
      return Math.hypot(o.x + u * co - c.x, o.y + u * s - c.y) / PPM;
    };
    obs.forEach(o => { o.nums = []; });
    const open = [], pairs = [];
    cs.forEach(c => obs.forEach(o => { const d = dist(c, o); if (d < 2.6) pairs.push([d + (o.type === 'tunnel' ? .1 : 0), c, o]); }));
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [d, c, o] of pairs) if (!c.o) { c.o = o; c.d = d; o.nums.push(c); }                // jede Nummer zum nächsten Gerät
    for (const [d, c, o] of pairs) if (!o.nums.length && c.o.nums.length > 1 && d < c.d + .9 && d < 1.9) {   // leer gebliebene Geräte bekommen eine übrige Nummer
      c.o.nums.splice(c.o.nums.indexOf(c), 1); c.o = o; c.d = d; o.nums.push(c);
    }
    // Lange Geräte haben immer eine Nummer am Eingang; ein schwacher Sprungtreffer daneben ist meist ein Stück Laufweg
    for (const [d, c, o] of pairs) if (!o.nums.length && (o.line ? o.len > 2.4 : RUN_ALONG[o.type]) && d < 1.5 && c.o !== o && !c.o.line && !RUN_ALONG[c.o.type] && c.o.type !== 'weit' && c.o.s < .93) { c.o.nums.splice(c.o.nums.indexOf(c), 1); if (!c.o.nums.length) c.o.dead = true; c.o = o; o.nums.push(c); }
    obs = obs.filter(o => !o.dead);
    for (const c of cs) if (!c.o) open.push(c);

    const res = [];
    for (const o of obs) {
      if (!o.nums.length) { if (o.type === 'tunnel' ? o.wid === undefined || o.len < 2.5 || o.len > 6.6 : o.s < (RUN_ALONG[o.type] ? .7 : .9)) continue; }   // Logos und Zufallstreffer
      const c = o.nums.sort((a, b) => a.n - b.n)[0], r = { type: o.type, s: o.s, wing: o.wing, nums: o.nums.map(x => x.n), check: !c || o.nums.some(x => !x.sure) || (!o.line && o.s < (o.type === 'weit' ? .6 : o.pale ? .72 : .88)) };
      if (o.line) {
        let l = o.line; if (c && Math.hypot(l[0][0] - c.x, l[0][1] - c.y) > Math.hypot(l[6][0] - c.x, l[6][1] - c.y)) l = l.slice().reverse();
        r.x = (l[0][0] + l[6][0]) / 2 / PPM; r.y = (l[0][1] + l[6][1]) / 2 / PPM; r.rot = Math.atan2(l[6][1] - l[0][1], l[6][0] - l[0][0]);
        const co = Math.cos(r.rot), s = Math.sin(r.rot); r.line = l.map(p => { const x = p[0] / PPM - r.x, y = p[1] / PPM - r.y; return [x * co + y * s, -x * s + y * co]; });
      } else {
        // rot = Laufrichtung. Die Nummer steht auf der Anlaufseite.
        r.x = o.x / PPM; r.y = o.y / PPM; let a = RUN_ALONG[o.type] ? o.a : o.a + Math.PI / 2;
        if (c && Math.cos(a) * (c.x - o.x) + Math.sin(a) * (c.y - o.y) > 0) a += Math.PI; r.rot = a;
      }
      res.push(r);
    }
    // Nummern ohne erkanntes Gerät: Zwischen zwei Hürden liegen immer ein paar Meter. Stehen mehrere Nummern dicht beieinander,
    // gehören sie zu einer Hürde, die mehrfach gesprungen wird. Direkt aufeinanderfolgende Nummern können nicht dieselbe Hürde sein.
    let grp = open.map(c => [c]);
    for (;;) {
      let best = null;
      for (let i = 0; i < grp.length; i++) for (let j = i + 1; j < grp.length; j++) {
        let far = 0, next = false; for (const a of grp[i]) for (const b of grp[j]) { far = Math.max(far, Math.hypot(a.x - b.x, a.y - b.y) / PPM); if (Math.abs(a.n - b.n) === 1) next = true; }
        if (!next && far < 2.6 && (!best || far < best.far)) best = { far, i, j };
      }
      if (!best) break; grp[best.i].push(...grp[best.j]); grp.splice(best.j, 1);
    }
    for (const g of grp) {
      g.sort((a, b) => a.n - b.n); const x = g.reduce((t, c) => t + c.x, 0) / g.length, y = g.reduce((t, c) => t + c.y, 0) / g.length;
      res.push({ type: 'huerde', nums: g.map(c => c.n), x: x / PPM, y: y / PPM, rot: g.length > 1 ? Math.atan2(y - g[0].y, x - g[0].x) : 0, check: true, unknown: true });
    }
    res.sort((a, b) => (a.nums[0] || 99) - (b.nums[0] || 99));
    return { obs: res, circles: cs.map(c => ({ n: c.n, x: c.x / PPM, y: c.y / PPM, fit: c.fit, sure: c.sure })) };
  }

  // Sucht alle Geräte. soft: Karte mit angehobenem Kontrast für blasse Pläne
  function devices(img, m, cs, soft, first = []) {
    const taken = new Uint8Array(m.w * m.h), map = soft || m;
    for (const c of cs) { const R = Math.ceil(c.r * (c.sq ? 1.3 : 1) + (soft ? 3 : 1)); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (c.sq ? Math.max(Math.abs(x), Math.abs(y)) <= c.r + (soft ? 3 : 1) : x * x + y * y <= R * R) { const X = c.x + x, Y = c.y + y; if (X >= 0 && Y >= 0 && X < m.w && Y < m.h) taken[Y * m.w + X] = 2; } }
    let obs = [];
    const gap = (c, o) => { if (o.line) return Math.min(...o.line.map(p => Math.hypot(p[0] - c.x, p[1] - c.y))) / PPM; const co = Math.cos(o.a), s = Math.sin(o.a), u = clamp((c.x - o.x) * co + (c.y - o.y) * s, -o.L / 2 * PPM, o.L / 2 * PPM); return Math.hypot(o.x + u * co - c.x, o.y + u * s - c.y) / PPM; };
    // Im angehobenen Bild sind auch Flächen dunkel: die Mitte der Wippenenden zählt dort nicht als Fehler
    const lift = sh => ({ ...sh, hid: PALE.hid, min: { steg: .78, wand: .78, slalom: .87, weit: .7 }[sh.type] || .8, n: sh.type === 'wippe' ? sh.n.filter(([u]) => Math.abs(u) < 1 || Math.abs(u) > 1.9).concat(quad([1.2, 1.6], [.37])) : sh.n });
    const near = o => cs.some(c => gap(c, o) < 1.8);     // im angehobenen Bild zählen nur Geräte mit einer Nummer daneben
    // Hürden haben an beiden Enden dickere Ausleger, ein Stück Laufweg nicht
    const thick = (o, u) => { const c = Math.cos(o.a), s = Math.sin(o.a); let a = 9, b = -9; for (let v = -5; v <= 5; v++) { const x = o.x + u * PPM * c - v * s, y = o.y + u * PPM * s + v * c; if (px(m, m.dark, x, y) > .35 || px(m, m.min, x, y) < 200) { a = Math.min(a, v); b = Math.max(b, v); } } return b < a ? 0 : b - a + 1; };
    const med = v => v.sort((x, y) => x - y)[v.length >> 1];
    // Mauer: Türme doppelt so dick wie die Ausleger einer Hürde und nach außen kürzer
    const wall = o => [1, -1].every(g => med([.68, .72, .76, .8].map(u => thick(o, g * u))) >= 7 && thick(o, g * .99) < 4);
    const side = o => { const f = g => med([.68, .76, .82, .88, .94].map(u => thick(o, g * u))), k = med([-.45, -.35, -.25, .25, .35, .45].map(u => thick(o, u))), a = f(1), b = f(-1); return Math.min(a, b) < 3 ? 0 : Math.min(a, b) - k; };
    const jump = SHAPES.find(q => q.type === 'huerde');
    // Im angehobenen Bild zuerst die klaren Hürden: Laufwege und Nummern daneben dürfen dort kein anderes Gerät vortäuschen
    const clear = soft ? findShape(soft, { ...jump, min: PALE.jump }, taken, o => near(o) && side(o) >= 1) : [];
    const beats = o => !clear.some(h => { const dx = (h.x - o.x) / PPM, dy = (h.y - o.y) / PPM, c = Math.cos(o.a), t = Math.sin(o.a); return h.s > o.s - PALE.lead && Math.abs(dx * c + dy * t) < o.L / 2 + .3 && Math.abs(dy * c - dx * t) < o.W / 2 + .5; });
    const bands = first.filter(o => o.line), onBand = o => bands.some(b => [-.35, 0, .35].every(k => { const x = o.x + Math.cos(o.a) * k * o.L * PPM, y = o.y + Math.sin(o.a) * k * o.L * PPM; let d = 9; for (let i = 1; i < 7; i++) for (let t = 0; t <= 1; t += .1) d = Math.min(d, Math.hypot(b.line[i - 1][0] * (1 - t) + b.line[i][0] * t - x, b.line[i - 1][1] * (1 - t) + b.line[i][1] * t - y) / PPM); return d < .35; }));
    const fits = o => near(o) && beats(o) && !onBand(o);
    // Lange Geräte, die schon ohne Anheben sicher erkannt wurden, bleiben
    for (const o of first) if (RUN_ALONG[o.type] && o.s >= .82) { obs.push(o); paint(m, o, taken, .04); }
    // Erst die großen Geräte, dann Weitsprung; Mauer, Reifen und Hürde treten gegeneinander an
    const small = ['mauer', 'reifen', 'huerde'];
    for (const sh of SHAPES) if (!small.includes(sh.type)) for (const o of findShape(map, soft ? lift(sh) : sh, taken, soft && fits)) { obs.push(o); paint(m, o, taken, sh.type === 'weit' ? .3 : .04); }
    obs = obs.concat(tunnels(m, obs.filter(o => o.type === 'steg' || o.type === 'wand' || o.type === 'wippe'), cs));
    for (const o of obs) if (o.line) for (let i = 1; i < o.line.length; i++) {     // Fläche der Tunnel sperren
      const [x0, y0] = o.line[i - 1], [x1, y1] = o.line[i], L = Math.hypot(x1 - x0, y1 - y0);
      paint(m, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, a: Math.atan2(y1 - y0, x1 - x0), L: L / PPM, W: .66 }, taken, .08);
    }
    const wings = o => { const f = g => med([.66, .74, .8, .86, .94].map(u => thick(o, g * u))), k = med([-.45, -.35, -.25, .25, .35, .45].map(u => thick(o, u))); const g = Math.min(f(1), f(-1)); return g < 3 ? 0 : g - k; };
    // Alle Hürden eines Plans sind in derselben Farbe gezeichnet: wer deutlich dünnere oder andersfarbige Ausleger hat, ist ein Stück Laufweg
    const tint = o => { const l = [], c = Math.cos(o.a), s = Math.sin(o.a); for (const g of [1, -1]) for (const u of [.68, .74, .8, .86, .92]) for (let v = -3; v <= 3; v++) { const x = Math.round(o.x + g * u * PPM * c - v * s), y = Math.round(o.y + g * u * PPM * s + v * c), i = (y * m.w + x) * 4; if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue; l.push([m.gray[i / 4], i]); } l.sort((a, b) => a[0] - b[0]); const q = l.slice(0, 12); return [0, 1, 2].map(k => q.reduce((t, e) => t + img.data[e[1] + k], 0) / (q.length || 1)); };   // Farbe der dunkelsten Punkte
    let ref = null; const like = o => !ref || (o.wing >= ref.w * .5 && Math.max(...tint(o).map((q, k) => Math.abs(q - ref.t[k]))) <= 70);
    const find = () => findShape(m, jump, taken, o => (o.wing = wings(o)) >= 1 && like(o)).sort((a, b) => b.s - a.s);
    let hs = find();
    if (hs.length > 4) {
      const best = hs.slice(0, Math.max(4, Math.ceil(hs.length * .5))), T = best.map(tint); ref = { w: med(best.map(o => o.wing)), t: [0, 1, 2].map(k => med(T.map(t => t[k]))) };
      if (!hs.every(like)) hs = find();
    }
    const duel = SHAPES.filter(q => q.type === 'mauer' || q.type === 'reifen').flatMap(sh => findShape(map, soft ? lift(sh) : sh, taken, soft && (o => fits(o) && (sh.type !== 'mauer' || wall(o))))).concat(hs).map(o => ({ ...o, rel: o.s - (o.type === 'huerde' ? 0 : .02) })).sort((a, b) => b.rel - a.rel);
    const got = []; for (const o of duel) if (!got.some(g => Math.hypot(g.x - o.x, g.y - o.y) < 1.0 * PPM)) got.push(o);
    obs.push(...got);

    // Stehen mehrere Nummern ohne Gerät da, sind die Hürden vermutlich blass gezeichnet: dort noch einmal genauer hinsehen
    const lone = () => cs.filter(c => !obs.some(o => gap(c, o) < 1.3));
    let alone = lone();
    if (alone.length > 2) {
      const m2 = soft || pale(img, m), free = o => obs.every(q => q.line ? gap(o, q) > .5 : Math.hypot(q.x - o.x, q.y - o.y) > 1.2 * PPM);
      const weak = findShape(m2, { ...jump, min: PALE.min }, taken, o => alone.some(c => gap(c, o) < 1.6) && free(o) && (o.wing = side(o)) >= 1).sort((a, b) => b.s - a.s);
      // wieder gilt: alle Hürden eines Plans haben dieselbe Farbe
      const best = weak.slice(0, Math.max(3, Math.ceil(weak.length * .5))), T = best.map(tint), t = T.length && [0, 1, 2].map(k => med(T.map(q => q[k])));
      const add = []; for (const o of weak) if (Math.max(...tint(o).map((q, k) => Math.abs(q - t[k]))) <= 40 && !add.some(q => Math.hypot(q.x - o.x, q.y - o.y) < 1.2 * PPM)) add.push({ ...o, pale: true });
      obs.push(...add);
    }

    return { obs, alone: lone().length, weak: obs.some(o => o.pale) };
  }

  root.Detect = { PPM, warp, homography, findFrame, contentBox, guessSize, detect, hungarian };
})(typeof window !== 'undefined' ? window : self);
