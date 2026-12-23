import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import envURL from '../assets/env.png'; import skyURL from '../assets/sky.webp';

// ---- sun and air ------------------------------------------------------------------------------
const SUN_EL = 37.8 * Math.PI / 180, SUN_AZ = Math.atan2(-0.62, 0.8); // from the right, a little ahead at the start
export const SUN = new THREE.Vector3(Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), Math.sin(SUN_AZ) * Math.cos(SUN_EL));
const SKY_U = 0.6001, SUN_U = SUN_AZ / (2 * Math.PI) + 0.5; export const SKY_SHIFT = SKY_U - SUN_U;
export const shared = { uTime: { value: 0 }, uSun: { value: SUN }, uSunCol: { value: new THREE.Color(1.0, 0.84, 0.64) }, uFogCol: { value: new THREE.Color(0.52, 0.62, 0.74) }, uCar: { value: new THREE.Vector3() }, uCut: { value: 0 }, uCamP: { value: new THREE.Vector3() }, uRef: { value: 1 } };

// One air model for everything: distance haze that thins with height and glows towards the sun.
THREE.ShaderChunk.fog_pars_vertex = `varying vec3 vFogW;`;
THREE.ShaderChunk.fog_vertex = `vec4 fogP = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
fogP = instanceMatrix * fogP;
#endif
#ifdef USE_BATCHING
fogP = batchingMatrix * fogP;
#endif
vFogW = ( modelMatrix * fogP ).xyz;`;
export const AIR = `
uniform vec3 uSun, uSunCol, uFogCol;
vec3 airlight( vec3 rd ) { float s = max( dot( rd, uSun ), 0.0 ); return uFogCol * ( 0.92 + 0.25 * rd.y ) + uSunCol * ( 0.06 * pow( s, 3.0 ) + 0.26 * pow( s, 18.0 ) ); }
float haze( vec3 ro, vec3 p ) { vec3 d = p - ro; float L = length( d ), k = 0.02, a = 0.00034; float h = abs( d.y ) > 0.01 ? ( exp( -k * max( ro.y, 0.0 ) ) - exp( -k * max( p.y, 0.0 ) ) ) / ( k * d.y ) : exp( -k * max( ro.y, 0.0 ) ); return 1.0 - exp( -a * L * max( h, 0.0 ) - pow( L * 0.00026, 2.0 ) ); }
`;
THREE.ShaderChunk.fog_pars_fragment = `varying vec3 vFogW;\n` + AIR;
THREE.ShaderChunk.fog_fragment = `{ vec3 rd = normalize( vFogW - cameraPosition ); gl_FragColor.rgb = mix( gl_FragColor.rgb, airlight( rd ) * FOGA, haze( cameraPosition, vFogW ) ); }`;

export const NOISE = `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 4; i++ ) { s += a * vn( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

export async function image(url) { const r = await fetch(url).then((x) => x.blob()); return createImageBitmap(r, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }

export class Engine {
  constructor(canvas) {
    const R = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0xffffff, 1, 2);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.12, 4200);
    this.csm = new CSM({ parent: this.scene, camera: this.camera, cascades: 3, maxFar: 330, mode: 'custom', customSplitsCallback: (n, near, far, out) => { out.push(...(this.close ? [0.026, 0.17, 1] : [0.075, 0.27, 1])); }, shadowMapSize: 2048, lightDirection: SUN.clone().negate(), lightIntensity: 5.4, lightNear: 1, lightFar: 900, lightMargin: 160, shadowBias: -0.00012 });
    this.csm.fade = true; this.csm.lights.forEach((l, i) => { l.color.setRGB(1.0, 0.86, 0.69); l.shadow.normalBias = [0.02, 0.06, 0.2][i]; l.shadow.radius = 1.6; });
    this.time = 0;
  }
  /** Give a material the sun cascades, shared air and any extra shader edits. */
  setup(mat, key, edit) {
    this.csm.setupMaterial(mat); const base = mat.onBeforeCompile;
    mat.onBeforeCompile = (s, r) => { base(s, r); for (const k of ['uSun', 'uSunCol', 'uFogCol', 'uTime']) s.uniforms[k] = shared[k]; s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('FOGA', mat.blending === THREE.AdditiveBlending ? '0.0' : mat.premultipliedAlpha && mat.transparent ? 'gl_FragColor.a' : '1.0')); if (edit) edit(s); };
    mat.customProgramCacheKey = () => key + (mat.transparent ? 't' : ''); return mat;
  }
  async sky() {
    const bm = await image(envURL), W = bm.width / 2, H = bm.height, cv = new OffscreenCanvas(bm.width, H), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bm, 0, 0); const px = cx.getImageData(0, 0, bm.width, H).data;
    const F = new Float32Array(W * H * 4), sh = Math.round(SKY_SHIFT * W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = ((x + sh) % W + W) % W, a = (y * W * 2 + sx) * 4, k = Math.pow(2, px[a + W * 4] - 128) / 255, o = ((H - 1 - y) * W + x) * 4; let r = px[a] * k, g = px[a + 1] * k, b = px[a + 2] * k;
      if (y > H * 0.5) { const t = Math.min(1, (y - H * 0.5) / 10); r = r * (1 - t) + 0.17 * t; g = g * (1 - t) + 0.165 * t; b = b * (1 - t) + 0.16 * t; } // ground bounce below the horizon
      F[o] = r * 1.06; F[o + 1] = g; F[o + 2] = b * 0.93; F[o + 3] = 1;
    }
    const eq = new THREE.DataTexture(F, W, H, THREE.RGBAFormat, THREE.FloatType); eq.mapping = THREE.EquirectangularReflectionMapping; eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.wrapS = THREE.RepeatWrapping; eq.needsUpdate = true; this.eq = eq;
    this.pmrem = new THREE.PMREMGenerator(this.renderer); this.envSky = this.pmrem.fromEquirectangular(eq).texture; this.scene.environment = this.envSky; this.scene.environmentIntensity = 0.86;
    const sm = await image(skyURL), t = new THREE.Texture(sm); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.skyTex = t;
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, tSky: { value: t }, uShift: { value: SKY_SHIFT } },
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }`,
      fragmentShader: AIR + `uniform sampler2D tSky; uniform float uShift; varying vec3 vD;
      void main(){ vec3 d = normalize( vD ); float u = atan( d.z, d.x ) * 0.15915494 + 0.5 + uShift, v = acos( clamp( d.y, -1.0, 1.0 ) ) / 3.14159265;
        vec3 c = texture2D( tSky, vec2( u, min( v * 3072.0 / 1664.0, 0.915 ) ) ).rgb; float l = max( c.r, max( c.g, c.b ) ); c *= 0.95 + 1.5 * l * l * l; float cl = smoothstep( 0.25, 0.95, dot( c, vec3( 0.3, 0.5, 0.2 ) ) ); c = mix( vec3( dot( c, vec3( 0.3, 0.5, 0.2 ) ) ), c, 1.4 ) * mix( vec3( 0.62, 0.80, 1.06 ), vec3( 1.05, 1.0, 0.95 ), cl );
        float s = max( dot( d, uSun ), 0.0 ); c += uSunCol * ( 0.35 * pow( s, 24.0 ) + 1.6 * pow( s, 380.0 ) ) + vec3( 1.0, 0.9, 0.75 ) * 900.0 * smoothstep( 0.99994, 0.99998, s );
        float h = exp( -max( d.y, 0.0 ) * 20.0 ); c = mix( c, airlight( d ), h * 0.6 ); gl_FragColor = vec4( c, 1.0 ); }` });
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), mat); dome.frustumCulled = false; dome.renderOrder = 5; this.scene.add(dome); this.dome = dome;
  }
  /** On foot the sharpest shadow map covers only the nearest few metres, so straps and folds shade properly. */
  closeUp(v) { if (!!this.close === v) return; this.close = v; this.csm.updateFrustums(); }
  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.csm.updateFrustums(); }
  update(dt) { shared.uTime.value += dt; shared.uCamP.value.copy(this.camera.position); this.camera.updateMatrixWorld(); this.csm.update(); }
}
