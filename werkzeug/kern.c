/* Rechenkern für das Lesen von Fotos. Dieselben Schleifen wie in rallyfoto.js und digits.js, nur mehrere Zahlen auf einmal.
 * Bauen: sh werkzeug/kern.sh (braucht clang mit wasm-ld), schreibt js/kern.js neu. */
#include <wasm_simd128.h>
#define X(n) __attribute__((export_name(#n)))
extern unsigned char __heap_base;
X(base) int base(void) { return (int)&__heap_base; }
static double out[4];
X(res) double *res(void) { return out; }

static inline v128_t two(const float *p) { return wasm_f64x2_promote_low_f32x4(wasm_v128_load64_zero(p)); }

/* Summe aus Bild mal Muster, b: Bild mit n Punkten je Zeile, t: Muster w mal h */
X(dot) double dot(const float *b, int n, const float *t, int w, int h) {
  v128_t s0 = wasm_f64x2_splat(0), s1 = s0, s2 = s0, s3 = s0; double r = 0;
  for (int j = 0; j < h; j++, b += n, t += w) {
    int i = 0; for (; i + 8 <= w; i += 8) {
      s0 = wasm_f64x2_add(s0, wasm_f64x2_mul(two(b + i), two(t + i))); s1 = wasm_f64x2_add(s1, wasm_f64x2_mul(two(b + i + 2), two(t + i + 2)));
      s2 = wasm_f64x2_add(s2, wasm_f64x2_mul(two(b + i + 4), two(t + i + 4))); s3 = wasm_f64x2_add(s3, wasm_f64x2_mul(two(b + i + 6), two(t + i + 6)));
    }
    for (; i < w; i++) r += (double)b[i] * t[i];
  }
  s0 = wasm_f64x2_add(wasm_f64x2_add(s0, s1), wasm_f64x2_add(s2, s3)); return r + wasm_f64x2_extract_lane(s0, 0) + wasm_f64x2_extract_lane(s0, 1);
}

/* Muster aus n Punkten (erst alle x, dann alle y, dann die Werte) gedreht aufs Bild legen: Summen in out.
 * Dasselbe Muster wird meist an vielen Stellen in derselben Drehung gebraucht. Deshalb liegen die gedrehten Punkte in Fächern bereit, als ganze Zahlen mit 16 Stellen hinter dem Komma */
#define FACH 256
#define VIEL 1600
static struct { const double *A; int gen; double c, s; } key[FACH]; static int turn[FACH][VIEL * 2] __attribute__((aligned(16)));
X(seek) void seek(const float *map, int W, int H, const double *A, int n, int in, double c, double s, double x, double y, int gen) {
  const double *U = A, *V = A + n, *T = V + n; double q = 0, m = 0, e = 0; int k = 0;
  if (in && n <= VIEL) {
    union { double d; unsigned long long u; } a = { c }, b = { s }; unsigned long long z = (a.u * 0x9E3779B97F4A7C15ull) ^ (b.u * 0xC2B2AE3D27D4EB4Full) ^ ((unsigned long long)(unsigned)A * 0x165667B19E3779F9ull); int f = z >> 56, *D = turn[f], *E = D + n;
    if (key[f].A != A || key[f].gen != gen || key[f].c != c || key[f].s != s) { key[f].A = A; key[f].gen = gen; key[f].c = c; key[f].s = s; for (int k = 0; k < n; k++) { D[k] = __builtin_nearbyint((U[k] * c - V[k] * s) * 65536); E[k] = __builtin_nearbyint((U[k] * s + V[k] * c) * 65536); } }
    v128_t X0 = wasm_i32x4_splat((int)__builtin_nearbyint(x * 65536)), Y0 = wasm_i32x4_splat((int)__builtin_nearbyint(y * 65536)), Q = wasm_f64x2_splat(0), M = Q, S = Q, w = wasm_i32x4_splat(W), lo = wasm_i32x4_splat(0xffff), two2 = wasm_i32x4_splat(2), four = wasm_i32x4_splat(4);
    for (; k + 4 <= n; k += 4) {
      v128_t X = wasm_i32x4_add(X0, wasm_v128_load(D + k)), Y = wasm_i32x4_add(Y0, wasm_v128_load(E + k)), g; const char *B = (const char *)map;
      // Liegt ein Punkt genau auf der Grenze zwischen zwei Bildpunkten, entscheidet die genaue Rechnung
      v128_t near = wasm_v128_or(wasm_i32x4_lt(wasm_v128_and(wasm_i32x4_add(X, two2), lo), four), wasm_i32x4_lt(wasm_v128_and(wasm_i32x4_add(Y, two2), lo), four));
      if (wasm_v128_any_true(near)) { float r[4]; for (int l = 0; l < 4; l++) r[l] = map[(int)(y + U[k + l] * s + V[k + l] * c) * W + (int)(x + U[k + l] * c - V[k + l] * s)]; g = wasm_v128_load(r); }
      else {
        v128_t o = wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_mul(wasm_i32x4_shr(Y, 16), w), wasm_i32x4_shr(X, 16)), 2); unsigned long long l = wasm_i64x2_extract_lane(o, 0), h = wasm_i64x2_extract_lane(o, 1);
        g = wasm_v128_load32_zero(B + (unsigned)l); g = wasm_v128_load32_lane(B + (unsigned)(l >> 32), g, 1); g = wasm_v128_load32_lane(B + (unsigned)h, g, 2); g = wasm_v128_load32_lane(B + (unsigned)(h >> 32), g, 3);
      }
      v128_t a = wasm_f64x2_promote_low_f32x4(g), b = wasm_f64x2_promote_low_f32x4(wasm_i32x4_shuffle(g, g, 2, 3, 2, 3));
      Q = wasm_f64x2_add(wasm_f64x2_add(Q, wasm_f64x2_mul(wasm_v128_load(T + k), a)), wasm_f64x2_mul(wasm_v128_load(T + k + 2), b)); M = wasm_f64x2_add(wasm_f64x2_add(M, a), b); S = wasm_f64x2_add(wasm_f64x2_add(S, wasm_f64x2_mul(a, a)), wasm_f64x2_mul(b, b));
    }
    q = wasm_f64x2_extract_lane(Q, 0) + wasm_f64x2_extract_lane(Q, 1); m = wasm_f64x2_extract_lane(M, 0) + wasm_f64x2_extract_lane(M, 1); e = wasm_f64x2_extract_lane(S, 0) + wasm_f64x2_extract_lane(S, 1);
  }
  for (; k < n; k++) { int i = __builtin_wasm_trunc_saturate_s_i32_f64(x + U[k] * c - V[k] * s), j = __builtin_wasm_trunc_saturate_s_i32_f64(y + U[k] * s + V[k] * c); if (i < 0 || j < 0 || i >= W || j >= H) continue; double g = map[j * W + i]; q += T[k] * g; m += g; e += g * g; }
  out[0] = q; out[1] = m; out[2] = e;
}

/* Liniensuche: n Punkte (x, y) stimmen für alle Geraden durch sie. v: a Richtungen mal b Abstände, S: Kosinus und Sinus je Richtung */
X(vote) void vote(unsigned short *v, int a, int b, int R, const double *S, const int *p, int n, int s) { for (int k = 0; k < a; k++, v += b) { double c = S[2 * k], d = S[2 * k + 1]; for (int i = 0; i < n; i++) v[(int)__builtin_floor(p[2 * i] * c + p[2 * i + 1] * d + .5) + R] += s; } }
/* erste Stelle mit dem größten Wert, der Wert selbst nach out */
X(top) int top(const unsigned short *v, int n) { v128_t m = wasm_i16x8_splat(0); int i = 0, b = 0; for (; i + 8 <= n; i += 8) m = wasm_u16x8_max(m, wasm_v128_load(v + i)); unsigned short r[8]; wasm_v128_store(r, m); for (int k = 0; k < 8; k++) if (r[k] > b) b = r[k]; for (; i < n; i++) if (v[i] > b) b = v[i]; out[0] = b; if (!b) return 0; i = 0; while (v[i] != b) i++; return i; }

/* Ziffernleser, zwei verdeckte Schichten: w enthält a, b, c, d, e, f hintereinander, gx/gy das Raster. Ergebnis (vor dem Umrechnen in Anteile) in z */
X(net) void net(const float *map, int W, int H, const double *g, int N, const float *w, int H1, int H2, int K, double x, double y, double co, double si, float *z) {
  static float v[512]; static double V[512]; _Alignas(16) static float h1[128], h2[128];
  const double *gx = g, *gy = g + N; const float *a = w, *b = a + N * H1, *c = b + H1, *d = c + H1 * H2, *e = d + H2, *f = e + H2 * K; double mu = 0, sd = 225;
  for (int k = 0; k < N; k++) { double X = x + gx[k] * co - gy[k] * si, Y = y + gx[k] * si + gy[k] * co, fi = __builtin_floor(X), fj = __builtin_floor(Y), q = 0; int i = __builtin_wasm_trunc_saturate_s_i32_f64(fi), j = __builtin_wasm_trunc_saturate_s_i32_f64(fj); if (i >= 0 && j >= 0 && i < W - 1 && j < H - 1) { double s = X - i, t = Y - j; const float *o = map + j * W + i; q = (o[0] * (1 - s) + o[1] * s) * (1 - t) + (o[W] * (1 - s) + o[W + 1] * s) * t; } v[k] = q; mu += q; }
  mu /= N; for (int k = 0; k < N; k++) { V[k] = v[k] - mu; sd += V[k] * V[k] / N; } sd = __builtin_sqrt(sd);
  for (int j = 0; j < H1; j++) h1[j] = b[j]; for (int j = 0; j < H2; j++) h2[j] = d[j]; for (int j = 0; j < K; j++) z[j] = f[j];
  for (int k = 0; k + 1 < N; k += 2, a += 2 * H1) { v128_t p = wasm_f32x4_splat((float)(V[k] / sd)), q = wasm_f32x4_splat((float)(V[k + 1] / sd)); for (int j = 0; j < H1; j += 4) wasm_v128_store(h1 + j, wasm_f32x4_add(wasm_f32x4_add(wasm_v128_load(h1 + j), wasm_f32x4_mul(p, wasm_v128_load(a + j))), wasm_f32x4_mul(q, wasm_v128_load(a + H1 + j)))); }
  if (N & 1) { v128_t p = wasm_f32x4_splat((float)(V[N - 1] / sd)); for (int j = 0; j < H1; j += 4) wasm_v128_store(h1 + j, wasm_f32x4_add(wasm_v128_load(h1 + j), wasm_f32x4_mul(p, wasm_v128_load(a + j)))); }
  for (int j = 0; j < H1; j++) if (h1[j] > 0) { v128_t p = wasm_f32x4_splat(h1[j]); const float *q = c + j * H2; for (int k = 0; k < H2; k += 4) wasm_v128_store(h2 + k, wasm_f32x4_add(wasm_v128_load(h2 + k), wasm_f32x4_mul(p, wasm_v128_load(q + k)))); }
  for (int j = 0; j < H2; j++) if (h2[j] > 0) for (int k = 0; k < K; k++) z[k] += h2[j] * e[j * K + k];
}

/* Kreise: n Richtungen, je Stelle zählen, wo der Ring dunkler ist als außen. D: 3*n Abstände (Ring, Ring + .6, außen). Treffer als (Stelle, Zahl, Summe) nach o */
X(rings) int rings(const unsigned char *g, int W, int H, const int *D, int n, int need, int *o, int max) {
  int c = 0; const v128_t lim = wasm_i8x16_splat(14), top = wasm_i8x16_splat(90), nd = wasm_i8x16_splat(need);
  for (int y = 13; y < H - 13; y++) for (int x = 13; x < W - 13; x += 16) {
    const unsigned char *p = g + y * W + x; v128_t ok = wasm_i8x16_splat(0), lo = ok, hi = ok; int len = W - 13 - x; if (len > 16) len = 16;
    for (int k = 0; k < n; k++) { v128_t d = wasm_u8x16_sub_sat(wasm_v128_load(p + D[2 * n + k]), wasm_u8x16_min(wasm_v128_load(p + D[k]), wasm_v128_load(p + D[n + k]))), m = wasm_u8x16_gt(d, lim); ok = wasm_i8x16_sub(ok, m); d = wasm_v128_and(m, wasm_u8x16_min(d, top)); lo = wasm_i16x8_add(lo, wasm_u16x8_extend_low_u8x16(d)); hi = wasm_i16x8_add(hi, wasm_u16x8_extend_high_u8x16(d));
      if (k == n - need && !wasm_v128_any_true(ok)) break; }
    int hit = wasm_i8x16_bitmask(wasm_u8x16_ge(ok, nd)); if (!hit) continue; _Alignas(16) unsigned char a[16]; _Alignas(16) unsigned short b[16]; wasm_v128_store(a, ok); wasm_v128_store(b, lo); wasm_v128_store(b + 8, hi);
    for (int i = 0; i < len; i++) if (hit >> i & 1) { if (c >= max) return -1; o[c * 3] = y * W + x + i; o[c * 3 + 1] = a[i]; o[c * 3 + 2] = b[i]; c++; }
  }
  return c;
}
