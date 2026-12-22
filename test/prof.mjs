// where do the slow steps spend their time?
import init from 'jolt-physics/wasm-compat-multithread';
import { Sim } from '../src/sim/sim.js';
const J=await init(); const name=process.argv[2]||'Palm Court'; const s=new Sim(J); const b=s.city.buildings.find(x=>x.name===name); const T={};
const wrap=(o,k,n)=>{const f=o[k].bind(o);o[k]=(...a)=>{const t=performance.now();const r=f(...a);T[n]=(T[n]||0)+performance.now()-t;return r;};};
wrap(s.jolt,'Step','jolt');wrap(s,'resolve','resolve');wrap(s,'settle','settle');wrap(s,'collect','collect');wrap(s,'fractureIsland','frac');wrap(s,'compound','compound');wrap(s,'components','comps');wrap(s,'single','single');wrap(s,'drop','drop');for(const x of s.structures)wrap(x,'update','struct');wrap(s,'releaseStatic','release');
const o=1.6,v=39; s.car.place(b.x+o,0.2,b.z+b.D/2+8,Math.PI); s.v1.Set(0,0,-v); s.bi.SetLinearVelocity(s.car.rec.id,s.v1);
const rows=[]; let n=0; for(let i=0;i<60*9;i++){for(const k in T)T[k]=0; const t=performance.now(); s.step(1/60,i<60?{throttle:1}:{brake:i>90?1:0}); const d=performance.now()-t; let isl=0,big=0; for(const r of s.moving)if(r.kind===2&&!r.dead){isl++;big=Math.max(big,r.solid.length);} rows.push([d,i,s.active,isl,big,Object.entries(T).filter(e=>e[1]>0.8).map(([k,x])=>k+':'+x.toFixed(1)).join(' '),s.outN]);}
const sorted=[...rows].sort((a,b)=>b[0]-a[0]); console.log('p50',sorted[rows.length>>1][0].toFixed(1),'p95',sorted[rows.length*.05|0][0].toFixed(1),'p99',sorted[rows.length*.01|0][0].toFixed(1)); for(const r of sorted.slice(0,12)) console.log(r[0].toFixed(1)+'ms','tick',r[1],'active',r[2],'sections',r[3],'biggest',r[4],'out',r[6],r[5]);
console.log('active over time',rows.filter((r,i)=>i%45===0).map(r=>r[2]).join(' '));
process.exit(0)
