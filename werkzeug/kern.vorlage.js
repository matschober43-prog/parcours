/* Rechenkern für das Lesen von Fotos (eigener Code, Quelle: werkzeug/kern.c). Diese Datei wird gebaut: werkzeug/kern.sh
 * Kann ein Browser das nicht, bleibt Kern.on false und die Leser rechnen wie bisher in JavaScript. */
(function () {
  'use strict';
  const CODE = '@@KERN@@', CAP = 64 << 20; let E = null, M = null, F = null, D = null, base = 0, top = 0, gen = 1, O = 0;
  const views = () => { F = new Float32Array(M.buffer); D = new Float64Array(M.buffer); };
  // Platz nacheinander vergeben. Ist alles voll, beginnt es von vorn; gen sagt, was noch gültig ist
  function room(bytes) {
    if (top + bytes > CAP) { gen++; top = base; } const need = top + bytes + 64 - M.buffer.byteLength; if (need > 0) { try { M.grow(Math.ceil(Math.max(need, 4 << 20) / 65536)); } catch { Kern.on = false; throw new Error('Speicher für den Rechenkern reicht nicht'); } views(); }
    const p = top; top = (top + bytes + 15) & ~15; return p;
  }
  const floats = a => { if (a.kg !== gen) { const p = room(a.length * 4); F.set(a, p >> 2); a.kp = p; a.kg = gen; } return a.kp; };
  const points = T => { if (T.kg !== gen) { const A = T.A, n = A.length / 3, p = room(n * 24), o = p >> 3; for (let i = 0; i < n; i++) { D[o + i] = A[i * 3]; D[o + n + i] = A[i * 3 + 1]; D[o + 2 * n + i] = A[i * 3 + 2]; } T.kp = p; T.kg = gen; } return T.kp; };
  const fresh = n => { if (top + n > CAP) { gen++; top = base; } };
  const both = (f, a, g, b) => { let p = f(a); const q = g(b); if (a.kg !== gen) p = f(a); return [p, q]; };
  const Kern = window.Kern = {
    on: false,
    ready: () => Kern.go = Kern.go || (async () => { try { const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(CODE), c => c.charCodeAt(0))); E = instance.exports; M = E.memory; base = top = (E.base() + 15) & ~15; O = E.res() >> 3; views(); Kern.on = true; } catch (e) { console.warn('Rechenkern geht hier nicht:', e.message); } })(),
    dot(b, off, n, t, w, h) { let p = b.kp, q = t.kp; if (b.kg !== gen || t.kg !== gen) [p, q] = both(floats, b, floats, t); return E.dot(p + off * 4, n, q, w, h); },
    // wie seek in rallyfoto.js, x und y schon um einen halben Punkt verschoben
    seek(map, W, H, T, z, a, x, y) {
      let p = map.kp, q = T.kp; if (map.kg !== gen || T.kg !== gen) [p, q] = both(floats, map, points, T); const n = T.A.length / 3, r = T.R * z + 1; E.seek(p, W, H, q, n, x - r >= 0 && y - r >= 0 && x + r < W && y + r < H ? 1 : 0, Math.cos(a) * z, Math.sin(a) * z, x, y, gen);
      const m = D[O + 1], e = D[O + 2] - m * m / n; return e < n * 150 ? 0 : D[O] / Math.sqrt(e);
    },
    // Q: Zahlen eines Ziffernlesers aus digits.js
    net(Q, map, W, H, x, y, h, ang) {
      let p = map.kp; if (map.kg !== gen || Q.kg !== gen) { const up = q => { if (q.kg !== gen) { const g = room(q.N * 16 + q.w.length * 4 + q.K * 4 + 48), w = g + q.N * 16, z = (w + q.w.length * 4 + 15) & ~15; D.set(q.GX, g >> 3); D.set(q.GY, (g >> 3) + q.N); F.set(q.w, w >> 2); q.at = [g, w, z]; q.kg = gen; } return 0; }; [p] = both(floats, map, up, Q); }
      const [g, w, z] = Q.at, K = Q.K; E.net(p, W, H, g, Q.N, w, Q.H1, Q.H2, K, x, y, Math.cos(ang) * h, Math.sin(ang) * h, z); const o = F.slice(z >> 2, (z >> 2) + K); let m = -1e9, s = 0; for (let k = 0; k < K; k++) m = Math.max(m, o[k]); for (let k = 0; k < K; k++) s += o[k] = Math.exp(o[k] - m); for (let k = 0; k < K; k++) o[k] /= s; return o;
    },
    // Stimmzettel der Liniensuche: A Richtungen S, Abstände von -R bis R
    lines(A, S, R) { const b = 2 * R + 1; fresh(A * b * 2 + A * 16 + R * R * 4 + 256); const u = room(A * b * 2 + 16), p = room(A * 16); new Uint8Array(M.buffer).fill(0, u, u + A * b * 2); D.set(S.flat(), p >> 3); const mine = gen; return {
      vote(l, s) { const q = room(l.length * 8); if (gen !== mine) throw new Error('Rechenkern übergelaufen'); new Int32Array(M.buffer, q, l.length * 2).set(l.flat()); E.vote(u, A, b, R, p, q, l.length, s); top = q; }, top() { const at = E.top(u, A * b); return [D[O], at]; } }; },
    // Stellen, an denen ein Ring liegen kann: [Stelle, Zahl, Summe, …]
    rings(g, W, H, D3, n, need) { const save = top, max = W * H >> 3, G = (g.length + 31) & ~15, p = room(G + D3.length * 4 + max * 12), d = p + G, o = d + D3.length * 4, I = new Int32Array(M.buffer); new Uint8Array(M.buffer).set(g, p); I.set(D3, d >> 2); const c = E.rings(p, W, H, d, n, need, o, max), r = c < 0 ? null : I.slice(o >> 2, (o >> 2) + c * 3); if (p >= save) top = save; return r; },
  };
})();
