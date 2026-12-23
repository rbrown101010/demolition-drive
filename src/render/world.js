import * as THREE from 'three';
import { MAP, BASE_Y, blockCenter, BLOCK_HALF } from '../shared/defs.js';
import { shared, NOISE } from './engine.js';
import { Far } from './far.js';
import { SCALE } from './matlib.js';
import { CUT } from './buildings.js';

const I = MAP.island;
export class World {
  constructor(engine, city, tex) { this.e = engine; this.city = city; this.tex = tex; this.decals(); this.ground(); this.ramps(); this.seawall(); this.far = new Far(engine); }

  // ---- marks that stay on the ground: tyre rubber and scorching (red), settled dust (green) ----
  decals() {
    const S = 4096, rt = (this.decalRT = new THREE.WebGLRenderTarget(S, S, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
    const cam = (this.dCam = new THREE.OrthographicCamera(-I, I, I, -I, 0, 10)); cam.position.set(0, 5, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    this.dMax = 512; const g = (this.dGeo = new THREE.BufferGeometry()); this.dPos = new Float32Array(this.dMax * 12); this.dUv = new Float32Array(this.dMax * 8); this.dC = new Float32Array(this.dMax * 16); const ix = []; for (let i = 0; i < this.dMax; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.dPos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.dUv, 2)); g.setAttribute('c', new THREE.BufferAttribute(this.dC, 4)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 c; varying vec4 vC; varying vec2 vU; varying vec2 vW; void main(){ vC=c; vU=uv; vW=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `${NOISE} varying vec4 vC; varying vec2 vU, vW; void main(){ float a; if ( vC.z > 0.5 ) { float r = length( vU ); a = smoothstep( 1.0, 0.0, r + 0.55 * ( fbm( vW * vC.w ) - 0.5 ) ); a *= a; } else { a = smoothstep( 1.0, 0.72, abs( vU.x ) ) * ( 0.65 + 0.35 * step( 0.5, fract( vU.x * 2.5 ) ) ) * ( 0.7 + 0.5 * vn( vW * 7.0 ) ); } gl_FragColor = vec4( vC.x * a, vC.y * a, 0.0, 1.0 ); }` });
    this.dMesh = new THREE.Mesh(g, m); this.dMesh.frustumCulled = false; this.dScene = new THREE.Scene(); this.dScene.add(this.dMesh); this.dN = 0;
    this.clearDecals();
  }
  clearDecals() { const R = this.e.renderer, o = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(); R.setRenderTarget(this.decalRT); R.setClearColor(0, 1); R.clear(true, false, false); R.setRenderTarget(o); R.setClearColor(c, a); }
  quad(p, u, c) { if (this.dN >= this.dMax) return; const i = this.dN++; for (let k = 0; k < 4; k++) { this.dPos[i * 12 + k * 3] = p[k][0]; this.dPos[i * 12 + k * 3 + 1] = 0; this.dPos[i * 12 + k * 3 + 2] = p[k][1]; this.dUv[i * 8 + k * 2] = u[k][0]; this.dUv[i * 8 + k * 2 + 1] = u[k][1]; this.dC.set(c, i * 16 + k * 4); } }
  skid(x0, z0, x1, z1, w, s) { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.02) return; const nx = -dz / L * w, nz = dx / L * w; this.quad([[x0 - nx, z0 - nz], [x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz]], [[-1, 0], [1, 0], [1, 1], [-1, 1]], [s, 0, 0, 0]); }
  blob(x, z, r, dark, dust, f = 1) { this.quad([[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], [[-1, -1], [1, -1], [1, 1], [-1, 1]], [dark, dust, 1, f]); }
  flushDecals() {
    if (!this.dN) return; const g = this.dGeo; g.setDrawRange(0, this.dN * 6); for (const k of ['position', 'uv', 'c']) g.attributes[k].needsUpdate = true; this.dN = 0;
    const R = this.e.renderer, o = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; R.setRenderTarget(this.decalRT); R.render(this.dScene, this.dCam); R.setRenderTarget(o); R.autoClear = ac;
  }

  // ---- streets, kerbs, pavements, park ----
  ground() {
    const P = [], N = [], ix = []; const q = (a, b, c, d) => { const n = P.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m); for (const p of [a, b, c, d]) { P.push(...p); N.push(m[0] / l, m[1] / l, m[2] / l); } ix.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const slab = (x0, z0, x1, z1, y0, y1, a) => { q([x0 + a, y1, z1 - a], [x1 - a, y1, z1 - a], [x1 - a, y1, z0 + a], [x0 + a, y1, z0 + a]); q([x0 - a, y0, z1 + a], [x1 + a, y0, z1 + a], [x1 - a, y1, z1 - a], [x0 + a, y1, z1 - a]); q([x1 + a, y0, z0 - a], [x0 - a, y0, z0 - a], [x0 + a, y1, z0 + a], [x1 - a, y1, z0 + a]); q([x1 + a, y0, z1 + a], [x1 + a, y0, z0 - a], [x1 - a, y1, z0 + a], [x1 - a, y1, z1 - a]); q([x0 - a, y0, z0 - a], [x0 - a, y0, z1 + a], [x0 + a, y1, z1 - a], [x0 + a, y1, z0 + a]); };
    const cells = 8; for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) { const a = -I + 2 * I * i / cells, b = -I + 2 * I * (i + 1) / cells, c = -I + 2 * I * j / cells, d = -I + 2 * I * (j + 1) / cells; q([a, 0, d], [b, 0, d], [b, 0, c], [a, 0, c]); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = blockCenter(i), z = blockCenter(j), h = BLOCK_HALF; slab(x - h, z - h, x + h, z + h, 0, BASE_Y, 0.1); }
    const o = MAP.half + MAP.road / 2; slab(-I, o, I, I, 0, BASE_Y, 0.1); slab(-I, -I, I, -o, 0, BASE_Y, 0.1); slab(-I, -o + 0.3, -o, o - 0.3, 0, BASE_Y, 0.1); slab(o, -o + 0.3, I, o - 0.3, 0, BASE_Y, 0.1);
    for (const [a, b] of [[[-I, I], [I, I]], [[I, I], [I, -I]], [[I, -I], [-I, -I]], [[-I, -I], [-I, I]]]) q([a[0], -6, a[1]], [b[0], -6, b[1]], [b[0], BASE_Y, b[1]], [a[0], BASE_Y, a[1]]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(ix);
    const kinds = new Float32Array(16); for (const [i, j, k] of [[0, 0, 2], [3, 1, 2], [0, 3, 2], [3, 3, 2], [0, 2, 2], [2, 2, 1]]) kinds[i * 4 + j] = k;
    const m = new THREE.MeshStandardMaterial({ roughness: 1 }), U = { tA: { value: this.tex.a }, tN: { value: this.tex.n }, tDecal: { value: this.decalRT.texture }, uKind: { value: kinds } };
    this.e.setup(m, 'ground', (s) => {
      Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform mediump sampler2DArray tA, tN; uniform sampler2D tDecal; uniform float uKind[16]; ${NOISE}
        vec3 L( float l, vec2 p, float k ) { return texture( tA, vec3( p * k, l ) ).rgb; } vec3 Nn( float l, vec2 p, float k ) { return texture( tN, vec3( p * k, l ) ).xyz; }
        float band( float x, float c, float w ) { float a = fwidth( x ) * 0.75 + 0.004; return smoothstep( w + a, w - a, abs( x - c ) ); }`)
        .replace('#include <map_fragment>', `
          vec3 W = vFogW; vec2 p = W.xz; float H2 = ${MAP.half.toFixed(1)}, PTC = 74.0; vec2 rc = mod( p + H2 + PTC * 0.5, PTC ) - PTC * 0.5; vec2 ar = abs( rc ); bool up = W.y > 0.02;
          float mac = fbm( p * 0.055 ), mid = fbm( p * 0.6 + 9.0 ); vec3 col, nn; float rough; float wet = 0.0;
          if ( !up ) {
            vec3 a = L( 16.0, p, 0.3 ), b = L( 20.0, p.yx, 0.21 ); float cr = smoothstep( 0.5, 0.68, fbm( p * 0.13 + 31.0 ) ); col = mix( a, b, cr ) * ( 0.72 + 0.62 * mac ); nn = mix( Nn( 16.0, p, 0.3 ), Nn( 20.0, p.yx, 0.21 ), cr ); rough = nn.z;
            float patch0 = step( 0.86, h21( floor( p / vec2( 5.3, 3.7 ) + 0.5 * h21( floor( p.yy / 3.7 ) ) ) ) ); col *= 1.0 - 0.22 * patch0;
            vec2 q = ar.x < ar.y ? rc : rc.yx; vec2 aq = abs( q ); // q.x across the road, q.y along it
            bool cross2 = ar.x < 7.6 && ar.y < 7.6; float wear = smoothstep( 0.28, 0.62, fbm( p * 2.6 ) * 0.7 + mid * 0.45 );
            col *= 1.0 - 0.16 * ( band( aq.x, 1.4, 0.35 ) + band( aq.x, 3.0, 0.35 ) ) * ( cross2 ? 0.0 : 1.0 );
            float white = 0.0, yel = 0.0;
            if ( !cross2 ) {
              if ( aq.y > 12.4 ) { yel = band( aq.x, 0.17, 0.055 ); white = band( aq.x, 5.05, 0.05 ) * step( 0.35, fract( q.y / 6.4 ) ); }
              white = max( white, step( 8.3, aq.y ) * step( aq.y, 11.0 ) * step( aq.x, 7.0 ) * smoothstep( 0.0, 0.06, 0.25 - abs( fract( q.x / 1.0 ) - 0.5 ) ) );
              float side = ( ar.x < ar.y ? 1.0 : -1.0 ) * sign( q.y ) * q.x; white = max( white, step( 0.3, side ) * step( side, 6.9 ) * band( aq.y, 12.0, 0.2 ) );
            }
            col = mix( col, vec3( 0.62, 0.61, 0.57 ), white * wear * 0.85 ); col = mix( col, vec3( 0.62, 0.38, 0.055 ), yel * wear * 0.9 ); rough = mix( rough, 0.6, max( white, yel ) * wear );
            vec2 mh = abs( fract( ( p + vec2( 1.9, 11.0 ) ) / vec2( 74.0, 37.0 ) + 0.5 ) - 0.5 ) * vec2( 74.0, 37.0 ); float md = length( mh ); if ( md < 0.36 ) { col = vec3( 0.07 ) * ( 0.7 + 0.6 * step( 0.5, fract( atan( mh.y, mh.x ) * 4.0 ) ) * step( 0.1, fract( md * 9.0 ) ) ); rough = 0.45; }
            wet = smoothstep( 0.56, 0.7, fbm( p * 0.16 + 3.7 ) + 0.10 * smoothstep( 5.0, 7.4, aq.x ) + 0.04 * mid );
          } else {
            ivec2 bi = ivec2( clamp( floor( ( p + H2 ) / PTC ), 0.0, 3.0 ) ); vec2 bl = p - ( -H2 + PTC * ( vec2( bi ) + 0.5 ) ); float e = ${BLOCK_HALF.toFixed(1)} - max( abs( bl.x ), abs( bl.y ) ); bool edge = max( abs( p.x ), abs( p.y ) ) > H2 + 7.0; float kind = edge ? 3.0 : uKind[ bi.x * 4 + bi.y ];
            vec3 a = L( 17.0, p, 0.27 ); vec2 jt = abs( fract( p / 1.5 ) - 0.5 ) * 1.5; float jn = smoothstep( 0.012, 0.03, 0.75 - max( jt.x, jt.y ) );
            col = a * ( 0.8 + 0.4 * h21( floor( p / 1.5 ) ) * 0.5 + 0.2 * mac ) * mix( 0.5, 1.0, jn ); nn = Nn( 17.0, p, 0.27 ); rough = nn.z;
            if ( edge ) { // promenade: planted verge, cycle path, and pale stone laid in bands up to the wall
              float d = ${I.toFixed(1)} - max( abs( p.x ), abs( p.y ) ), al = abs( p.x ) > abs( p.y ) ? p.y : p.x, gap = abs( mod( al + H2 + 37.0, 74.0 ) - 37.0 ); vec2 sl = vec2( al / 1.2 + 0.5 * floor( d / 0.6 ), d / 0.6 ), sf = abs( fract( sl ) - 0.5 ); float bandy = band( abs( fract( al / 7.4 ) - 0.5 ) * 7.4, 0.0, 0.62 ), sj = smoothstep( 0.49, 0.475, sf.x ) * smoothstep( 0.48, 0.45, sf.y );
              col = L( 17.0, p.yx, 0.21 ) * vec3( 1.10, 1.03, 0.93 ) * ( 0.72 + 0.34 * h21( floor( sl ) ) + 0.22 * mac ) * mix( 0.62, 1.0, sj ) * mix( 1.0, 0.56, bandy ); nn = Nn( 17.0, p.yx, 0.21 ); rough = nn.z;
              float verge = smoothstep( 0.06, 0.0, abs( d - 10.4 ) - 1.15 ) * smoothstep( 9.0, 9.1, gap ), kerbs = smoothstep( 0.06, 0.0, abs( abs( d - 10.4 ) - 1.24 ) - 0.08 ) * smoothstep( 8.9, 9.0, gap ); vec3 turf = L( 18.0, p, 0.3 ) * mix( vec3( 0.55, 0.75, 0.42 ), vec3( 1.0, 0.95, 0.66 ), mac ) * 0.95; col = mix( col, turf, verge ); nn = mix( nn, Nn( 18.0, p, 0.3 ), verge ); rough = mix( rough, 0.95, verge ); col = mix( col, L( 4.0, p, 0.35 ) * 0.95, kerbs );
              float lane = smoothstep( 0.03, 0.0, abs( d - 7.4 ) - 1.3 ), ln = lane * max( band( abs( d - 7.4 ), 1.18, 0.05 ), band( d, 7.4, 0.05 ) * step( 0.5, fract( al / 3.0 ) ) ); col = mix( col, L( 16.0, p, 0.3 ) * vec3( 1.25, 0.86, 0.74 ) * ( 0.9 + 0.5 * mac ), lane ); nn = mix( nn, Nn( 16.0, p, 0.3 ), lane ); col = mix( col, vec3( 0.6, 0.59, 0.55 ), ln * 0.8 * smoothstep( 0.3, 0.6, mid + 0.2 ) );
              if ( d < 0.7 ) col = L( 4.0, p, 0.3 ) * 0.9; }
            else if ( e > ${MAP.walk.toFixed(1)} && kind > 0.5 ) {
              if ( kind < 1.5 ) { float path = min( abs( abs( bl.x ) - 9.0 ), abs( bl.y - 3.0 * sin( bl.x * 0.13 ) ) ); float gr = smoothstep( 1.25, 1.55, path + 0.3 * ( mid - 0.5 ) ); vec3 g = L( 18.0, p, 0.3 ) * mix( vec3( 0.55, 0.75, 0.42 ), vec3( 1.05, 1.0, 0.7 ), mac ) * 0.95; col = mix( L( 5.0, p, 0.4 ) * 1.05, g, gr ); nn = mix( Nn( 5.0, p, 0.4 ), Nn( 18.0, p, 0.3 ), gr ); rough = 0.95; }
              else { col = L( 16.0, p, 0.3 ) * ( 0.85 + 0.6 * mac ); nn = Nn( 16.0, p, 0.3 ); rough = nn.z; float oil = smoothstep( 0.62, 0.8, fbm( p * 0.9 + 70.0 ) ); col *= 1.0 - 0.5 * oil;
                if ( bi.x == 3 && bi.y == 1 && bl.x > 5.0 ) { float ln = band( abs( bl.x - 16.2 ), 4.7, 2.3 ) * band( fract( ( bl.y + 20.2 ) / 6.4 * 2.0 ) * 3.2, 1.6, 0.05 ); col = mix( col, vec3( 0.6 ), ln * 0.75 ); } }
            } else if ( e > ${MAP.walk.toFixed(1)} ) { col = L( 17.0, p.yx, 0.21 ) * vec3( 1.06, 1.0, 0.92 ) * ( 0.75 + 0.45 * mac ); nn = Nn( 17.0, p.yx, 0.21 ); rough = nn.z; }
            if ( !edge && e < 0.28 ) { col = L( 4.0, p, 0.35 ) * vec3( 1.0, 0.98, 0.94 ); float cj = abs( fract( ( abs( bl.x ) > abs( bl.y ) ? p.y : p.x ) / 2.0 ) - 0.5 ); col *= smoothstep( 0.0, 0.01, 0.497 - cj ) * 0.4 + 0.6; }
            float gum = smoothstep( 0.78, 0.84, vn( p * 5.0 ) ) * 0.15; col *= 1.0 - gum; col *= 0.82 + 0.36 * mid;
            wet = 0.55 * smoothstep( 0.6, 0.74, fbm( p * 0.16 + 3.7 ) ) * ( kind > 0.5 && kind < 1.5 ? 0.0 : 1.0 );
          }
          vec2 dk = texture2D( tDecal, vec2( p.x, -p.y ) / ${(2 * I).toFixed(1)} + 0.5 ).rg; float du = clamp( dk.g * 1.35 * ( 0.5 + mid ), 0.0, 0.94 );
          col *= mix( 1.0, 0.22, min( 1.0, dk.r ) ); col = mix( col, vec3( 0.37, 0.345, 0.31 ) * ( 0.8 + 0.4 * mid ), du ); wet *= 1.0 - du;
          col *= mix( 1.0, 0.52, wet ); rough = mix( rough, 0.94, du ); rough = mix( rough, 0.035, wet * wet ); diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rough, 0.03, 1.0 );')
        .replace('#include <normal_fragment_maps>', `if ( vFogW.y > -0.05 ) { vec2 nm = ( nn.xy * 2.0 - 1.0 ) * ( 1.0 - 0.97 * wet ); vec3 wn = normalize( vec3( nm.x, 1.6, -nm.y ) ); vec3 gn = inverseTransformDirection( normal, viewMatrix ); if ( gn.y > 0.8 ) normal = normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz ); }`);
    });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.e.scene.add(mesh); this.groundMesh = mesh;
  }

  ramps() {
    const P = [], N = [], C = [], ix = [], box = (a, b, w, col) => { // beam between two points
      const d = new THREE.Vector3().subVectors(b, a), L = d.length(); d.divideScalar(L); const s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), t = new THREE.Vector3().crossVectors(s, d);
      for (const [n, q] of [[s, t], [t, s.clone().negate()], [s.clone().negate(), t.clone().negate()], [t.clone().negate(), s]]) { const k = P.length / 3; for (const [e, z] of [[a, -1], [b, -1], [b, 1], [a, 1]]) { P.push(e.x + n.x * w + q.x * w * z, e.y + n.y * w + q.y * w * z, e.z + n.z * w + q.z * w * z); N.push(n.x, n.y, n.z); C.push(...col, 0); } ix.push(k, k + 2, k + 1, k, k + 3, k + 2); }
    };
    const steel = [0.42, 0.11, 0.045], V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const r of this.city.ramps) {
      const big = r.kind === 'big', n = big ? 24 : 10, dx = -Math.sin(r.dir), dz = -Math.cos(r.dir), sx = -dz, sz = dx, w = r.w / 2, ex = big ? 1.6 : 1.35, base = Math.abs(r.x) % 74 > 7.5 && big && Math.abs(r.z) < MAP.half ? BASE_Y : 0, Y = (t) => base + r.h * Math.pow(t, ex), M2 = big ? 12 : 6;
      const Yp = (t) => { const f = t * M2, i = Math.min(M2 - 1, Math.floor(f)); return Y(i / M2) + (Y((i + 1) / M2) - Y(i / M2)) * (f - i); }, at = (t, s, y) => V(r.x + dx * r.len * t + sx * w * s, y, r.z + dz * r.len * t + sz * w * s);
      for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, y0 = Yp(a) + 0.004, y1 = Yp(b) + 0.004, nn = V(-dx * (y1 - y0), r.len / n, -dz * (y1 - y0)).normalize(), k = P.length / 3; for (const [t, s, y] of [[a, -1, y0], [a, 1, y0], [b, 1, y1], [b, -1, y1]]) { const p = at(t, s, y); P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); C.push(t * r.len, s * w, w, 1); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); const k2 = P.length / 3; for (const [t, s, y] of [[a, -1, y0], [a, 1, y0], [b, 1, y1], [b, -1, y1]]) { const p = at(t, s, y - 0.12); P.push(p.x, p.y, p.z); N.push(-nn.x, -nn.y, -nn.z); C.push(0.1, 0.09, 0.08, 0); } ix.push(k2, k2 + 2, k2 + 1, k2, k2 + 3, k2 + 2); }
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) box(at(i / n, s, Yp(i / n) - 0.1), at((i + 1) / n, s, Yp((i + 1) / n) - 0.1), 0.11, steel);
      for (let i = 1; i <= n; i += big ? 1 : 3) box(at(i / n, -1, Yp(i / n) - 0.16), at(i / n, 1, Yp(i / n) - 0.16), 0.06, steel);
      if (big) { const L = []; for (let t = 0.45; t <= 1.0; t += 0.27) if (Yp(t) - 0.4 >= 1) L.push(t); for (const t of L) { for (const s of [-1, 1]) box(at(t, s * (w - 0.3) / w, base), at(t, s * (w - 0.3) / w, Yp(t) - 0.2), 0.14, steel); const h = Yp(t) - 0.3, m = Math.max(1, Math.round(h / 3)); for (let i = 0; i < m; i++) { box(at(t, -0.92, base + h * i / m), at(t, 0.92, base + h * (i + 1) / m), 0.045, steel); box(at(t, 0.92, base + h * i / m), at(t, -0.92, base + h * (i + 1) / m), 0.045, steel); } } for (let i = 0; i + 1 < L.length; i++) for (const s of [-0.92, 0.92]) { box(at(L[i], s, base + 0.3), at(L[i + 1], s, Yp(L[i + 1]) - 0.5), 0.055, steel); box(at(L[i], s, Yp(L[i]) - 0.4), at(L[i + 1], s, base + 0.3), 0.055, steel); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(ix);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }), U = { tA: { value: this.tex.a }, tN: { value: this.tex.n }, uCar: shared.uCar, uCut: shared.uCut };
    this.e.setup(m, 'ramp', (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC; varying vec4 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aC;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform mediump sampler2DArray tA, tN; varying vec4 vC; ${NOISE}${CUT}`).replace('#include <map_fragment>', `if ( cutaway( vFogW ) ) discard; float rr = 0.55; if ( vC.w > 0.5 ) { vec3 wd = texture( tA, vec3( vC.yx * vec2( 0.42, 0.42 ), 7.0 ) ).rgb; float pl = abs( fract( vC.x / 0.24 ) - 0.5 ); diffuseColor.rgb = wd * vec3( 0.9, 0.86, 0.8 ) * ( 0.7 + 0.5 * h21( vec2( floor( vC.x / 0.24 ), 3.0 ) ) ) * smoothstep( 0.0, 0.05, 0.49 - pl ); float ed = vC.z - abs( vC.y ); if ( ed < 0.45 ) { float st = step( 0.5, fract( ( vC.x + ed ) / 1.1 ) ); diffuseColor.rgb = mix( vec3( 0.03 ), vec3( 0.85, 0.52, 0.03 ), st ) * ( 0.7 + 0.4 * fbm( vC.xy * 3.0 ) ); } rr = 0.75; } else { diffuseColor.rgb = vC.rgb * ( 0.6 + 0.8 * fbm( vFogW.xy * 2.0 + vFogW.zz ) ); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rr;');
    });
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.e.scene.add(mesh);
  }

  // ---- parapet round the island: keeps slides on the map, ramps still clear it ----
  seawall() {
    const P = [], N = [], U = [], ix = [], q = (a, b, c, d, n, u) => { const k = P.length / 3; for (const p of [a, b, c, d]) P.push(...p); for (let i = 0; i < 4; i++) N.push(...n); U.push(...u.flat()); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const w1 = I + 0.05, w0 = I - 0.75, h = 1.05, prof = [[w0 - 0.1, 0.1], [w0, 0.3], [w0, h - 0.22], [w0 - 0.1, h - 0.16], [w0 - 0.1, h], [w1 + 0.1, h], [w1 + 0.1, h - 0.16], [w1, h - 0.22], [w1, -6]];
    const S = 48; for (const [fx, fz, sx, sz] of [[0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]]) { let v = 0; for (let j = 0; j + 1 < prof.length; j++) { const [a, ya] = prof[j], [b, yb] = prof[j + 1], L = Math.hypot(b - a, yb - ya), no = -(yb - ya) / L, ny = (b - a) / L, n = [fx * no, ny, fz * no]; for (let i = 0; i < S; i++) { const e0 = i / S * 2 - 1, e1 = (i + 1) / S * 2 - 1, pt = (r, y, e) => [fx * r + sx * r * e, y, fz * r + sz * r * e]; q(pt(a, ya, e0), pt(a, ya, e1), pt(b, yb, e1), pt(b, yb, e0), n, [[e0 * I, v], [e1 * I, v], [e1 * I, v + L], [e0 * I, v + L]]); } v += L; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(ix);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), T = { tA: { value: this.tex.a } };
    this.e.setup(m, 'seawall', (s) => { Object.assign(s.uniforms, T); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = aU;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform mediump sampler2DArray tA; varying vec2 vQ; ${NOISE}`).replace('#include <map_fragment>', `float jn = abs( fract( vQ.x / 6.0 ) - 0.5 ) * 6.0; diffuseColor.rgb = texture( tA, vec3( vQ * 0.3, 4.0 ) ).rgb * vec3( 1.04, 1.0, 0.93 ) * ( 0.7 + 0.45 * fbm( vQ * vec2( 0.7, 0.25 ) ) ) * smoothstep( 0.0, 0.05, 2.985 - jn + 0.03 ) * mix( 0.35, 1.0, smoothstep( -3.3, -1.6, vFogW.y ) );`); });
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.e.scene.add(mesh);
  }
}
