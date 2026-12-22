import * as THREE from 'three';
import { K, M, AX } from '../shared/defs.js';
import { hash3 } from '../shared/util.js';
import { shared, NOISE } from './engine.js';
import { SCALE } from './matlib.js';

const CM = 1 / 1.35; // tints may exceed one
class Buf { // growable vertex store
  constructor(n) { this.cap = n; this.n = 0; this.ni = 0; this.alloc(n); this.idx = new Uint32Array(n * 2); }
  alloc(n) { const g = (T, k, o) => { const a = new T(n * k); if (o) a.set(o); return a; }; this.P = g(Float32Array, 3, this.P); this.N = g(Int8Array, 4, this.N); this.U = g(Float32Array, 2, this.U); this.D = g(Uint8Array, 4, this.D); this.C = g(Uint8Array, 4, this.C); this.I = g(Float32Array, 1, this.I); this.cap = n; }
  v(x, y, z, nx, ny, nz, u, v, id, lay, inside, em, r, g, b, ao) {
    if (this.n >= this.cap) this.alloc(Math.ceil(this.cap * 1.6)); const i = this.n++;
    this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z; this.N[i * 4] = nx * 127; this.N[i * 4 + 1] = ny * 127; this.N[i * 4 + 2] = nz * 127; this.U[i * 2] = u; this.U[i * 2 + 1] = v; this.I[i] = id;
    this.D[i * 4] = lay; this.D[i * 4 + 1] = inside; this.D[i * 4 + 2] = Math.min(255, em * 32); this.D[i * 4 + 3] = 0; const c = (q) => Math.max(0, Math.min(255, q * CM * 255)); this.C[i * 4] = c(r); this.C[i * 4 + 1] = c(g); this.C[i * 4 + 2] = c(b); this.C[i * 4 + 3] = (ao ?? 1) * 255; return i;
  }
  t(a, b, c) { if (this.ni + 3 > this.idx.length) { const o = this.idx; this.idx = new Uint32Array(Math.ceil(o.length * 1.6)); this.idx.set(o); } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n, A = (a, k, norm) => new THREE.BufferAttribute(a.slice(0, n * k), k, norm);
    g.setAttribute('position', A(this.P, 3)); g.setAttribute('normal', A(this.N, 4, true)); g.setAttribute('aUv', A(this.U, 2)); g.setAttribute('aData', A(this.D, 4)); g.setAttribute('aCol', A(this.C, 4, true)); g.setAttribute('aId', A(this.I, 1)); g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1)); return g;
  }
}

/** A box in the piece's own frame. skip: bitmask of faces to leave out (1:+W 2:-W 4:+U 8:-U 16:+V 32:-V). */
function box(B, c, A, u, v, w, hu, hv, hw, lay, col, em, inside, skip = 0) {
  const { U, V, W } = A, F = [[W, U, V, hw, hu, hv, 1], [W, U, V, -hw, -hu, hv, 2], [U, W, V, hu, -hw, hv, 4], [U, W, V, -hu, hw, hv, 8], [V, U, W, hv, hu, -hw, 16], [V, U, W, -hv, hu, hw, 32]];
  const ox = c.x + U[0] * u + V[0] * v + W[0] * w, oy = c.y + U[1] * u + V[1] * v + W[1] * w, oz = c.z + U[2] * u + V[2] * v + W[2] * w;
  for (const [n, a, b, d, ea, eb, bit] of F) {
    if (skip & bit) continue; const s = Math.sign(d), k = []; const ua = c.cu + u, vb = c.cv + v;
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.push(B.v(ox + n[0] * d + a[0] * ea * p + b[0] * eb * q, oy + n[1] * d + a[1] * ea * p + b[1] * eb * q, oz + n[2] * d + a[2] * ea * p + b[2] * eb * q, n[0] * s, n[1] * s, n[2] * s, ua + Math.abs(ea) * p, vb + Math.abs(eb) * q, c.id, lay, inside, em, col[0], col[1], col[2]));
    B.t(k[0], k[1], k[2]); B.t(k[0], k[2], k[3]);
  }
}
const CLOTH = [[0.24, 0.3, 0.38], [0.42, 0.2, 0.16], [0.3, 0.34, 0.26], [0.5, 0.44, 0.36], [0.16, 0.17, 0.2], [0.52, 0.36, 0.18]], WD = [0.95, 0.85, 0.72], DK = [0.1, 0.1, 0.11];
function furniture(B, c) {
  const A = c.rot ? { U: [0, 0, 1], V: [0, 1, 0], W: [-1, 0, 0] } : { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1] }, H = c.hy, X = c.rot ? c.hz : c.hx, Z = c.rot ? c.hx : c.hz, r = (n) => (hash3(c.id, n, 7) % 1000) / 1000;
  const b = (u, y, w, hu, hv, hw, m, col, em = 0) => box(B, c, A, u, y - H, w, hu, hv, hw, m, col, em, 1, 0), cl = CLOTH[c.fc];
  switch (c.furn) {
    case 0: b(0, 0.73, 0, X, 0.02, Z, M.WOOD, WD); b(-X + 0.2, 0.36, 0, 0.19, 0.35, Z * 0.85, M.FLAT, [0.7, 0.7, 0.72]); b(X - 0.04, 0.36, 0, 0.025, 0.35, Z * 0.85, M.FLAT, [0.7, 0.7, 0.72]); b(0.1, 1.0, -Z * 0.35, 0.29, 0.17, 0.015, M.FLAT, DK, 0); b(0.1, 1.0, -Z * 0.35 + 0.017, 0.275, 0.155, 0.002, M.FLAT, [0.35, 0.5, 0.7], r(1) < 0.6 ? 1.4 : 0); b(0.1, 0.79, -Z * 0.35, 0.03, 0.05, 0.03, M.FLAT, DK); b(0.1, 0.44, Z * 0.9, 0.23, 0.04, 0.22, M.CARPET, cl); b(0.1, 0.78, Z * 0.9 + 0.2, 0.22, 0.28, 0.035, M.CARPET, cl); break;
    case 1: b(-X + 0.02, H, 0, 0.02, H, Z, M.WOOD, WD); b(X - 0.02, H, 0, 0.02, H, Z, M.WOOD, WD); for (let i = 0; i < 5; i++) { b(0, 0.05 + i * (2 * H - 0.08) / 4, 0, X, 0.015, Z, M.WOOD, WD); if (i < 4) { const w = 0.35 + 0.6 * r(i); b(-X * (1 - w), 0.05 + i * (2 * H - 0.08) / 4 + 0.15, 0, X * w - 0.03, 0.14, Z * 0.7, M.FLAT, CLOTH[(r(i + 9) * 6) | 0]); } } break;
    case 2: b(0, 0.24, 0, X, 0.18, Z, M.CARPET, cl); b(0, 0.55, -Z + 0.12, X, 0.25, 0.12, M.CARPET, cl); b(-X + 0.11, 0.42, 0, 0.11, 0.2, Z, M.CARPET, cl); b(X - 0.11, 0.42, 0, 0.11, 0.2, Z, M.CARPET, cl); break;
    case 3: b(0, 0.74, 0, X * 0.8, 0.025, Z * 0.8, M.WOOD, WD); for (const [a, q] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) b(a * X * 0.7, 0.36, q * Z * 0.7, 0.03, 0.36, 0.03, M.WOOD, WD); b(-X * 0.85, 0.42, 0, 0.2, 0.03, 0.2, M.WOOD, cl); b(X * 0.85, 0.42, 0, 0.2, 0.03, 0.2, M.WOOD, cl); break;
    case 4: b(0, H, 0, X, H, Z, M.FLAT, [0.55, 0.56, 0.55]); for (let i = 0; i < 3; i++) b(0, 0.22 + i * 0.4, Z + 0.006, X * 0.92, 0.17, 0.008, M.FLAT, [0.66, 0.67, 0.66]); break;
    case 5: b(0, 0.2, 0, X, 0.18, Z, M.WOOD, WD); b(0, 0.47, 0.04, X * 0.96, 0.12, Z * 0.95, M.CARPET, [1.2, 1.18, 1.1]); b(0, 0.5, Z * 0.25, X, 0.12, Z * 0.72, M.CARPET, cl); b(0, 0.55, -Z + 0.04, X, 0.55, 0.04, M.WOOD, WD); break;
    default: b(0, H, 0, X, H, 0.02, M.FLAT, [0.75, 0.74, 0.7]); for (let i = 0; i < 4; i++) { const y = 0.1 + i * 0.42; b(0, y, 0, X, 0.02, Z, M.FLAT, [0.8, 0.79, 0.76]); for (const s of [-1, 1]) b(X * (r(i * 2 + s) - 0.5) * 0.3, y + 0.16, s * Z * 0.5, X * (0.55 + 0.25 * r(i + s * 3)), 0.13, Z * 0.36, M.FLAT, CLOTH[(r(i * 5 + s + 3) * 6) | 0].map((v) => v * 1.5)); }
  }
}
function rooftop(B, c, tint) {
  const A = AX[0], H = c.hy, X = c.hx, Z = c.hz, b = (u, y, w, hu, hv, hw, m, col, skip = 0) => box(B, c, A, u, y - H, w, hu, hv, hw, m, col, 0, 0, skip);
  if (c.roof === 'ac') { b(0, 0.7, 0, X, 0.52, Z, M.FLAT, [0.78, 0.78, 0.75]); b(0, 0.09, 0, X * 0.9, 0.09, Z * 0.9, M.FLAT, [0.3, 0.3, 0.3]); for (const s of [-0.5, 0.5]) { b(s * X, 1.235, 0, X * 0.4, 0.015, X * 0.4, M.FLAT, DK); b(s * X, 0.72, Z + 0.01, X * 0.42, 0.36, 0.012, M.METAL, [0.35, 0.36, 0.37]); } }
  else if (c.roof === 'bulk') { b(0, H, 0, X, H, Z, c.mf, c.tint, 32); b(0, 2 * H - 0.06, 0, X + 0.12, 0.08, Z + 0.12, M.CONCRETE, [0.9, 0.88, 0.84]); b(-X * 0.3, 1.05, Z + 0.02, 0.5, 1.05, 0.03, M.FLAT, [0.22, 0.26, 0.27]); }
  else if (c.roof === 'tank') {
    for (const [a, q] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) b(a * X * 0.68, 0.7, q * Z * 0.68, 0.07, 0.7, 0.07, M.FLAT, [0.25, 0.22, 0.2]); b(0, 1.4, 0, X * 0.92, 0.06, Z * 0.92, M.WOOD, [0.6, 0.55, 0.5]);
    const n = 20, R = X * 0.92, y0 = c.y - H + 1.46, y1 = y0 + 2.0, ap = y1 + 0.7; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = (i + 1) / n * 6.2832, k = []; for (const [t, y] of [[a, y0], [q, y0], [q, y1], [a, y1]]) k.push(B.v(c.x + Math.cos(t) * R, y, c.z + Math.sin(t) * R, Math.cos(t), 0, Math.sin(t), y, t * R, c.id, M.WOOD, 0, 0, 0.75, 0.62, 0.52)); B.t(k[0], k[2], k[1]); B.t(k[0], k[3], k[2]); const m = (a + q) / 2, R2 = R * 1.08; const e = [B.v(c.x + Math.cos(a) * R2, y1, c.z + Math.sin(a) * R2, Math.cos(m) * 0.6, 0.8, Math.sin(m) * 0.6, a * 3, 0, c.id, M.ROOF, 0, 0, 0.5, 0.5, 0.5), B.v(c.x + Math.cos(q) * R2, y1, c.z + Math.sin(q) * R2, Math.cos(m) * 0.6, 0.8, Math.sin(m) * 0.6, q * 3, 0, c.id, M.ROOF, 0, 0, 0.5, 0.5, 0.5), B.v(c.x, ap, c.z, 0, 1, 0, m * 3, 1, c.id, M.ROOF, 0, 0, 0.5, 0.5, 0.5)]; B.t(e[0], e[2], e[1]); }
    for (const y of [1.7, 2.3, 2.9, 3.3]) { const m = 20; for (let i = 0; i < m; i++) { const a = i / m * 6.2832, q = (i + 1) / m * 6.2832, k = []; for (const [t, h] of [[a, 0], [q, 0], [q, 0.05], [a, 0.05]]) k.push(B.v(c.x + Math.cos(t) * (R + 0.02), c.y - H + y + h, c.z + Math.sin(t) * (R + 0.02), Math.cos(t), 0, Math.sin(t), 0, 0, c.id, M.FLAT, 0, 0, 0.14, 0.13, 0.13)); B.t(k[0], k[2], k[1]); B.t(k[0], k[3], k[2]); } }
  } else { b(0, H, 0, 0.09, H, 0.09, M.FLAT, [0.8, 0.8, 0.8]); for (let i = 1; i < 6; i++) b(0, i * 1.75, 0, 0.5 - i * 0.05, 0.03, 0.03, M.FLAT, [0.75, 0.2, 0.15]); b(0, 2 * H - 0.05, 0, 0.12, 0.12, 0.12, M.FLAT, [1, 0.1, 0.05]); }
}

/** One structural piece: finished faces, rough broken edges that interlock with its neighbours, mouldings and rebar. */
function piece(B, c, flat) {
  const A = AX[c.orient], { U, V, W } = A, h = c.t / 2, slab = c.k === K.SLAB, inn = c.k === K.PART || c.k === K.COL || (slab && c.mf !== M.ROOF) ? 1 : 0, id = c.id;
  const mf = flat && c.mf === M.METAL ? 15 : c.mf, mb = flat && c.mb === M.METAL ? 15 : c.mb, ms = flat && c.ms === M.METAL ? 15 : c.ms, mr = flat && c.mr === M.METAL ? 15 : c.mr; const T = c.tint, TB = c.tintB, metal = flat && c.mf === M.METAL;
  const put = (u, v, w, n, uu, vv, lay, inside, col, ao) => B.v(c.x + U[0] * u + V[0] * v + W[0] * w, c.y + U[1] * u + V[1] * v + W[1] * w, c.z + U[2] * u + V[2] * v + W[2] * w, n[0], n[1], n[2], uu, vv, id, lay, inside, 0, col[0], col[1], col[2], ao);
  // outline with jagged cracks
  const pts = [], kind = [], P = c.p, E = c.e, n = P.length, rough = c.k !== K.PART && !(ms === M.METAL || ms === 15);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), e = E[i]; pts.push(a); kind.push(e);
    if (Math.abs(e) >= 16 && L > 0.35) {
      const m = Math.min(7, Math.max(2, Math.round(L / 0.3))), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, s = e > 0 ? 1 : -1, seed = Math.abs(e), amp = rough ? 0.075 : 0.03;
      for (let j = 1; j < m; j++) { const jj = e > 0 ? j : m - j, q = ((hash3(seed, jj, 3) % 2000) / 1000 - 1) * amp * s, t = j / m; pts.push([a[0] + (b[0] - a[0]) * t + nx * q, a[1] + (b[1] - a[1]) * t + ny * q]); kind.push(e); }
    }
  }
  const N = pts.length, W1 = W, W2 = [-W[0], -W[1], -W[2]], glow = metal ? 2 : 0;
  // front and back faces
  let k0 = put(0, 0, h, W1, c.cu, c.cv, mf, inn | glow, T), r = []; for (const p of pts) r.push(put(p[0], p[1], h, W1, c.cu + p[0], c.cv + p[1], mf, inn | glow, T)); for (let i = 0; i < N; i++) B.t(k0, r[i], r[(i + 1) % N]);
  k0 = put(0, 0, -h, W2, c.cu, c.cv, mb, 1, TB); r = []; for (const p of pts) r.push(put(p[0], p[1], -h, W2, c.cu + p[0], c.cv + p[1], mb, 1, TB)); for (let i = 0; i < N; i++) B.t(k0, r[(i + 1) % N], r[i]);
  // sides
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[(i + 1) % N], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-4) continue; const nu = (b[1] - a[1]) / L, nv = -(b[0] - a[0]) / L, e = kind[i], crack = Math.abs(e) >= 16 && rough;
    const nn = [U[0] * nu + V[0] * nv, U[1] * nu + V[1] * nv, U[2] * nu + V[2] * nv], lay = e === 1 ? mr : ms, col = e === 1 ? T : ms === 15 ? T : [1, 1, 1], ins = e === 1 ? (inn | glow) : inn;
    const s0 = c.cu + a[0] * Math.abs(nv) + a[1] * Math.abs(nu), rows = crack && c.t > 0.2 ? [h, 0, -h] : [h, -h]; let last = null;
    rows.forEach((w, ri) => {
      const mid = rows.length === 3 && ri === 1, j = (q) => mid ? ((hash3(id, i + q, 5) % 1000) / 1000) * 0.09 - 0.02 : 0, j0 = j(0), j1 = j(1), tw = rows.length === 3 ? (ri === 0 ? 0.35 : ri === 2 ? -0.35 : 0) : 0;
      const m2 = [nn[0] + W[0] * tw, nn[1] + W[1] * tw, nn[2] + W[2] * tw], cur = [put(a[0] + nu * j0, a[1] + nv * j0, w, m2, s0, w, lay, ins, col, mid ? 1 : 0.9), put(b[0] + nu * j1, b[1] + nv * j1, w, m2, s0 + L, w, lay, ins, col, mid ? 1 : 0.9)];
      if (last) { B.t(last[0], cur[0], cur[1]); B.t(last[0], cur[1], last[1]); } last = cur;
    });
    // steel left sticking out of a broken edge; it starts hidden inside the neighbouring piece
    if (c.rebar && Math.abs(e) >= 16 && L > 0.15 && hash3(id, i, 21) % 100 < (c.k === K.COL ? 85 : 42)) {
      const len = 0.16 + (hash3(id, i, 22) % 100) / 100 * (c.k === K.COL ? 0.3 : 0.34), bu = ((hash3(id, i, 23) % 100) / 100 - 0.5) * 0.1, bw = ((hash3(id, i, 24) % 100) / 100 - 0.5) * c.t * 0.4, R = 0.013, mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2; let prev = null;
      for (const [d, k] of [[-0.02, 0], [len * 0.6, 0.35], [len, 1]]) { const ring = []; for (let q = 0; q < 3; q++) { const an = q * 2.094, tu = Math.cos(an) * R, tw = Math.sin(an) * R; ring.push(B.v(c.x + U[0] * (mu + nu * d - nv * (tu + bu * k)) + V[0] * (mv + nv * d + nu * (tu + bu * k)) + W[0] * (tw + bw * (1 - k * 0.4)), c.y + U[1] * (mu + nu * d - nv * (tu + bu * k)) + V[1] * (mv + nv * d + nu * (tu + bu * k)) + W[1] * (tw + bw * (1 - k * 0.4)), c.z + U[2] * (mu + nu * d - nv * (tu + bu * k)) + V[2] * (mv + nv * d + nu * (tu + bu * k)) + W[2] * (tw + bw * (1 - k * 0.4)), W[0] * Math.sin(an) - nn[1] * Math.cos(an), W[1] * Math.sin(an) + nn[0] * Math.cos(an), W[2] * Math.sin(an), 0, d, id, 15, 0, 0, 0.3, 0.19, 0.13)); } if (prev) for (let q = 0; q < 3; q++) { const z = (q + 1) % 3; B.t(prev[q], ring[q], ring[z]); B.t(prev[q], ring[z], prev[z]); } prev = ring; }
    }
  }
  if (c.det) for (const d of c.det) box(B, c, A, d.u, d.v, d.w, d.hu, d.hv, d.hw, flat && d.m === M.METAL ? 15 : d.m, d.c, d.em, d.w < -0.02 && !slab ? 1 : slab ? 1 : flat && d.m === M.METAL ? 2 : 0, d.w > h - 0.03 && !slab ? 2 : 0);
}

const XF = `
uniform highp sampler2D uXf; uniform float uAlpha; attribute float aId; varying float vMoved;
vec3 qrot( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
void place( inout vec3 p, inout vec3 n ) {
  int i = int( aId + 0.5 ); ivec2 c = ivec2( ( i & 127 ) * 4, i >> 7 ); vec4 T = texelFetch( uXf, c, 0 ); vMoved = min( T.w, 1.0 );
  if ( T.w > 1.5 ) { p = vec3( 0.0, -400.0, 0.0 ); return; } if ( T.w < 0.5 ) return;
  vec4 q = texelFetch( uXf, c + ivec2( 1, 0 ), 0 ), T0 = texelFetch( uXf, c + ivec2( 2, 0 ), 0 ), q0 = texelFetch( uXf, c + ivec2( 3, 0 ), 0 );
  p = mix( qrot( q0, p ) + T0.xyz, qrot( q, p ) + T.xyz, uAlpha ); n = normalize( mix( qrot( q0, n ), qrot( q, n ), uAlpha ) );
}`;
export const CUT = ` // see-through hole between the camera and the car, so walls never hide the driving
uniform vec3 uCar; uniform float uCut;
bool cutaway( vec3 w ) { if ( uCut < 0.01 ) return false; vec3 a = cameraPosition, d = uCar - a; float L = length( d ), t = dot( w - a, d ) / ( L * L ); if ( t < -0.05 || t > 0.93 ) return false; float r = length( w - a - d * clamp( t, 0.0, 1.0 ) ), R = mix( 1.1, 2.3, t ) * uCut; float e = 1.0 - smoothstep( R * 0.72, R, r ); return e > 0.02 + 0.96 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`;

export class Buildings {
  constructor(engine, city, tex) {
    this.e = engine; this.city = city; const n = city.chunks.length, W = 512, H = Math.ceil(n / 128); this.W = W; this.H = H;
    this.data = new Float32Array(W * H * 4); this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; engine.renderer.initTexture(this.tex);
    this.uni = { uXf: { value: this.tex }, uAlpha: { value: 1 }, tA: { value: tex.a }, tN: { value: tex.n }, uCar: shared.uCar, uCut: shared.uCut };
    this.last = []; this.stamp = new Int32Array(n).fill(-1); this.dirty = new Uint8Array(H); this.opaque = []; this.glass = [];
    this.material(); this.verts = 0;
  }
  material() {
    const m = (this.mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.FrontSide })), U = this.uni, xfv = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + XF); };
    this.e.setup(m, 'bld', (s) => {
      xfv(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aUv; attribute vec4 aData, aCol; varying vec2 vU; varying vec4 vC; varying vec3 vRest; flat varying vec4 vD;`)
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal, placed = position; place( placed, objectNormal ); vU = aUv; vD = aData; vC = vec4( aCol.rgb * 1.35, aCol.a ); vRest = position;`).replace('#include <begin_vertex>', `vec3 transformed = placed;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform mediump sampler2DArray tA, tN; varying vec2 vU; varying vec4 vC; varying vec3 vRest; varying float vMoved; flat varying vec4 vD; float gIn; const float SC[21] = float[21]( ${SCALE.map((v) => v.toFixed(3)).join(',')} );
        ${NOISE}${CUT}`)
        .replace('#include <map_fragment>', `if ( cutaway( vFogW ) ) discard;
          float lay = vD.x; int li = int( lay + 0.5 ); vec2 suv = vU * SC[li]; bool ins = mod( vD.y, 2.0 ) > 0.5, coated = vD.y > 1.5; vec4 ta = texture( tA, vec3( suv, lay ) ), tn = texture( tN, vec3( suv, lay ) );
          diffuseColor.rgb = ta.rgb * vC.rgb;
          float mac = fbm( vRest.xz * 0.21 + vRest.yy * vec2( 0.17, 0.11 ) ); diffuseColor.rgb *= 0.8 + 0.42 * mac;
          if ( !ins && li != 11 && li != 5 ) { float st = vn( vec2( ( vRest.x + vRest.z ) * 1.7, vRest.y * 0.16 ) ) * vn( vec2( ( vRest.x - vRest.z ) * 0.5, vRest.y * 0.05 + 4.0 ) ); diffuseColor.rgb *= 1.0 - 0.55 * smoothstep( 0.32, 0.75, st ); diffuseColor.rgb *= mix( vec3( 0.62, 0.58, 0.54 ), vec3( 1.0 ), smoothstep( 0.1, 1.5 + mac, vRest.y ) ); }
          float dusty = vMoved * ( 0.25 + 0.5 * mac ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.335, 0.3 ), dusty * ( li == 5 ? 0.25 : 0.62 ) );`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp( coated ? 0.34 + 0.12 * mac : tn.b, 0.05, 1.0 ); roughnessFactor = mix( roughnessFactor, 0.95, dusty );`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = coated ? 0.65 * ( 1.0 - dusty ) : li == 13 ? 0.35 * ( 1.0 - dusty ) : 0.0;`)
        .replace('#include <normal_fragment_maps>', `if ( !coated ) { vec3 q0 = dFdx( -vViewPosition ), q1 = dFdy( -vViewPosition ); vec2 d0 = dFdx( vU ), d1 = dFdy( vU ); vec3 c1 = cross( q1, normal ), c0 = cross( normal, q0 ); vec3 tT = c1 * d0.x + c0 * d1.x, tB = c1 * d0.y + c0 * d1.y; float dt = max( dot( tT, tT ), dot( tB, tB ) ); float sc = dt == 0.0 ? 0.0 : inversesqrt( dt ); vec2 nm = tn.xy * 2.0 - 1.0; nm *= li == 5 ? 1.7 : 1.15; normal = normalize( tT * sc * nm.x + tB * sc * nm.y + normal * sqrt( max( 0.05, 1.0 - dot( nm, nm ) ) ) ); }`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vC.rgb * vD.z / 32.0 * ( 1.0 - vMoved );`)
        .replace('#include <aomap_fragment>', `gIn = ins ? mix( 0.3, 0.85, vMoved ) : 1.0; gIn *= vC.a; reflectedLight.indirectDiffuse *= gIn; reflectedLight.indirectSpecular *= gIn * ( ins ? 0.55 : 1.0 );`);
    });
    const d = (this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })); d.onBeforeCompile = (s) => { xfv(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position, nn = vec3( 0.0, 1.0, 0.0 ); place( transformed, nn );`); }; d.customProgramCacheKey = () => 'bldDepth';
    const g = (this.gmat = new THREE.MeshStandardMaterial({ roughness: 0.04, metalness: 0, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1 }));
    this.e.setup(g, 'glass', (s) => {
      xfv(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aData, aCol; varying vec4 vC; flat varying vec4 vD; varying vec3 vRest;`).replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal, placed = position; place( placed, objectNormal ); vD = aData; vC = aCol; vRest = position;`).replace('#include <begin_vertex>', `vec3 transformed = placed;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vC; flat varying vec4 vD; varying vec3 vRest; varying float vMoved;\n${NOISE}${CUT}`)
        .replace('#include <map_fragment>', `if ( cutaway( vFogW ) ) discard; diffuseColor.rgb = vC.rgb * 0.05;`)
        .replace('#include <normal_fragment_maps>', `normal = normalize( normal + 0.012 * ( vec3( vn( vRest.xy * 0.9 + vRest.z ), vn( vRest.yz * 0.9 + vRest.x ), vn( vRest.zx * 0.9 + vRest.y ) ) - 0.5 ) );`)
        .replace('#include <opaque_fragment>', `float fr = 0.05 + 0.95 * pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 5.0 ); float up = vD.y; float tintA = mix( 0.12, 0.62, up ) ; vec3 refl = ( reflectedLight.indirectSpecular + reflectedLight.directSpecular ) * mix( 1.6, 5.2, up );
          float grime = smoothstep( 0.45, 0.8, fbm( vRest.xy * 1.3 + vRest.zz ) ) * 0.06; vec3 lit = vD.z > 0.5 && vMoved < 0.5 ? vec3( 1.0, 0.62, 0.28 ) * 0.5 : vec3( 0.0 );
          outgoingLight = refl + ( vC.rgb * 0.05 * tintA + grime * 0.25 ) + lit * 0.28; gl_FragColor = vec4( outgoingLight, clamp( tintA + fr * 0.6 + grime, 0.0, 0.96 ) );`)
        .replace('#include <premultiplied_alpha_fragment>', '');
    });
  }
  /** Build one building's meshes (called in slices so loading can show progress). */
  build(b) {
    const C = this.city.chunks, B = new Buf(b.count * 80), G = new Buf(4096), flat = b.style === 'tower';
    for (let i = b.first; i < b.first + b.count; i++) {
      const c = C[i];
      if (c.k === K.GLASS) { const A = AX[c.orient], P = c.p, tw = b.style === 'tower' ? 255 : b.style === 'office' ? 190 : 0; for (const s of [1]) { const k = P.map((p) => G.v(c.x + A.U[0] * p[0] + A.V[0] * p[1], c.y + A.U[1] * p[0] + A.V[1] * p[1], c.z + A.U[2] * p[0] + A.V[2] * p[1], A.W[0] * s, A.W[1] * s, A.W[2] * s, 0, 0, i, 15, tw / 255, c.lit, c.tint[0], c.tint[1], c.tint[2])); G.t(k[0], k[1], k[2]); G.t(k[0], k[2], k[3]); } continue; }
      if (c.k === K.FURN) furniture(B, c); else if (c.roof) rooftop(B, c); else piece(B, c, flat);
    }
    const bs = new THREE.Sphere(new THREE.Vector3(b.x, b.H / 2, b.z), Math.hypot(b.W / 2 + 2, b.D / 2 + 2, b.H / 2 + 9));
    const m = new THREE.Mesh(B.geometry(), this.mat); m.geometry.boundingSphere = bs.clone(); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.depth; m.matrixAutoUpdate = false; this.e.scene.add(m); this.opaque.push(m); this.verts += B.n; this.tris = (this.tris || 0) + B.ni / 3;
    if (G.n) { const g = new THREE.Mesh(G.geometry(), this.gmat); g.geometry.boundingSphere = bs.clone(); g.receiveShadow = true; g.matrixAutoUpdate = false; g.renderOrder = 10; this.e.scene.add(g); this.glass.push(g); } else this.glass.push(null);
  }
  gone(list) { const D = this.data; for (const i of list) { const o = i * 16; D[o + 3] = 2; this.dirty[i >> 7] = 1; } }
  /** Feed one physics tick: ids + transforms of every piece that moved. */
  tick(t, ids, xf, n) {
    const D = this.data, C = this.city.chunks, NC = C.length;
    for (const i of this.last) if (this.stamp[i] !== t) { const o = i * 16; for (let k = 0; k < 3; k++) { D[o + 8 + k] = D[o + k]; } for (let k = 4; k < 8; k++) D[o + 8 + k] = D[o + k]; this.dirty[i >> 7] = 1; }
    const now = [];
    for (let j = 0; j < n; j++) {
      const i = ids[j]; if (i >= NC) continue; const o = i * 16, s = j * 7, c = C[i]; if (D[o + 3] > 1.5) continue; now.push(i); this.stamp[i] = t; this.dirty[i >> 7] = 1;
      if (D[o + 3] < 0.5) { D[o + 8] = D[o + 9] = D[o + 10] = D[o + 12] = D[o + 13] = D[o + 14] = 0; D[o + 15] = 1; this.wake(c.b); } else for (let k = 0; k < 8; k++) if (k !== 3) D[o + 8 + k] = D[o + k];
      const qx = xf[s + 3], qy = xf[s + 4], qz = xf[s + 5], qw = xf[s + 6], x = c.x, y = c.y, z = c.z, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
      D[o] = xf[s] - (x + qw * tx + qy * tz - qz * ty); D[o + 1] = xf[s + 1] - (y + qw * ty + qz * tx - qx * tz); D[o + 2] = xf[s + 2] - (z + qw * tz + qx * ty - qy * tx); D[o + 3] = 1; D[o + 4] = qx; D[o + 5] = qy; D[o + 6] = qz; D[o + 7] = qw;
      if (qx * D[o + 12] + qy * D[o + 13] + qz * D[o + 14] + qw * D[o + 15] < 0) for (let k = 12; k < 16; k++) D[o + k] = -D[o + k];
    }
    this.last = now;
  }
  wake(b) { const m = this.opaque[b]; if (m && !m.woke) { m.woke = 1; m.geometry.boundingSphere.radius += 45; if (this.glass[b]) this.glass[b].geometry.boundingSphere.radius += 45; } }
  upload(alpha) {
    this.uni.uAlpha.value = alpha; const R = this.e.renderer, gl = R.getContext(); let any = false; for (let y = 0; y < this.H; y++) if (this.dirty[y]) { any = true; break; } if (!any) return;
    const t = R.properties.get(this.tex).__webglTexture; R.state.activeTexture(gl.TEXTURE0); R.state.bindTexture(gl.TEXTURE_2D, t); const px = (k, v) => R.state.pixelStorei ? R.state.pixelStorei(k, v) : gl.pixelStorei(k, v); px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); px(gl.UNPACK_ALIGNMENT, 4); px(gl.UNPACK_ROW_LENGTH, 0); px(gl.UNPACK_SKIP_ROWS, 0); px(gl.UNPACK_SKIP_PIXELS, 0);
    for (let y = 0; y < this.H; y++) if (this.dirty[y]) { let e = y; while (e < this.H && this.dirty[e]) this.dirty[e++] = 0; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, this.W, e - y, gl.RGBA, gl.FLOAT, this.data, y * this.W * 4); y = e; }
  }
  reset() { const D = this.data; for (let i = 0; i < this.city.chunks.length; i++) D[i * 16 + 3] = 0; this.dirty.fill(1); this.last = []; this.stamp.fill(-1); }
}
