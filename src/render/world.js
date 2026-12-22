import * as THREE from 'three';
import { MAP, BASE_Y, WATER_Y, blockCenter, BLOCK_HALF } from '../shared/defs.js';
import { mulberry } from '../shared/util.js';
import { shared, NOISE, AIR, SUN } from './engine.js';
import { SCALE } from './matlib.js';
import { CUT } from './buildings.js';

const I = MAP.island;
export class World {
  constructor(engine, city, tex) { this.e = engine; this.city = city; this.tex = tex; this.decals(); this.ground(); this.water(); this.ramps(); this.seawall(); this.distance(); }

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
            if ( edge ) { col = L( 17.0, p.yx, 0.21 ) * vec3( 1.06, 1.0, 0.92 ) * ( 0.8 + 0.4 * mac ); nn = Nn( 17.0, p.yx, 0.21 ); rough = nn.z; float d = ${I.toFixed(1)} - max( abs( p.x ), abs( p.y ) ); if ( d < 0.7 ) col = L( 4.0, p, 0.3 ) * 0.9; }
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

  water() {
    const g = new THREE.CircleGeometry(4000, 64).rotateX(-Math.PI / 2), m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.012, 0.045, 0.055), roughness: 0.06, metalness: 0 });
    this.e.setup(m, 'water', (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nuniform float uTime; float wv( vec2 p ) { float t = uTime; return vn( p * 0.35 + vec2( t * 0.5, t * 0.3 ) ) * 0.55 + vn( p * 0.9 - vec2( t * 0.6, -t * 0.35 ) ) * 0.28 + vn( p * 2.3 + vec2( t * 0.9, t ) ) * 0.12; }`)
        .replace('#include <normal_fragment_maps>', `{ vec2 p = vFogW.xz; float d = length( vViewPosition ), a = 1.0 / ( 1.0 + d * 0.012 ), e = 0.12 + d * 0.002; float h0 = wv( p ); vec3 wn = normalize( vec3( ( h0 - wv( p + vec2( e, 0.0 ) ) ) / e * a * 0.8, 1.0, ( h0 - wv( p + vec2( 0.0, e ) ) ) / e * a * 0.8 ) ); normal = normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz ); roughnessFactor = mix( 0.07, 0.3, 1.0 - a ); float sh = max( abs( p.x ), abs( p.y ) ) - ${I.toFixed(1)}; diffuseColor.rgb += vec3( 0.05, 0.09, 0.08 ) * exp( -max( sh, 0.0 ) * 0.12 ) + 0.5 * smoothstep( 0.9, 0.2, sh + h0 * 1.4 ); }`);
    });
    const w = new THREE.Mesh(g, m); w.position.y = WATER_Y; w.updateMatrix(); w.matrixAutoUpdate = false; w.receiveShadow = false; this.e.scene.add(w);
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

  // ---- everything across the water: it is what makes a small island feel like the middle of a huge city ----
  distance() {
    const r = mulberry(77), P = [], N = [], T = [], ix = [];
    const box = (x, z, w, d, h, y0, k, seed) => { for (const [nx, nz, a, b] of [[0, 1, w, d], [1, 0, d, w], [0, -1, w, d], [-1, 0, d, w]]) { const n = P.length / 3; for (const [s, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + nx * w / 2 + nz * s * w / 2, y0 + y * h, z + nz * d / 2 - nx * s * d / 2); N.push(nx, 0, nz); T.push((s * 0.5 + 0.5) * a, y * h, seed, k); } ix.push(n, n + 1, n + 2, n, n + 2, n + 3); } const n = P.length / 3; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(x + a * w / 2, y0 + h, z + b * d / 2); N.push(0, 1, 0); T.push(0, 0, seed, 9); } ix.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const land = (x, z, rx, rz) => { const n = P.length / 3, m = 40; P.push(x, 1.2, z); N.push(0, 1, 0); T.push(0, 0, 0, 8); for (let i = 0; i <= m; i++) { const a = i / m * 6.2832, k = 0.85 + 0.15 * Math.sin(a * 3 + x) + 0.08 * Math.sin(a * 7 + z); P.push(x + Math.cos(a) * rx * k, 1.0, z + Math.sin(a) * rz * k); N.push(0, 1, 0); T.push(0, 0, 0, 8); if (i) ix.push(n, n + i + 1, n + i); } for (let i = 0; i <= m; i++) { const a = i / m * 6.2832, k = 0.85 + 0.15 * Math.sin(a * 3 + x) + 0.08 * Math.sin(a * 7 + z), c = P.length / 3; P.push(x + Math.cos(a) * rx * k, 1.0, z + Math.sin(a) * rz * k, x + Math.cos(a) * (rx * k + 7), -5, z + Math.sin(a) * (rz * k + 7)); N.push(Math.cos(a), 0.5, Math.sin(a), Math.cos(a), 0.5, Math.sin(a)); T.push(0, 0, 0, 7, 0, 0, 0, 7); if (i) ix.push(c - 2, c, c - 1, c, c + 1, c - 1); } };
    const districts = [[-560, -720, 420, 260, 1.25], [260, -860, 520, 280, 1.7], [900, -420, 330, 330, 1.0], [860, 330, 300, 420, 0.9], [240, 900, 560, 300, 1.35], [-520, 820, 360, 260, 0.8], [-900, 120, 300, 470, 1.5]];
    for (const [x, z, rx, rz, tall] of districts) {
      land(x, z, rx, rz); const n = Math.round(rx * rz / 1500); for (let i = 0; i < n; i++) { const a = r() * 6.2832, q = Math.sqrt(r()) * 0.86, bx = x + Math.cos(a) * rx * q * 0.86, bz = z + Math.sin(a) * rz * q * 0.86, c = 1 - q, w = r.range(16, 42), d = r.range(16, 42); let h = (14 + r() * 34 + Math.pow(r(), 5) * 90 + c * c * 95 * r()) * tall; if (r.chance(0.35)) h *= 0.45; const k = r.int(0, 4), s = Math.floor(r() * 1000); box(bx, bz, w, d, h, 0.5, k, s); if (h > 90 && r.chance(0.7)) { box(bx, bz, w * 0.68, d * 0.68, h * r.range(0.12, 0.3), h, k, s + 1); if (r.chance(0.5)) box(bx, bz, 1.6, 1.6, h * 0.3 + 24, h, 6, s); } }
    }
    { // suspension bridge
      const A = [-430, -470], B = [330, -545], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L; const seg = (x0, y0, z0, x1, y1, z1, w, h, k) => { const n = P.length / 3; const px = -uz * w / 2, pz = ux * w / 2; for (const [s, t] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const nx = t * -uz * (Math.abs(s) ? 1 : 0); P.push(x0 + px * s, y0 + t * h / 2, z0 + pz * s, x1 + px * s, y1 + t * h / 2, z1 + pz * s); N.push(-uz * s, 0.4 * t, ux * s, -uz * s, 0.4 * t, ux * s); T.push(0, 0, 0, k, 0, 0, 0, k); } for (let i = 0; i < 4; i++) { const a = n + i * 2, b = n + ((i + 1) % 4) * 2; ix.push(a, a + 1, b + 1, a, b + 1, b); } };
      const at = (t) => [A[0] + ux * L * t, A[1] + uz * L * t]; for (let i = 0; i < 30; i++) { const a = at(i / 30), b = at((i + 1) / 30); seg(a[0], 24, a[1], b[0], 24, b[1], 15, 2.4, 5); }
      for (const t of [0.24, 0.76]) for (const s of [-1, 1]) { const c = at(t); box(c[0] - uz * 9 * s, c[1] + ux * 9 * s, 5, 5, 118, -4, 5, 1); } for (const t of [0.24, 0.76]) for (const y of [52, 84, 108]) { const c = at(t); seg(c[0] - ux * 2, y, c[1] - uz * 2, c[0] + ux * 2, y, c[1] + uz * 2, 20, 4, 5); }
      const cy = (t) => (t < 0.24 ? 25 + (112 - 25) * Math.pow(t / 0.24, 1.5) : t > 0.76 ? 25 + (112 - 25) * Math.pow((1 - t) / 0.24, 1.5) : 30 + 82 * Math.pow((t - 0.5) / 0.26, 2)); for (const s of [-1, 1]) for (let i = 0; i < 60; i++) { const a = at(i / 60), b = at((i + 1) / 60), ox = -uz * 8 * s, oz = ux * 8 * s; seg(a[0] + ox, cy(i / 60), a[1] + oz, b[0] + ox, cy((i + 1) / 60), b[1] + oz, 1.1, 1.1, 5); if (i % 2) seg(a[0] + ox - 0.15 * ux, (cy(i / 60) + 24) / 2, a[1] + oz - 0.15 * uz, a[0] + ox + 0.15 * ux, (cy(i / 60) + 24) / 2, a[1] + oz + 0.15 * uz, 0.3, Math.max(0.1, cy(i / 60) - 24), 5); }
    }
    { // mountains
      const m = 220, rows = 9, n0 = P.length / 3; const nz = (a) => { let h = 0, k = 1, f = 3; for (let o = 0; o < 6; o++) { h += k * Math.abs(Math.sin(a * f + o * 2.1) * Math.cos(a * f * 0.73 + o * 4.7)); f *= 1.93; k *= 0.52; } return h; };
      for (let j = 0; j < rows; j++) for (let i = 0; i <= m; i++) { const a = i / m * 6.2832, t = j / (rows - 1), R = 2050 + t * 1000, h = Math.pow(Math.sin(t * 1.5708), 1.3) * (90 + 250 * nz(a) * (0.7 + 0.3 * Math.sin(a * 2 + 1)) + 60 * nz(a * 2.7 + t * 1.7) * t) * (0.75 + 0.25 * Math.sin(a + 2)); P.push(Math.cos(a) * R, h - 6, Math.sin(a) * R); N.push(0, 1, 0); T.push(0, h, 0, 10); if (i && j) { const b = n0 + j * (m + 1) + i; ix.push(b, b - 1, b - m - 2, b, b - m - 2, b - m - 1); } }
      const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g0.setIndex(ix.slice()); g0.computeVertexNormals(); const nn = g0.attributes.normal.array; for (let i = n0 * 3; i < P.length; i++) N[i] = nn[i];
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, tEnv: { value: null } }, vertexShader: 'attribute vec4 aT; varying vec4 vT; varying vec3 vW, vN; void main(){ vT=aT; vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `${AIR}${NOISE} varying vec4 vT; varying vec3 vW, vN; void main(){ vec3 n = normalize( vN ); float k = vT.w; vec3 c = vec3( 0.3 ); float gl = 0.0; vec3 v = normalize( vW - cameraPosition );
        if ( k < 6.5 ) { float s = h21( vec2( vT.z, 3.1 ) ), s2 = h21( vec2( vT.z, 7.7 ) ); c = k > 4.5 && k < 5.5 ? vec3( 0.42, 0.1, 0.05 ) : mix( vec3( 0.23, 0.22, 0.21 ), mix( vec3( 0.38, 0.33, 0.27 ), vec3( 0.2, 0.25, 0.3 ), s2 ), s );
          if ( k < 4.5 ) { vec2 cell = k < 1.5 ? vec2( 1.7, 3.6 ) : k < 2.5 ? vec2( 60.0, 3.6 ) : vec2( 3.2, 3.6 ); vec2 q = vT.xy / cell, f = fract( q ), w = fwidth( q ); float win = smoothstep( 0.18, 0.24, f.x ) * smoothstep( 0.0, 0.06, 0.84 - f.x ) * smoothstep( 0.24, 0.3, f.y ) * smoothstep( 0.0, 0.06, 0.86 - f.y ); float av = k > 1.5 && k < 2.5 ? 0.5 : 0.36; win = mix( win, av, clamp( max( w.x, w.y ) * 1.8, 0.0, 1.0 ) ); gl = win * step( abs( n.y ), 0.5 ); float hh = h21( floor( q ) + vT.z ); c = mix( c, vec3( 0.03, 0.045, 0.06 ), gl * 0.9 ); c += gl * step( 0.93, hh ) * vec3( 0.7, 0.42, 0.18 ) * 0.8; float side = step( abs( n.y ), 0.5 ), pil = smoothstep( 0.5, 0.42, abs( fract( vT.x / ( 5.0 + 6.0 * s ) ) - 0.5 ) ), bnd = step( 0.93, fract( vT.y / ( 38.0 + 30.0 * s2 ) + s ) ), fl = 0.5 + 0.5 * smoothstep( 0.1, 0.35, abs( fract( vT.y / ( 9.0 + 5.0 * s ) ) - 0.5 ) ); c *= mix( 1.0, mix( 1.5, 0.86, pil ) * mix( 1.0, 0.45, bnd ) * mix( fl, 1.0, 0.35 ) * ( 0.72 + 0.6 * h21( floor( vec2( vT.x / 11.0, vT.y / 14.4 ) ) + vT.z ) ), side ); c *= mix( 0.55, 1.0, smoothstep( 0.0, 45.0, vT.y ) ); gl *= 1.0 - bnd; } }
        else if ( k < 7.5 ) c = vec3( 0.16, 0.15, 0.14 ); else if ( k < 8.5 ) c = mix( vec3( 0.12, 0.15, 0.07 ), vec3( 0.22, 0.2, 0.17 ), smoothstep( 0.4, 0.6, fbm( vW.xz * 0.02 ) ) ); else if ( k < 9.5 ) c = vec3( 0.2, 0.19, 0.18 ); else c = mix( vec3( 0.075, 0.1, 0.045 ), vec3( 0.19, 0.17, 0.14 ), smoothstep( 0.35, 0.7, fbm( vW.xz * 0.012 ) + vT.y * 0.0009 ) );
        float d = max( dot( n, uSun ), 0.0 ); vec3 L = uSunCol * 4.2 * d + mix( vec3( 0.2, 0.18, 0.16 ), vec3( 0.50, 0.55, 0.62 ), n.y * 0.5 + 0.5 ); vec3 o = c * L; vec3 rf = reflect( v, n ); float fr = 0.12 + 0.88 * pow( 1.0 - max( dot( -v, n ), 0.0 ), 5.0 ); o += gl * fr * ( mix( airlight( rf ), vec3( 0.35, 0.5, 0.75 ), clamp( rf.y * 2.0, 0.0, 1.0 ) ) + uSunCol * 30.0 * pow( max( dot( rf, uSun ), 0.0 ), 900.0 ) );
        o = mix( o, airlight( v ), haze( cameraPosition, vW ) ); gl_FragColor = vec4( o, 1.0 ); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.e.scene.add(mesh); this.farMesh = mesh;
  }
}
