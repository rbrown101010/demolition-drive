import init from 'jolt-physics/wasm-compat-multithread';
import { Sim } from '../src/sim/sim.js';
const J=await init();
const name=process.argv[2]||'Union Hall', kmh=+(process.argv[3]||130), side=process.argv[4]||'z', off=+(process.argv[5]||1.5), secs=+(process.argv[6]||9), passes=+(process.argv[7]||1);
const s=new Sim(J); const b=s.city.buildings.find(x=>x.name===name), S=s.structures[b.id]; const un=[...S.reach].filter(x=>x>900).length; console.log(name,b.style,'fl',b.floors,'sf',b.sf,'pieces',b.count,'unsupported',un);
const idle=(n)=>{for(let i=0;i<n;i++)s.step(1/60,{})}; idle(5);
let worst=0,sum=0,n=0; const v=kmh/3.6;
for(let p=0;p<passes;p++){
 const o=off+(p?(p%2?-5:5):0);
 if(side==='z') s.car.place(b.x+o,0.2,b.z+b.D/2+9,Math.PI); else s.car.place(b.x+b.W/2+9,0.2,b.z+o,-Math.PI/2);
 s.v1.Set(side==='z'?0:-v,0,side==='z'?-v:0); s.bi.SetLinearVelocity(s.car.rec.id,s.v1); for(const w of s.car.wheels) w.SetAngularVelocity(v/0.384);
 for(let i=0;i<secs*60;i++){
  const t=performance.now(); s.step(1/60,i<100?{throttle:1}:{}); const d=performance.now()-t; worst=Math.max(worst,d); sum+=d; n++;
  if(i%30===0||i===8||i===15){ let st=[0,0,0,0]; for(let c=b.first;c<b.first+b.count;c++)st[s.state[c]]++; let top=0; for(const r of s.moving) if(!r.dead&&r.kind===2){s.pose(r);top=Math.max(top,r.p[1]);}
   const u=S.stress(0).max/S.cap[0]; const e=S.stress(0).A/S.area0[0];
   console.log((i/60).toFixed(2),'car',(s.car.speed*3.6).toFixed(0).padStart(4),'pos',s.car.p.map(x=>x.toFixed(1)).join(','),'| stand/sect/loose/gone',st.join('/'),'util0',u>100?'inf':u.toFixed(2),'area0',e.toFixed(2),'active',s.active,'ms',d.toFixed(1),'out',s.outN, S.fallen?'LEVELED':''); }
 }
}
let maxv=0,below=0; for(const r of s.moving) if(!r.dead){s.pose(r); if(r.p[1]<-1&&Math.abs(r.p[0])<160&&Math.abs(r.p[2])<160)below++; maxv=Math.max(maxv,Math.hypot(r.vx,r.vy,r.vz));}
let others=s.structures.filter(x=>x!==S).reduce((a,x)=>{let q=0;for(let c=x.b.first;c<x.b.first+x.b.count;c++)if(s.state[c])q++;if(q)a.push(x.b.name+':'+q);return a;},[]);
console.log('avg ms',(sum/n).toFixed(2),'worst',worst.toFixed(1),'max residual v',maxv.toFixed(2),'below ground',below,'collateral',others.join(' '),'score',s.score|0);
process.exit(0);
