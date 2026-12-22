// load on the ground-floor columns: untouched, and after one pass at 140
import init from 'jolt-physics/wasm-compat-multithread'; import { Sim } from '../src/sim/sim.js'; const s = new Sim(await init()); const U = (S) => { let m = 0, l = 1; for (let i = 0; i < Math.min(3, S.b.floors); i++) { if (!S.cap[i] || S.toppled[i]) continue; const r = S.stress(i); m = Math.max(m, r.max / S.cap[i]); l = Math.min(l, r.A / S.area0[i]); } return m.toFixed(2) + ' left ' + l.toFixed(2); };
console.log(s.structures.map((S) => S.b.name + ' ' + U(S)).join(' | ')); process.exit(0);
