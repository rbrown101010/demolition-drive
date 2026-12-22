export function mulberry(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  return f;
}
export const hash3 = (a, b, c) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) || 1;
};
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// Convex polygon clipping that remembers which cut produced every edge.
// poly: {p:[[u,v],...], e:[label,...]} where e[i] labels the edge p[i] -> p[i+1].
export function clipHalf(poly, nx, ny, d, label) {
  const P = poly.p, E = poly.e, n = P.length;
  const op = [], oe = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const da = nx * a[0] + ny * a[1] - d, db = nx * b[0] + ny * b[1] - d;
    if (da <= 0) {
      op.push(a);
      if (db <= 0) oe.push(E[i]);
      else {
        oe.push(E[i]);
        const t = da / (da - db);
        op.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        oe.push(label);
      }
    } else if (db <= 0) {
      const t = da / (da - db);
      op.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      oe.push(E[i]);
    }
  }
  // drop degenerate edges
  const rp = [], re = [];
  for (let i = 0; i < op.length; i++) {
    const a = op[i], b = op[(i + 1) % op.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-4) { rp.push(a); re.push(oe[i]); }
  }
  return { p: rp, e: re };
}
export function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return a / 2;
}
export function polyCentroid(p) {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length], c = p[i][0] * q[1] - q[0] * p[i][1];
    a += c; x += (p[i][0] + q[0]) * c; y += (p[i][1] + q[1]) * c;
  }
  return [x / (3 * a), y / (3 * a)];
}

// edge label encoding: 0 = structural joint (hidden, broken face), 1 = finished reveal,
// >=16 = crack shared by two pieces (sign tells the direction so both sides jag identically)
export const EDGE_JOINT = 0, EDGE_FINISH = 1;

let regionCounter = 1;
export const resetRegions = () => { regionCounter = 1; };
export function fractureRect(u0, v0, u1, v1, edges, target, rng, fu, fv) {
  const w = u1 - u0, h = v1 - v0;
  const base = { p: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], e: edges.slice() };
  const region = regionCounter++;
  const nu = fu || Math.max(1, Math.round(w / target)), nv = fv || Math.max(1, Math.round(h / target));
  if (nu * nv === 1) return [base];
  const S = [];
  const stag = rng() < 0.5 ? 0.22 : -0.22;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const su = u0 + (i + 0.5 + (nv > 1 ? (j % 2 ? stag : -stag) : 0) + rng.range(-0.2, 0.2)) * w / nu;
    const sv = v0 + (j + 0.5 + rng.range(-0.22, 0.22) + (nv === 1 ? 0 : (i % 2 ? 0.1 : -0.1))) * h / nv;
    S.push([su, sv]);
  }
  const out = [];
  for (let i = 0; i < S.length; i++) {
    let c = base;
    for (let j = 0; j < S.length && c.p.length > 2; j++) {
      if (i === j) continue;
      const nx = S[j][0] - S[i][0], ny = S[j][1] - S[i][1];
      const mx = (S[j][0] + S[i][0]) / 2, my = (S[j][1] + S[i][1]) / 2;
      const id = 16 + (hash3(region, Math.min(i, j), Math.max(i, j)) & 0x3fffffff);
      c = clipHalf(c, nx, ny, nx * mx + ny * my, i < j ? id : -id);
    }
    if (c.p.length > 2 && polyArea(c.p) > 0.02) out.push(c);
  }
  return out;
}
