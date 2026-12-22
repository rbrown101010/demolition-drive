import init from 'jolt-physics/wasm-compat-multithread';
import { Sim } from '../src/sim/sim.js';
const J=await init(); let t=performance.now(); const s=new Sim(J); console.log('init',(performance.now()-t).toFixed(0),'ms bodies',s.ps.GetNumBodies(),'shapes',s.shapeCache.size);
let mr=0; for(const S of s.structures){let m=0,un=0;for(let i=0;i<S.b.count;i++){const k=s.city.chunks[S.b.first+i].k;if(S.reach[i]>900)un++;else m=Math.max(m,S.reach[i]);} if(un)console.log('unsupported at rest',S.b.name,un);mr=Math.max(mr,m);} console.log('max reach at rest',mr.toFixed(1));
const run=(sec,inp,cb)=>{for(let i=0;i<sec*60;i++){s.step(1/60,inp);cb&&cb(i);}};
run(1,{}); console.log('rest y',s.car.p[1].toFixed(3),'susp',s.car.wheels.map(w=>w.GetSuspensionLength().toFixed(3)).join(' '),'pitch',s.car.f[1].toFixed(4),'grounded',s.car.grounded);
let t100=0,t200=0; s.car.place(0,0.1,140,Math.PI); run(0.3,{}); let i0=0; const z0=s.car.p[2];
run(5.2,{throttle:1},i=>{const v=s.car.vf*3.6; if(!t100&&v>100)t100=(i/60).toFixed(2); if(!t200&&v>200)t200=(i/60).toFixed(2);}); console.log('0-100',t100,'0-200',t200,'v',(s.car.vf*3.6).toFixed(0),'dist',(z0-s.car.p[2]).toFixed(0),'gear',s.car.state[11],'rpm',s.car.state[10].toFixed(0),'x drift',s.car.p[0].toFixed(2));
s.car.place(0,0.1,140,Math.PI); run(3.2,{throttle:1}); const v0=s.car.vf, zz=s.car.p[2]; let tt=0; run(6,{brake:1},i=>{if(!tt&&s.car.vf<0.5)tt=i/60, console.log('brake from',(v0*3.6).toFixed(0),'in',tt.toFixed(2),'s',(zz-s.car.p[2]).toFixed(1),'m decel g',(v0/tt/9.81).toFixed(2));});
// cornering on the open intersection area
s.car.place(0,0.1,140,Math.PI); run(2,{throttle:.7}); let mg=0,ms=0; run(.8,{throttle:.4,steer:1},()=>{const c=s.car; const g=Math.abs(c.speed*c.rec.wy)/9.81; mg=Math.max(mg,g); ms=Math.max(ms,Math.abs(Math.atan2(c.vl,c.vf)));}); console.log('corner: v',(s.car.speed*3.6).toFixed(0),'lat g',mg.toFixed(2),'max slip deg',(ms*57.3).toFixed(1),'up',s.car.u[1].toFixed(2));
process.exit(0);
