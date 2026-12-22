// Packs CC0 photo textures into the two texture arrays the city shader samples (albedo+AO, normal.xy+roughness).
import sharp from 'sharp'; import fs from 'fs';
const [,, SRC, ...only] = process.argv; const OUT = 'src/assets/mat', S = 1024;
const L = [ // id, saturation, target mean (sRGB), roughness bias
  ['00_brick_red', 'red_brick_03', 1.15, [142, 86, 72], 0.05], ['01_brick_brown', 'factory_brick', 0.95, [150, 118, 98], 0.05], ['02_brick_pale', 'white_sandstone_bricks_03', 0.7, [190, 176, 150], 0.05],
  ['03_panel', 'concrete_wall_008', 0.12, [188, 185, 178], 0], ['04_concrete', 'brushed_concrete_03', 0.15, [150, 147, 141], 0.05], ['05_rubble', 'concrete_debris', 0.45, [150, 140, 128], 0.1],
  ['06_plaster', 'painted_plaster_wall', 0.25, [212, 207, 198], 0], ['07_wood', 'wood_floor', 0.9, [150, 108, 72], -0.1], ['08_carpet', 'dirty_carpet', 0.1, [108, 110, 116], 0.1],
  ['09_tile', 'floor_tiles_06', 0.5, [176, 170, 162], -0.15], ['10_ceiling', 'white_stucco', 0.3, [216, 214, 208], 0.1], ['11_roof', 'worn_asphalt', 0.35, [112, 108, 102], 0.1],
  ['12_stone', 'granite_tile', 0.4, [168, 168, 170], -0.1], ['13_metal', 'corrugated_iron_02', 0.2, [176, 178, 180], -0.05], ['14_stucco', 'yellow_plaster', 0.12, [220, 216, 208], 0.1], ['15_flat', 'plastered_wall_04', 0, [240, 240, 240], 0],
  ['16_asphalt', 'clean_asphalt', 0.1, [84, 85, 88], 0], ['17_walk', 'concrete_pavement', 0.3, [158, 152, 143], 0], ['18_grass', 'leafy_grass', 0.95, [104, 112, 62], 0], ['19_paver', 'square_concrete_pavers', 0.35, [150, 140, 128], 0], ['20_road', 'asphalt_02', 0.15, [92, 92, 94], 0],
];
const f = (id, k) => ['jpg', 'png'].map((e) => `${SRC}/${id}.${k}.${e}`).find((p) => fs.existsSync(p));
const raw = async (p, c = 3) => (await sharp(p).resize(S, S).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true }));
await Promise.all(L.filter((l) => !only.length || only.includes(l[0])).map(async ([name, id, sat, mean, rb]) => {
  const d = await raw(f(id, 'd')), n = await raw(f(id, 'n')), r = await raw(f(id, 'r')), a = f(id, 'a') ? await raw(f(id, 'a')) : null;
  const N = S * S, ch = (b) => b.info.channels, m = [0, 0, 0], A = Buffer.alloc(N * 3), B = Buffer.alloc(N * 3);
  const px = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const o = i * ch(d); let q = [d.data[o], d.data[o + 1] ?? d.data[o], d.data[o + 2] ?? d.data[o]]; const l = q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11, ao = a ? 0.45 + 0.55 * a.data[i * ch(a)] / 255 : 1; for (let k = 0; k < 3; k++) { const v = (l + (q[k] - l) * sat) * ao; px[i * 3 + k] = v; m[k] += v / N; } }
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) A[i * 3 + k] = Math.max(0, Math.min(255, px[i * 3 + k] * mean[k] / m[k])); B[i * 3] = n.data[i * ch(n)]; B[i * 3 + 1] = n.data[i * ch(n) + 1]; B[i * 3 + 2] = Math.max(8, Math.min(255, r.data[i * ch(r)] + rb * 255)); }
  await sharp(A, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 74, smartSubsample: true }).toFile(`${OUT}/${name}.a.webp`);
  await sharp(B, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 72, smartSubsample: true }).toFile(`${OUT}/${name}.n.webp`);
}));
