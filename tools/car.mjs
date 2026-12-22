// Trims the CC-BY "Car Concept" model: default colours only, fewer triangles, compact attributes. Node names stay (doors, hood and wheels move).
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, weld, simplify, prune, quantize, textureCompress, unpartition } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(process.argv[2]); const root = doc.getRoot();
for (const e of root.listExtensionsUsed()) if (/variants|transmission|iridescence/.test(e.extensionName)) e.dispose();
for (const t of root.listTextures()) if (/Khronos/i.test(t.getURI() + t.getName())) t.dispose();
await doc.transform(dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.55, error: 0.0006 }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }), unpartition());
let k = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { k += p.getIndices().getCount() / 3; for (const s of p.listSemantics()) if (/TEXCOORD_[2-9]|COLOR/.test(s)) p.setAttribute(s, null); }
await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 })); fs.writeFileSync('src/assets/car/car.glb', await io.writeBinary(doc)); console.log('tris', k, fs.statSync('src/assets/car/car.glb').size / 1e6, 'MB', root.listExtensionsUsed().map((e) => e.extensionName).join(' '));
