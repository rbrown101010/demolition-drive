import * as THREE from 'three';
import { image } from './engine.js';
const A = import.meta.glob('../assets/mat/*.a.webp', { eager: true, query: '?url', import: 'default' }), N = import.meta.glob('../assets/mat/*.n.webp', { eager: true, query: '?url', import: 'default' });
export const LAYERS = 21;
// repeats per metre for each layer
export const SCALE = [0.62, 0.5, 0.55, 0.28, 0.3, 0.55, 0.3, 0.45, 0.6, 0.42, 0.4, 0.45, 0.42, 0.42, 0.3, 0.35, 0.3, 0.27, 0.3, 0.33, 0.22];
export async function loadArrays(renderer, onStep) {
  const S = 1024, load = async (map, srgb) => {
    const keys = Object.keys(map).sort(), d = new Uint8Array(S * S * 4 * keys.length), cv = new OffscreenCanvas(S, S), cx = cv.getContext('2d', { willReadFrequently: true });
    const ims = await Promise.all(keys.map((k) => image(map[k]))); ims.forEach((im, i) => { cx.drawImage(im, 0, 0); d.set(cx.getImageData(0, 0, S, S).data, i * S * S * 4); im.close(); }); onStep && onStep();
    const t = new THREE.DataArrayTexture(d, S, S, keys.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  const [a, n] = await Promise.all([load(A, true), load(N, false)]); renderer.initTexture(a); renderer.initTexture(n); a.source.data.data = a.image.data; return { a, n };
}
