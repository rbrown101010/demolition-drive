import * as THREE from 'three';
import { shared } from './engine.js';
// A small live cube of the street around the player, so paint and glass mirror real buildings and trees instead of only the sky.
// One face is redrawn per frame.
const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const blank = new THREE.CubeTexture(Array.from({ length: 6 }, () => { const c = document.createElement('canvas'); c.width = c.height = 4; return c; })); blank.needsUpdate = true; // stands in while the cube itself is being drawn
export const REFLECT = {
  u: { tCube: { value: cube.texture }, uCubeP: { value: new THREE.Vector3() }, uCubeK: { value: 0 } },
  glsl: `uniform samplerCube tCube; uniform vec3 uCubeP; uniform float uCubeK;
    vec3 streetMirror( vec3 dir, float rough, vec3 far ) { if ( uCubeK <= 0.0 ) return far; vec3 w = vFogW - uCubeP; float k = uCubeK * ( 1.0 - smoothstep( 22.0, 48.0, length( w ) ) ) * ( 1.0 - smoothstep( 0.3, 0.6, rough ) ); if ( k <= 0.0 ) return far; vec3 d = normalize( dir * 28.0 + w ); return mix( far, textureLod( tCube, d, rough * 9.0 ).rgb, k ); }`,
  maps: `#if defined( RE_IndirectSpecular )
    vec3 rdV = inverseTransformDirection( normalize( mix( reflect( - geometryViewDir, geometryNormal ), geometryNormal, material.roughness * material.roughness ) ), viewMatrix );
    radiance += streetMirror( rdV, material.roughness, getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) );
    #ifdef USE_CLEARCOAT
    clearcoatRadiance += streetMirror( inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ), material.clearcoatRoughness, getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) );
    #endif
    #endif
    #if defined( RE_IndirectDiffuse )
    irradiance += getIBLIrradiance( geometryNormal );
    #endif`,
};
export class Mirror {
  constructor(engine) { this.e = engine; this.c = new THREE.CubeCamera(0.4, 900, cube); this.c.coordinateSystem = THREE.WebGLCoordinateSystem; this.c.updateCoordinateSystem(); this.i = 0; this.on = true; this.n = 0; }
  /** hide: things that must not appear in their own reflection. */
  step(pos, hide, faces = 1) {
    if (!this.on) { REFLECT.u.uCubeK.value = 0; return; } const R = this.e.renderer, S = this.e.scene, was = hide.map((o) => o.visible), sh = R.shadowMap.autoUpdate; hide.forEach((o) => (o.visible = false)); R.shadowMap.autoUpdate = false; this.c.position.set(pos.x, Math.max(0.9, pos.y + 0.35), pos.z); this.c.updateMatrixWorld(true); REFLECT.u.uCubeP.value.copy(this.c.position); const k = REFLECT.u.uCubeK.value; REFLECT.u.uCubeK.value = 0; REFLECT.u.tCube.value = blank; shared.uRef.value = 0;
    for (let f = 0; f < faces; f++) { const i = this.i++ % 6; cube.texture.generateMipmaps = f === faces - 1; R.setRenderTarget(cube, i); R.clear(); R.render(S, this.c.children[i]); this.n++; } R.setRenderTarget(null); REFLECT.u.tCube.value = cube.texture; R.shadowMap.autoUpdate = sh; hide.forEach((o, i) => (o.visible = was[i])); shared.uRef.value = 1; REFLECT.u.uCubeK.value = this.n >= 6 ? 1 : k;
  }
}
