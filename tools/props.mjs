// Shrinks CC0 scanned props to a few thousand triangles and one small texture set each.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, flatten, join, weld, simplify, prune, textureCompress, quantize } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
const UA = { headers: { 'User-Agent': 'asset-fetch/1.0' } }, TMP = process.argv[2]; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const L = [['fire_hydrant', 2500], ['barrel_03', 1800], ['concrete_road_barrier', 900], ['metal_trash_can', 2200], ['wooden_crate_01', 1200], ['painted_wooden_bench', 1800], ['street_lamp_01', 2600], ['exterior_aircon_unit', 1500], ['street_lamp_02', 2600], ['modular_street_seating', 1500]];
await Promise.all(L.map(async ([id, tris]) => { try {
  const f = (await (await fetch('https://api.polyhaven.com/files/' + id, UA)).json()).gltf['1k'].gltf, dir = `${TMP}/${id}`; fs.mkdirSync(dir + '/textures', { recursive: true });
  fs.writeFileSync(`${dir}/m.gltf`, Buffer.from(await (await fetch(f.url, UA)).arrayBuffer()));
  await Promise.all(Object.entries(f.include).map(async ([p, q]) => { fs.mkdirSync(`${dir}/${p}`.replace(/\/[^/]*$/, ''), { recursive: true }); fs.writeFileSync(`${dir}/${p}`, Buffer.from(await (await fetch(q.url, UA)).arrayBuffer())); }));
  const doc = await io.read(`${dir}/m.gltf`); let n = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices()?.getCount() || 0) / 3;
  await doc.transform(dedup(), flatten(), join(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, tris / n), error: 0.02 }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 78 }), quantize());
  let k = 0; const names = []; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { k += p.getIndices().getCount() / 3; names.push(m.getName() + ':' + p.getMaterial()?.getName()); }
  fs.writeFileSync(`src/assets/props/${id}.glb`, await io.writeBinary(doc)); console.log(id, n, '->', k, names.length, 'prims', (fs.statSync(`src/assets/props/${id}.glb`).size / 1024 | 0) + 'KB', names.slice(0, 6).join(' '));
} catch (e) { console.log(id, 'FAILED', e.message); } }));
