// The land around the bay: where the coast runs, how high the ground is, and everything built on it.
// Pure data (no three.js), so it can be checked in node. far.js turns the result into meshes.
import { mulberry } from '../shared/util.js';
import { WATER_Y } from '../shared/defs.js';

const D2R = Math.PI / 180, { sin, cos, abs, min, max, floor, hypot, PI, round, pow, sqrt } = Math;
export const S = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// ---- noise -----------------------------------------------------------------------------------------
const TAB = (() => { const r = mulberry(9041), t = new Float32Array(65536); for (let i = 0; i < 65536; i++) t[i] = r(); return t; })();
export function vn(x, y) { const i = floor(x), j = floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = (i & 255) << 8, b = ((i + 1) & 255) << 8, c = j & 255, d = (j + 1) & 255; return mix(mix(TAB[a | c], TAB[b | c], f), mix(TAB[a | d], TAB[b | d], f), g); }
export function fbm(x, y, o = 4) { let s = 0, k = 0.5; for (let i = 0; i < o; i++) { s += k * vn(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; k *= 0.5; } return s; }
function ridge(x, y, o = 6) { let s = 0, k = 0.5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - abs(vn(x, y) * 2 - 1); n *= n * w; w = min(1, n * 2.2); s += n * k; const t = x * 1.72 - y * 1.05; y = x * 1.05 + y * 1.72 + 5.3; x = t + 3.1; k *= 0.5; } return s; }

// ---- coast -----------------------------------------------------------------------------------------
// Bay shore as [degrees, radius]; 0 is east (+x), 90 south (+z), 180 west, 270 north. The gap to the north-east is the strait, under the sun.
const BAY = [[-13, 500], [-8, 455], [2, 432], [14, 455], [26, 480], [38, 452], [50, 418], [60, 398], [72, 408], [84, 398], [96, 402], [108, 412], [120, 420], [131, 394], [142, 372], [154, 376], [164, 402], [174, 446], [186, 470], [198, 446], [210, 462], [222, 470], [234, 446], [246, 420], [258, 404], [270, 402], [281, 420], [289, 462], [293, 505]];
const WEST = [[294.5, 590], [292.5, 700], [296.5, 850], [295.5, 1010], [301, 1260], [299, 1520], [304, 1950], [303, 2500], [307, 3900]], EAST = [[-24, 3900], [-20, 2500], [-23, 1950], [-17, 1520], [-19.5, 1230], [-13.5, 930], [-17, 720], [-13, 580]];
const pol = (a, r) => [cos(a * D2R) * r, sin(a * D2R) * r];
const isQuay = (a) => (a > 66 && a < 126) || (a > 128 && a < 161) || (a > 238 && a < 287) || (a > 180 && a < 203);
export const COAST = (() => {
  const P = [...EAST.slice(-1), ...BAY, WEST[0]], out = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 1; i + 2 < P.length; i++) { const n = max(2, round((P[i + 1][0] - P[i][0]) * 1.5)); for (let k = 0; k < n; k++) { const t = k / n, a = cr(P[i - 1][0], P[i][0], P[i + 1][0], P[i + 2][0], t); let r = cr(P[i - 1][1], P[i][1], P[i + 1][1], P[i + 2][1], t); if (!isQuay(a)) r += (fbm(a * 0.31 + 40, 3.3) - 0.47) * 46; out.push(pol(a, r)); } }
  const run = (Q, k0) => { for (let i = k0; i + 1 < Q.length; i++) { const a = Q[i], b = Q[i + 1], n = max(4, round(abs(b[1] - a[1]) / 45)); for (let k = 0; k < n; k++) { const t = k / n, r = mix(a[1], b[1], t), q = pol(mix(a[0], b[0], S(0, 1, t)), r), j = 0.045 * r; out.push([q[0] + (vn(r * 0.013, 7) - 0.5) * j, q[1] + (vn(r * 0.013, 31) - 0.5) * j]); } } };
  out.push(pol(293, 505)); run(WEST, 0); out.push(pol(307, 3900), pol(322, 5200)); run(EAST, 0); out.push(pol(-13, 580)); return out;
})();
const SEG = new Float64Array(COAST.length * 4); COAST.forEach((p, i) => { const q = COAST[(i + 1) % COAST.length]; SEG.set([p[0], p[1], q[0] - p[0], q[1] - p[1]], i * 4); });
/** Distance inland from the waterline in metres; negative over water. */
export function inland(x, z) { let m = 1e12, c = false; for (let i = 0; i < SEG.length; i += 4) { const px = x - SEG[i], pz = z - SEG[i + 1], dx = SEG[i + 2], dz = SEG[i + 3], t = min(1, max(0, (px * dx + pz * dz) / (dx * dx + dz * dz))), ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez; if (d < m) m = d; const z0 = SEG[i + 1], z1 = z0 + dz; if ((z0 > z) !== (z1 > z) && x < SEG[i] + dx * (z - z0) / dz) c = !c; } return c ? -sqrt(m) : sqrt(m); }
const deg = (x, z) => { let a = Math.atan2(z, x) / D2R; if (a < -30) a += 360; return a; };
const ring = (T, a) => { if (a <= T[0][0]) return T[0][1]; for (let i = 0; i + 1 < T.length; i++) if (a <= T[i + 1][0]) return mix(T[i][1], T[i + 1][1], S(T[i][0], T[i + 1][0], a)); return T[T.length - 1][1]; };
// hills close to the shore, by direction, and how built-up each direction is
const HILL = [[-30, 95], [-10, 78], [10, 92], [34, 105], [48, 40], [62, 14], [120, 10], [160, 8], [172, 70], [205, 120], [228, 105], [241, 22], [282, 14], [290, 62], [300, 110], [330, 120]];
const TOWN = [[-30, 0], [58, 0], [68, 1], [160, 1], [170, 0], [233, 0], [241, 1], [285, 1], [290, 0], [330, 0]];
export const town = (x, z, d) => ring(TOWN, deg(x, z)) * (1 - S(430, 620, d));
export function height(x, z, d = inland(x, z)) {
  const a = deg(x, z), r = hypot(x, z), u = ring(TOWN, a) * (1 - S(430, 700, d)), quay = isQuay(a) && r < 900;
  let h = quay ? (d < 9 ? -7 : mix(-7, 1.05, S(9, 17, d))) : d < 0 ? max(-9, WATER_Y + d * 0.22) : WATER_Y + 4.4 * S(0, 16, d) + 0.012 * min(d, 60);
  const head = S(278, 293, a) + (1 - S(-13, 4, a)), n = fbm(x / 210 + 3, z / 210 + 8);
  h += ring(HILL, a) * S(8, mix(420, 130, min(1, head)), d) * (0.32 + 1.25 * n) * (1 - 0.92 * u);
  if (d > 60) { const far = S(520, 1900, r) * S(60, 560, d), m = ridge(x / 1150 + 4.2, z / 1150 + 1.7); h += far * (40 + 760 * m * (0.55 + 0.75 * vn(x / 1700 + 9, z / 1700 + 2))); }
  return h;
}

// ---- a mesh under construction ---------------------------------------------------------------------
export class Bag {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.S = []; this.I = []; this.n = 0; }
  v(x, y, z, nx, ny, nz, u, v, c, k, s) { this.P.push(x, y, z); this.N.push(nx * 127, ny * 127, nz * 127, 0); this.U.push(u, v); this.C.push(c[0], c[1], c[2], k); this.S.push(s); return this.n++; }
  quad(a, b, c, d, n, uv, col, k, s = 0) { const i = this.n; [a, b, c, d].forEach((p, j) => this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[j][0], uv[j][1], col, k, s)); this.I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
}
// colours are kept as the square root of linear light in a byte, which holds dark tones well
export const col = (hex) => [16, 8, 0].map((s) => { const c = ((hex >> s) & 255) / 255; return round(sqrt(c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)) * 255); });
export const K = { GLASS: 1, PUNCH: 2, RIBBON: 3, PIER: 4, BALCONY: 5, PLAIN: 7, ROOF: 8, TILE: 9, BOX: 10, SHOP: 11, HOUSE: 12, QUAY: 13, SAIL: 14 };

/** Upright prism on a footprint. Wall coordinates count whole window bays and floors, so corners always end cleanly. */
export function prism(B, pts, y0, y1, o) {
  const n = pts.length, { k = K.PLAIN, c, s = 0, bay = 3.2, fl = 3.6, base = y0, top = 1, twist = 0, smooth = false, seg = 1, cap = true, rc = [140, 136, 130] } = o; let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / n; cz += p[1] / n; }
  const at = (p, t) => { const q = mix(1, top, t), a = twist * t, x = (p[0] - cx) * q, z = (p[1] - cz) * q; return [cx + x * cos(a) - z * sin(a), cz + x * sin(a) + z * cos(a)]; }; let u0 = 0;
  const nrm = (i, t) => { const a = at(pts[(i + n) % n], t), b = at(pts[(i + 1) % n], t), l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, slope = (1 - top) * hypot(pts[0][0] - cx, pts[0][1] - cz) / max(1, y1 - y0);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], L = hypot(b[0] - a[0], b[1] - a[1]), m = max(1, round(L / bay));
    for (let q = 0; q < seg; q++) { const t0 = q / seg, t1 = (q + 1) / seg, h0 = mix(y0, y1, t0), h1 = mix(y0, y1, t1), A = at(a, t0), C = at(b, t0), D = at(b, t1), E = at(a, t1); let n0 = nrm(i, t0), n1 = n0; if (smooth) { const p = nrm(i - 1, t0), r = nrm(i + 1, t0); n1 = [(n0[0] + r[0]) / 2, (n0[1] + r[1]) / 2]; n0 = [(n0[0] + p[0]) / 2, (n0[1] + p[1]) / 2]; } const j = B.n, v0 = (h0 - base) / fl, v1 = (h1 - base) / fl; B.v(A[0], h0, A[1], n0[0], slope, n0[1], u0, v0, c, k, s); B.v(C[0], h0, C[1], n1[0], slope, n1[1], u0 + m, v0, c, k, s); B.v(D[0], h1, D[1], n1[0], slope, n1[1], u0 + m, v1, c, k, s); B.v(E[0], h1, E[1], n0[0], slope, n0[1], u0, v1, c, k, s); B.I.push(j, j + 2, j + 1, j, j + 3, j + 2); } u0 += m; }
  if (cap && top > 0.02) { const j = B.n; for (const p of pts) { const q = at(p, 1); B.v(q[0], y1, q[1], 0, 1, 0, q[0] / 4, q[1] / 4, rc, o.rk || K.ROOF, s); } for (let i = 1; i + 1 < n; i++) B.I.push(j, j + i + 1, j + i); }
}
export const rect = (x, z, w, d, a = 0) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => { const u = i * w / 2, v = j * d / 2; return [x + u * cos(a) - v * sin(a), z + u * sin(a) + v * cos(a)]; });
export const disc = (x, z, r, n = 20, a = 0) => Array.from({ length: n }, (_, i) => [x + cos(a - i / n * 2 * PI) * r, z + sin(a - i / n * 2 * PI) * r]);
const chamfer = (x, z, w, d, a, q) => { const o = []; for (const [i, j, f] of [[1, 1, 0], [1, -1, 1], [-1, -1, 0], [-1, 1, 1]]) { const p = [[i * (w / 2 - q), j * d / 2], [i * w / 2, j * (d / 2 - q)]]; for (const [u, v] of f ? p.reverse() : p) o.push([x + u * cos(a) - v * sin(a), z + u * sin(a) + v * cos(a)]); } return o; };
/** Square beam between two points. */
export function beam(B, a, b, w, h, c, k = K.PLAIN) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = hypot(...d) || 1, f = d.map((v) => v / L), up = abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; let s = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]; const l = hypot(...s); s = s.map((v) => v / l); const t = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]]; const p = (e, i, j) => [e[0] + s[0] * i * w / 2 + t[0] * j * h / 2, e[1] + s[1] * i * w / 2 + t[1] * j * h / 2, e[2] + s[2] * i * w / 2 + t[2] * j * h / 2], uv = [[0, 0], [1, 0], [1, 1], [0, 1]], neg = (v) => v.map((x) => -x); B.quad(p(a, 1, -1), p(b, 1, -1), p(b, 1, 1), p(a, 1, 1), s, uv, c, k); B.quad(p(a, -1, 1), p(b, -1, 1), p(b, -1, -1), p(a, -1, -1), neg(s), uv, c, k); B.quad(p(a, 1, 1), p(b, 1, 1), p(b, -1, 1), p(a, -1, 1), t, uv, c, k); B.quad(p(a, -1, -1), p(b, -1, -1), p(b, 1, -1), p(a, 1, -1), neg(t), uv, c, k); }

// ---- buildings -------------------------------------------------------------------------------------
const STONE = [0xb9ab94, 0x8f8576, 0xc7bfb0, 0x7d7871, 0xd2cabb, 0x6f6d6a, 0xa8947c].map(col), BRICK = [0x7c4a3c, 0x6b4438, 0x8a5c4a, 0x73554a, 0x9a7763].map(col), STEEL = [0x3a4147, 0x565d62, 0x2c3236, 0x767c80, 0xa9adad].map(col), PLASTER = [0xe6dfd0, 0xd9cfba, 0xcfd3d2, 0xe9e4da, 0xc9b79b, 0xb8c0c2].map(col), GREY = col(0x8c8983), DARK = col(0x34373a), WHITE = col(0xe8e6e0);
function rooftop(B, r, x, z, w, d, y, a, c) { // parapet, plant and stair heads
  for (const [i, j, p, q] of [[0, 1, w, 0.5], [0, -1, w, 0.5], [1, 0, 0.5, d], [-1, 0, 0.5, d]]) { const u = i * (w / 2 - 0.25), v = j * (d / 2 - 0.25); prism(B, rect(x + u * cos(a) - v * sin(a), z + u * sin(a) + v * cos(a), p, q, a), y, y + 1.2, { c }); }
  const n = 1 + r.int(0, 2); for (let i = 0; i < n; i++) { const u = r.range(-0.26, 0.26) * w, v = r.range(-0.26, 0.26) * d; prism(B, rect(x + u * cos(a) - v * sin(a), z + u * sin(a) + v * cos(a), r.range(0.14, 0.4) * w, r.range(0.14, 0.4) * d, a), y, y + r.range(2.2, 5.5), { c: r.chance(0.5) ? GREY : c, k: K.PLAIN }); }
}
function tower(B, r, x, z, w, d, y, H, a) {
  const s = r.int(1, 9999) / 10, t = r(), g = y - 5; let kind, c, o; const pod = r.range(9, 20), step = (f) => rect(x, z, w * f, d * f, a);
  if (r.chance(0.72)) prism(B, rect(x, z, w + r.range(3, 9), d + r.range(3, 9), a), g, y + pod, { k: K.SHOP, c: r.pick(STONE), s, bay: 4.5, fl: 4.6, base: y });
  if (t < (H > 95 ? 0.5 : 0.36)) { // glass tower, sometimes with cut corners, often with a set-back crown
    c = r.pick(STEEL); o = { k: K.GLASS, c, s, bay: r.pick([1.5, 1.6, 3]), fl: 3.9, base: y }; const f = r.chance(0.45) ? chamfer(x, z, w, d, a, r.range(3, 7)) : rect(x, z, w, d, a), h1 = H * r.range(0.72, 0.95); prism(B, f, g, y + h1, o); if (r.chance(0.6)) { prism(B, step(0.76), y + h1, y + H, o); rooftop(B, r, x, z, w * 0.76, d * 0.76, y + H, a, c); } else { prism(B, step(0.9), y + h1, y + h1 + 5, { c }); rooftop(B, r, x, z, w * 0.6, d * 0.6, y + h1 + 5, a, c); }
  } else if (t < (H > 95 ? 0.68 : 0.54)) { // stone, stepping back as it climbs
    c = r.pick(STONE); o = { k: K.PIER, c, s, bay: r.range(2.6, 3.4), fl: 3.7, base: y }; let f = 1, h = 0; const N = 3 + r.int(0, 2); for (let i = 0; i < N; i++) { const h2 = H * pow((i + 1) / N, 0.72); prism(B, step(f), i ? y + h : g, y + h2, o); h = h2; f *= r.range(0.7, 0.86); } prism(B, step(f * 0.8), y + H, y + H * 1.07, { c, k: K.PLAIN }); prism(B, step(f * 0.5), y + H * 1.07, y + H * 1.17, { c: r.pick([col(0x4f7a6c), DARK, c]), top: 0.05, cap: false }); if (H > 110) beam(B, [x, y + H * 1.14, z], [x, y + H * 1.32, z], 0.9, 0.9, STEEL[3]);
  } else if (t < 0.76) { // flats with balconies
    c = r.pick(PLASTER); o = { k: K.BALCONY, c, s, bay: r.range(3.4, 4.6), fl: 3.1, base: y }; prism(B, step(1), g, y + H, o); rooftop(B, r, x, z, w, d, y + H, a, c);
  } else if (t < 0.86) { c = r.pick(r.chance(0.6) ? STEEL : STONE); o = { k: K.RIBBON, c, s, bay: 1.8, fl: 3.8, base: y }; prism(B, step(1), g, y + H * 0.96, o); prism(B, step(0.97), y + H * 0.96, y + H, { c: DARK }); rooftop(B, r, x, z, w * 0.95, d * 0.95, y + H, a, c);
  } else if (t < 0.92) { const R = min(w, d) * 0.54; c = r.pick(STEEL); prism(B, disc(x, z, R, 26, a), g, y + H, { k: K.GLASS, c, s, bay: 1.6, fl: 3.8, base: y, smooth: true }); prism(B, disc(x, z, R * 0.8, 20), y + H, y + H + 6, { c }); }
  else { c = r.pick(STONE); prism(B, step(1), g, y + H, { k: K.PUNCH, c, s, bay: r.range(2.8, 3.6), fl: 3.6, base: y }); rooftop(B, r, x, z, w, d, y + H, a, c); }
}
function midrise(B, r, x, z, w, d, y, H, a) {
  const t = r(), s = r.int(1, 9999) / 10, c = r.pick(t < 0.4 ? BRICK : t < 0.75 ? STONE : PLASTER), k = r.pick([K.PUNCH, K.PUNCH, K.RIBBON, K.BALCONY, K.PIER]); prism(B, rect(x, z, w, d, a), y - 5, y + 4.4, { k: K.SHOP, c, s, bay: 4.4, fl: 4.4, base: y, cap: false }); prism(B, rect(x, z, w, d, a), y + 4.4, y + H, { k, c, s, bay: r.range(2.6, 3.6), fl: 3.3, base: y + 4.4 });
  prism(B, rect(x, z, w + 0.9, d + 0.9, a), y + H - 0.8, y + H + 0.5, { c }); rooftop(B, r, x, z, w - 1, d - 1, y + H + 0.4, a, c);
}
function house(B, r, x, z, y, a) { // two storeys and a pitched roof
  const w = r.range(9, 14), d = r.range(8, 11), h = r.range(5, 8.4), c = r.pick(PLASTER), s = r.int(1, 9999) / 10, R = r.pick([0xa4553a, 0x9a4c34, 0x6a5a50, 0x57595c, 0xb0684a]), rc = col(R), k = r.range(2, 3.6), P = rect(x, z, w, d, a), e = 0.7, O = rect(x, z, w + e * 2, d + e * 2, a); prism(B, P, y - 6, y + h, { k: K.HOUSE, c, s, bay: 3, fl: 3, base: y, cap: false });
  const m = (p, q) => [(p[0] + q[0]) / 2, y + h + k, (p[1] + q[1]) / 2], g1 = m(O[0], O[3]), g2 = m(O[1], O[2]), up = (p) => [p[0], y + h - 0.2, p[1]], l = hypot(k, d / 2), n1 = [cos(a) * 0, 0, 0]; const sn = [-sin(a), 0, cos(a)], nn = (q) => [sn[0] * q * k / l, d / 2 / l, sn[2] * q * k / l]; void n1;
  // the ridge runs along the long side (local x)
  const A = up(O[0]), D = up(O[1]), C = up(O[2]), E = up(O[3]), r1 = [(A[0] + D[0]) / 2, y + h + k, (A[2] + D[2]) / 2], r2 = [(E[0] + C[0]) / 2, y + h + k, (E[2] + C[2]) / 2]; void g1; void g2; B.quad(E, A, r1, r2, nn(1), [[0, 0], [w, 0], [w, l], [0, l]], rc, K.TILE, s); B.quad(D, C, r2, r1, nn(-1), [[0, 0], [w, 0], [w, l], [0, l]], rc, K.TILE, s);
  const ex = [cos(a), 0, sin(a)]; B.quad(A, D, r1, r1, ex, [[0, 0], [1, 0], [1, 1], [1, 1]], c, K.PLAIN, s); B.quad(C, E, r2, r2, ex.map((v) => -v), [[0, 0], [1, 0], [1, 1], [1, 1]], c, K.PLAIN, s);
}

/** Everything on the far shores. bags: one mesh per slice of the compass. */
export function build() {
  const W = 12, bags = Array.from({ length: W }, () => new Bag()), bag = (x, z) => bags[floor(((Math.atan2(z, x) / (2 * PI)) + 1) * W) % W], r = mulberry(4417), trees = [], lamps = [];
  const plant = (x, z, y, s, k = 0) => trees.push(x, y, z, s, k === 3 ? 3 : r.int(0, 2), r()), ok = (x, z, m, lo = 26) => { for (const [i, j] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]]) if (inland(x + i, z + j) < lo) return false; return true; };
  // --- cities: street grids turned to face the water ---
  const cities = [
    { a: [240, 287], c: [-20, -560], rot: 0.05, core: [[-95, -545, 1.0], [70, -610, 0.85]], tall: 235, R: 560 }, // north: the big skyline
    { a: [69, 125], c: [0, 560], rot: -0.08, core: [[60, 560, 0.62], [-130, 600, 0.5]], tall: 165, R: 520 }, // south
    { a: [178, 206], c: [-580, 40], rot: 0.1, core: [[-560, 30, 0.34]], tall: 120, R: 330 }, // west: condos under the hills
  ];
  for (const C of cities) for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
    const px = i * 70, pz = j * 60, x = C.c[0] + px * cos(C.rot) - pz * sin(C.rot), z = C.c[1] + px * sin(C.rot) + pz * cos(C.rot), a = deg(x, z); if (a < C.a[0] || a > C.a[1] || hypot(px, pz) > C.R || !ok(x, z, 30)) continue;
    const d = inland(x, z), y = height(x, z, d), B = bag(x, z); if (d > 520 || y > 60) continue; let q = 0; for (const [cx, cz, k] of C.core) q = max(q, k * Math.exp(-pow(hypot(x - cx, z - cz) / 175, 2))); const front = d < 75, loc = (u, v) => [x + u * cos(C.rot) - v * sin(C.rot), z + u * sin(C.rot) + v * cos(C.rot)], gy = (p) => height(p[0], p[1]);
    if (r.chance(front ? 0.16 : 0.07)) { for (let n = 0; n < 16; n++) { const p = loc(r.range(-26, 26), r.range(-21, 21)); plant(p[0], p[1], gy(p), r.range(0.8, 1.25)); } continue; } // a square with trees
    const H = (q * C.tall * r.range(0.62, 1.12) + r.range(14, 34)) * (front ? 0.62 : 1);
    if (H > 62) { if (r.chance(0.5)) { const sd = r.pick([-1, 1]), p = loc(sd * 9, 0), p2 = loc(sd * -21, r.range(-6, 6)); tower(B, r, p[0], p[1], r.range(28, 35), r.range(28, 40), y, H, C.rot); midrise(B, r, p2[0], p2[1], r.range(15, 19), r.range(30, 42), y, r.range(20, 58), C.rot); } else { const p = loc(-15, 0), p2 = loc(16, 0); tower(B, r, p[0], p[1], r.range(21, 25), r.range(26, 36), y, H, C.rot); tower(B, r, p2[0], p2[1], r.range(20, 25), r.range(24, 36), y, H * r.range(0.45, 0.9), C.rot); } }
    else for (const [u, v, w, dd] of r.chance(0.5) ? [[-19, -13, 18, 22], [0.5, -13, 17, 22], [20, -13, 18, 22], [-14, 13, 26, 21], [15, 13, 26, 21]] : [[-15, -13, 26, 21], [15, -12, 26, 23], [-19, 13, 17, 21], [0, 13, 17, 21], [19, 13, 17, 21]]) { if (r.chance(0.07)) continue; const p = loc(u, v); midrise(B, r, p[0], p[1], w * r.range(0.88, 0.99), dd * r.range(0.86, 0.98), gy(p), min(58, H * r.range(0.55, 1.15)), C.rot); }
    for (let n = -3; n <= 3; n++) for (const v of [-28.5, 28.5]) if (r.chance(0.5)) { const p = loc(n * 10 + r.range(-2, 2), v); plant(p[0], p[1], gy(p), r.range(0.55, 0.85)); }
  }
  // --- landmarks ---
  { const [x, z] = [-20, -505], y = 1, B = bag(x, z); prism(B, chamfer(x, z, 44, 44, 0.05, 10), y - 4, y + 262, { k: K.GLASS, c: col(0x6f8590), s: 31.5, bay: 1.5, fl: 4, base: y, top: 0.52, twist: 1.15, seg: 42 }); prism(B, chamfer(x, z, 22, 22, 1.2, 5), y + 262, y + 272, { c: STEEL[2] }); beam(B, [x, y + 270, z], [x, y + 318, z], 1.3, 1.3, STEEL[3]); }
  { const [x, z] = [-190, -505], y = 1, B = bag(x, z), c = col(0xb9b8b2); prism(B, disc(x, z, 13, 22), y - 4, y + 14, { k: K.SHOP, c, smooth: true, bay: 4, fl: 4.6 }); prism(B, disc(x, z, 7.4, 18), y, y + 172, { c, smooth: true, top: 0.45, seg: 4 }); prism(B, disc(x, z, 11, 26), y + 158, y + 166, { c, smooth: true, top: 1.6, cap: false }); prism(B, disc(x, z, 17.6, 28), y + 166, y + 176, { k: K.GLASS, c: DARK, smooth: true, bay: 2, fl: 5 }); prism(B, disc(x, z, 18.2, 28), y + 176, y + 181, { c, smooth: true, top: 0.45 }); prism(B, disc(x, z, 2.6, 10), y + 181, y + 222, { c, smooth: true, top: 0.6 }); beam(B, [x, y + 222, z], [x, y + 262, z], 1.1, 1.1, col(0xb4442f)); }
  { const [x, z] = [205, -590], y = height(205, -590), B = bag(x, z); prism(B, rect(x, z, 48, 48, 0.05), y - 5, y + 232, { k: K.PUNCH, c: WHITE, s: 12.1, bay: 2.4, fl: 3.7, base: y, top: 0.1, seg: 6 }); prism(B, rect(x, z, 4.8, 4.8, 0.05), y + 232, y + 262, { c: STEEL[4], top: 0.05, cap: false }); }
  // --- quays: a stone wall, a tree-lined walk, railings ---
  { let run = 0; for (let i = 0; i < COAST.length; i++) { const p = COAST[i], q = COAST[(i + 1) % COAST.length], am = deg((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); if (!isQuay(am) || hypot(...p) > 900) continue; const n = (e) => { const f = COAST[(i + e + COAST.length) % COAST.length], g = COAST[(i + e + 1) % COAST.length], b = COAST[(i + e - 1 + COAST.length) % COAST.length], dx = g[0] - b[0], dz = g[1] - b[1], l = hypot(dx, dz); return [-dz / l, dx / l]; }; let n0 = n(0), n1 = n(1); if (n0[0] * p[0] + n0[1] * p[1] < 0) { n0 = n0.map((v) => -v); n1 = n1.map((v) => -v); }
    const B = bag(p[0], p[1]), y = 1.25, L = hypot(q[0] - p[0], q[1] - p[1]), w = 26, a = [p[0], y, p[1]], b = [q[0], y, q[1]], ai = [p[0] + n0[0] * w, y, p[1] + n0[1] * w], bi = [q[0] + n1[0] * w, y, q[1] + n1[1] * w], st = col(0xa39a8b); B.quad([p[0], -8, p[1]], [q[0], -8, q[1]], b, a, [-n0[0], 0, -n0[1]], [[run, -9], [run + L, -9], [run + L, 0], [run, 0]], st, K.QUAY); B.quad(a, b, bi, ai, [0, 1, 0], [[run, 0], [run + L, 0], [run + L, w], [run, w]], col(0xb0a795), K.QUAY); const off = (e, m, k) => [e[0] + k[0] * m, y + 1.05, e[1] + k[1] * m]; beam(B, off(p, 0.5, n0), off(q, 0.5, n1), 0.14, 0.14, DARK); beam(B, [p[0] + n0[0] * 0.4, y + 0.25, p[1] + n0[1] * 0.4], [q[0] + n1[0] * 0.4, y + 0.25, q[1] + n1[1] * 0.4], 0.7, 0.55, st);
    if (!(am > 127 && am < 161)) { for (const [m, k] of [[9, 0.75], [18, 0.85]]) if (r.chance(0.86)) plant(p[0] + n0[0] * m, p[1] + n0[1] * m, y, k * r.range(0.85, 1.15)); if (i % 3 === 0) { const e = [p[0] + n0[0] * 3, p[1] + n0[1] * 3]; beam(B, [e[0], y, e[1]], [e[0], y + 7, e[1]], 0.2, 0.2, DARK); beam(B, [e[0], y + 7, e[1]], [e[0] - n0[0] * 1.8, y + 7, e[1] - n0[1] * 1.8], 0.5, 0.18, DARK); } } run += L; } }
  // --- port: gantry cranes, stacks, sheds, tanks and a ship alongside ---
  { const cr = [0x1f5c8c, 0xb8432a, 0x1f5c8c, 0xc98a1c].map(col), box = [0xa23b28, 0x24577e, 0x3f7148, 0xc27a22, 0x8c8f90, 0xd8d4c8, 0x6a2e46, 0x2d7f86].map(col);
    [133.5, 139.5, 145.5, 152].forEach((a, i) => { const R = -BAYR(a), t = a * D2R, ox = cos(t), oz = sin(t), sx = -oz, sz = ox, r0 = -R + 6, B = bag(ox * r0, oz * r0), c = cr[i], p = (m, s, y) => [ox * (r0 + m) + sx * s, y, oz * (r0 + m) + sz * s]; for (const s of [-9, 9]) { for (const m of [0, 21]) beam(B, p(m, s, 1), p(m, s, 44), 1.7, 1.7, c); beam(B, p(0, s, 17), p(21, s, 17), 1.4, 1.8, c); beam(B, p(0, s, 17), p(21, s, 43), 0.9, 0.9, c); beam(B, p(0, s, 44), p(21, s, 44), 1.4, 1.8, c); beam(B, p(3, s * 0.4, 44), p(8, 0, 71), 1.2, 1.2, c); beam(B, p(21, s * 0.4, 44), p(8, 0, 71), 0.9, 0.9, c); beam(B, p(-46, s * 0.33, 45.5), p(38, s * 0.33, 45.5), 1.2, 2.4, c); beam(B, p(8, 0, 71), p(-36, s * 0.33, 46.5), 0.5, 0.5, c); beam(B, p(8, 0, 71), p(34, s * 0.33, 46.5), 0.5, 0.5, c); } for (const m of [0, 21]) for (const y of [8, 17, 44]) beam(B, p(m, -9, y), p(m, 9, y), 1.3, 1.6, c); for (let m = -44; m < 38; m += 8) beam(B, p(m, -3, 45.5), p(m, 3, 45.5), 0.6, 0.6, c); prism(B, rect(...[p(26, 0, 0)[0], p(26, 0, 0)[2]], 12, 9, t), 46.5, 52, { c: WHITE }); prism(B, rect(p(-14, 0, 0)[0], p(-14, 0, 0)[2], 4, 3, t), 40.5, 43.5, { c: WHITE }); beam(B, p(-14, 0, 40), p(-14, 0, 24), 0.25, 0.25, DARK); });
    for (let a = 130; a < 160; a += 2.1) for (let m = 46; m < 170; m += 19) { if (r.chance(0.2)) continue; const t = a * D2R, R = BAYR(a) + m, x = cos(t) * R, z = sin(t) * R; if (!ok(x, z, 8)) continue; const B = bag(x, z), y = height(x, z); for (let q = 0; q < 3; q++) { const n = r.int(1, 5); for (let k = 0; k < n; k++) { const c = r.pick(box); prism(B, rect(x + cos(t) * (q * 2.6 - 2.6) + 0, z + sin(t) * (q * 2.6 - 2.6), 2.5, 12.1, t), y + k * 2.62, y + k * 2.62 + 2.55, { k: K.BOX, c, bay: 0.5, fl: 2.6, rc: c, rk: K.BOX, cap: k === n - 1 }); } } }
    for (let i = 0; i < 12; i++) { const a = 131 + (i % 6) * 5, t = a * D2R, R = BAYR(a) + 205 + (i > 5 ? 62 : 0), x = cos(t) * R, z = sin(t) * R, y = height(x, z), B = bag(x, z), c = r.pick([PLASTER[2], STEEL[4], PLASTER[1], GREY]); prism(B, rect(x, z, 46, 30, t), y - 4, y + 10, { k: K.BOX, c, bay: 1.2, fl: 10, cap: false }); prism(B, rect(x, z, 47, 31, t), y + 10, y + 13, { c, top: 0.72, rc: c, rk: K.PLAIN }); }
    for (let i = 0; i < 9; i++) { const t = (161.5 + (i % 3) * 3.4) * D2R, R = 480 + floor(i / 3) * 31, x = cos(t) * R, z = sin(t) * R, y = height(x, z); prism(bag(x, z), disc(x, z, 12, 24), y - 4, y + 13, { c: WHITE, smooth: true, rc: col(0xcfcac0) }); }
    for (const [x, z, h, c] of [[-440, 395, 92, 0], [-456, 405, 92, 0]]) { const y = height(x, z), B = bag(x, z); for (let k = 0; k < 7; k++) prism(B, disc(x, z, 3.3, 14), y + k * h / 7, y + (k + 1) * h / 7, { c: k === 6 || k === 4 ? col(0xb13a2a) : WHITE, smooth: true, top: 0.97, cap: k === 6 }); } }
  // --- hillsides: houses along contour streets, woods between them ---
  for (let n = 0, m = 0; n < 9000 && m < 620; n++) { const east = r.chance(0.6), a = east ? r.range(-11, 47) : r.range(170, 236), R = BAYR(a) + r.range(24, 430), x = cos(a * D2R) * R, z = sin(a * D2R) * R, g = vn(x / 95 + 50, z / 95 + 11); if (g < 0.42) continue; const d = inland(x, z), y = height(x, z, d); if (d < 20 || y < 1.4) continue; const e = 5, dx = height(x + e, z) - height(x - e, z), dz = height(x, z + e) - height(x, z - e), s = hypot(dx, dz) / (2 * e); if (s > 0.62) continue; const key = floor(x / 17) + ',' + floor(z / 17); if (HOUSES.has(key)) continue; HOUSES.add(key); house(bag(x, z), r, x, z, y, s > 0.05 ? Math.atan2(dz, dx) + PI / 2 : r.range(0, 3)); m++; }
  for (let n = 0, m = 0; n < 60000 && m < 9500; n++) { const a = r.range(-14, 294), R = BAYR(a) + pow(r(), 1.35) * 620 + 6, x = cos(a * D2R) * R, z = sin(a * D2R) * R, u = ring(TOWN, a); if (r() < u * 0.985) continue; if (HOUSES.has(floor(x / 17) + ',' + floor(z / 17)) && r.chance(0.8)) continue; if (fbm(x / 120 + 7, z / 120 + 3, 3) < 0.36) continue; const d = inland(x, z); if (d < 13) continue; const y = height(x, z, d); if (y < 0.6) continue; plant(x, z, y - 0.4, r.range(0.75, 1.5), r.chance(0.14) ? 3 : 0); m++; }
  HOUSES.clear();
  // --- the bridge over the strait ---
  { const B = bag(330, -280), c = col(0xa8391f), A0 = pol(292.6, 560), B0 = pol(-13.2, 560), L = hypot(B0[0] - A0[0], B0[1] - A0[1]), ux = (B0[0] - A0[0]) / L, uz = (B0[1] - A0[1]) / L, D = 34, p = (t, s, y) => [A0[0] + ux * L * t - uz * s, y, A0[1] + uz * L * t + ux * s], T = [0.2, 0.8], top = 112, N = 84;
    const cy = (t) => (t < T[0] ? D + 1 + (top - D - 1) * pow(t / T[0], 1.35) : t > T[1] ? D + 1 + (top - D - 1) * pow((1 - t) / (1 - T[1]), 1.35) : D + 5 + (top - D - 5) * pow((t - 0.5) / 0.3, 2)); for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; beam(B, p(a, 0, D), p(b, 0, D), 19, 0.8, col(0x55514c)); for (const s of [-9.6, 9.6]) { beam(B, p(a, s, D + 0.7), p(b, s, D + 0.7), 0.5, 1.4, c); beam(B, p(a, s, D - 5), p(b, s, D - 5), 0.7, 0.8, c); beam(B, p(a, s, i % 2 ? D - 5 : D - 0.6), p(b, s, i % 2 ? D - 0.6 : D - 5), 0.5, 0.5, c); beam(B, p(a, s, D), p(a, s, D - 5), 0.4, 0.4, c); beam(B, p(a, s, cy(a)), p(b, s, cy(b)), 1.0, 1.0, c); const h = cy(a); if (h > D + 3) beam(B, p(a, s, D), p(a, s, h), 0.24, 0.24, c); } }
    for (const t of T) { for (const s of [-9.6, 9.6]) for (const [y0, y1, w] of [[-3, 40, 5.4], [40, 66, 4.8], [66, 90, 4.2], [90, top + 3, 3.6]]) { const q = p(t, s, 0); prism(B, rect(q[0], q[2], w * 1.15, w * 0.9, Math.atan2(uz, ux)), y0, y1, { c }); } for (const [y, h] of [[22, 5], [48, 6.5], [70, 6], [91, 5.5], [top - 1, 4.5]]) beam(B, p(t, -9.6, y), p(t, 9.6, y), 3, h, c); for (const s of [-1, 1]) { beam(B, p(t, -9.6 * s, 2), p(t, 9.6 * s, 21), 1.6, 1.6, c); } const q = p(t, 0, 0); prism(B, rect(q[0], q[2], 20, 34, Math.atan2(uz, ux)), -9, 1.5, { c: col(0x9a9184) }); }
    out0 = { A: A0, B: B0, L, ux, uz, D }; }
  // --- fun pier with a big wheel, and a marina ---
  const wheel = {}; { const a = 57 * D2R, R1 = BAYR(57) + 14, R0 = R1 - 118, ox = cos(a), oz = sin(a), sx = -oz, sz = ox, B = bag(ox * R0, oz * R0), P = (m, s) => [ox * (R0 + m) + sx * s, oz * (R0 + m) + sz * s], wood = col(0x8b7356); prism(B, rect(...P(58, 0), 118, 30, a), 0.2, 1.3, { c: wood, rc: wood, rk: K.QUAY }); for (let m = 4; m < 116; m += 9) for (const s of [-14, -5, 5, 14]) { const q = P(m, s); beam(B, [q[0], -8, q[1]], [q[0], 0.4, q[1]], 0.9, 0.9, col(0x4c4238)); }
    const st = [0xd9523a, 0xe8c25a, 0x3f8fa5, 0xe6e0d2, 0x7fae6a].map(col); for (let i = 0; i < 9; i++) { const q = P(40 + i * 8, i % 2 ? 9.5 : -9.5), c = st[i % 5]; prism(B, rect(...q, 6.6, 7, a), 1.3, 5.2, { k: K.SHOP, c: WHITE, bay: 3, fl: 3.9, cap: false }); prism(B, rect(...q, 7.8, 8.2, a), 5.2, 8.4, { c, top: 0.06, cap: false }); } const c = P(20, 0); Object.assign(wheel, { x: c[0], z: c[1], y: 1.3 + 33, r: 29, a }); for (const s of [-5, 5]) for (const m of [-14, 14]) { const f = P(20 + m, s), g = P(20, s * 0.55); beam(B, [f[0], 1.2, f[1]], [g[0], 34.5, g[1]], 1.1, 1.1, WHITE); } }
  const moored = []; for (let k = 0; k < 4; k++) { const a = (44 + k * 2.7) * D2R, ox = cos(a), oz = sin(a), sx = -oz, sz = ox, R1 = BAYR(44 + k * 2.7) + 6, B = bag(ox * R1, oz * R1); beam(B, [ox * R1, -2.3, oz * R1], [ox * (R1 - 74), -2.3, oz * (R1 - 74)], 2.4, 0.6, col(0x9c8f7a)); for (let m = 10; m < 74; m += 6.4) for (const s of [-1, 1]) if (r.chance(0.86)) moored.push([ox * (R1 - m) + sx * s * 6.4, oz * (R1 - m) + sz * s * 6.4, Math.atan2(sx * s, sz * s), r(), r.chance(0.6) ? 1 : 0]); }
  // --- a rock in the bay with a lighthouse on it ---
  const rock = [268, 236]; { const B = bag(...rock), y = 4.2, [x, z] = rock; prism(B, disc(x, z, 2.9, 20), y - 2, y + 24, { c: WHITE, smooth: true, top: 0.66, seg: 3 }); for (const h of [7, 16]) prism(B, disc(x, z, 2.95 - h * 0.038, 20), y + h, y + h + 4, { c: col(0xb5372a), smooth: true, top: 0.95, cap: false }); prism(B, disc(x, z, 2.9, 20), y + 24, y + 24.6, { c: DARK, smooth: true }); prism(B, disc(x, z, 1.5, 14), y + 24.6, y + 27.4, { k: K.GLASS, c: DARK, smooth: true, bay: 1.5, fl: 2.8 }); prism(B, disc(x, z, 1.9, 14), y + 27.4, y + 29.6, { c: col(0xb5372a), smooth: true, top: 0.1, cap: false }); house(B, r, x + 8, z + 3, y - 0.6, 0.5); }
  return { bags, trees: new Float32Array(trees), bridge: out0, wheel, moored, rock, lamps };
}
let out0 = null; const HOUSES = new Set();
function BAYR(a) { for (let i = 0; i + 1 < BAY.length; i++) if (a <= BAY[i + 1][0]) return mix(BAY[i][1], BAY[i + 1][1], S(BAY[i][0], BAY[i + 1][0], a)); return BAY[BAY.length - 1][1]; }

/** Ground mesh: rings around the bay, close together near the shore and stretched towards the mountains. */
export function land(rock) {
  const A = 720, rings = []; for (let r = 355; r < 640; r += 7.5) rings.push(r); for (let r = 640; r < 3850; r *= 1.036) rings.push(r); const n = rings.length, P = new Float32Array(A * n * 3), T = new Float32Array(A * n * 3), I = [];
  for (let i = 0; i < A; i++) for (let j = 0; j < n; j++) { const a = i / A * 2 * PI, x = cos(a) * rings[j], z = sin(a) * rings[j], k = i * n + j, d = inland(x, z); P[k * 3] = x; P[k * 3 + 1] = d < -45 ? -12 : height(x, z, d); P[k * 3 + 2] = z; T[k * 3] = d > 0 ? town(x, z, d) : 0; T[k * 3 + 1] = min(400, d); T[k * 3 + 2] = fbm(x / 120 + 7, z / 120 + 3, 3); }
  for (let i = 0; i < A; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = ((i + 1) % A) * n + j; if (max(P[a * 3 + 1], P[b * 3 + 1], P[a * 3 + 4], P[b * 3 + 4]) < -6) continue; I.push(a, b, b + 1, a, b + 1, a + 1); }
  // the lighthouse rock, as a small patch of its own
  const m = 36, q = 12, p0 = A * n, RP = [], RT = []; for (let j = 0; j <= q; j++) for (let i = 0; i < m; i++) { const a = i / m * 2 * PI, t = j / q, R = 24 * t * (0.75 + 0.5 * vn(cos(a) * 2 + 9, sin(a) * 2 + 4)), x = rock[0] + cos(a) * R * 1.35, z = rock[1] + sin(a) * R; RP.push(x, 4.4 * (1 - pow(t, 2.6)) - 9 * pow(t, 5) + (t > 0.45 ? (vn(x / 3, z / 3) - 0.5) * 3.4 * t : 0), z); RT.push(0, 6, 0.2); } for (let j = 0; j < q; j++) for (let i = 0; i < m; i++) { const a = p0 + j * m + i, b = p0 + j * m + (i + 1) % m; I.push(a, b, b + m, a, b + m, a + m); }
  const P2 = new Float32Array(P.length + RP.length), T2 = new Float32Array(P2.length); P2.set(P); P2.set(RP, P.length); T2.set(T); T2.set(RT, T.length); return { P: P2, T: T2, I: new Uint32Array(I) };
}
