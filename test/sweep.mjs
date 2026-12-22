// one line per building: what a single pass does, and how the collapse plays out
import init from 'jolt-physics/wasm-compat-multithread';
import { Sim } from '../src/sim/sim.js';
const J=await init(); const kmh=+(process.argv[2]||140), only=process.argv[3]; const v=kmh/3.6;
import {generateCity} from '../src/shared/city.js'; import {execFile} from 'node:child_process'; import {cpus} from 'node:os';
const names=generateCity().buildings.map(b=>b.name).filter(n=>!only||n===only);
if(!only){ // independent runs, a few at a time
 const res=new Array(names.length); let q=0; const work=async()=>{while(q<names.length){const i=q++; res[i]=await new Promise(r=>execFile('node',['test/sweep.mjs',String(kmh),names[i]],{maxBuffer:1e7},(e,o,se)=>r(e?names[i]+' FAILED '+String(se).slice(0,400)+String.fromCharCode(10):o)));}};
 await Promise.all(Array.from({length:Math.min(6,cpus().length>>1)},work)); process.stdout.write(res.join('')); process.exit(0); }
for(const name of names){ const s=new Sim(J); const b=s.city.buildings.find(x=>x.name===name), S=s.structures[b.id];
 for(let i=0;i<5;i++)s.step(1/60,{});
 const out=[]; let worst=0,sum=0,n=0,peak=0,fallAt=0,passes=0,exitV=0,maxTilt=0,maxTop=0,start=0; const events={};
 for(let p=0;p<4&&!S.fallen;p++){ passes++; const o=[1.6,-4,5,-7][p]*(Math.min(b.W,b.D)<14?0.6:1), alongZ=p%2===0;
  if(alongZ) s.car.place(b.x+o,0.2,b.z+b.D/2+8,Math.PI); else s.car.place(b.x+b.W/2+8,0.2,b.z+o,-Math.PI/2);
  s.v1.Set(alongZ?0:-v,0,alongZ?-v:0); s.bi.SetLinearVelocity(s.car.rec.id,s.v1); for(const w of s.car.wheels) w.SetAngularVelocity(v/0.384);
  for(let i=0;i<9*60&&!(S.fallen&&i-start>60*4.5);i++){ const t=performance.now(); s.step(1/60,i<60?{throttle:1}:{brake:i>90?1:0}); const d=performance.now()-t; worst=Math.max(worst,d); sum+=d; n++; peak=Math.max(peak,s.active);
   for(const e of s.events) events[e.t]=(events[e.t]||0)+1; if(i===Math.round(60*(b.D+14)/v)) exitV=s.car.speed*3.6;
   if(S.fallen&&!fallAt){fallAt=i/60;start=i;}
   for(const r of s.moving) if(!r.dead&&r.kind===2&&r.solid.length>40){s.pose(r); const up=1-2*(r.q[0]**2+r.q[2]**2); maxTilt=Math.max(maxTilt,Math.acos(Math.max(-1,Math.min(1,up)))*57.3);} } }
 const st=[0,0,0,0]; for(let c=b.first;c<b.first+b.count;c++)st[s.state[c]]++; let hi=0; for(const r of s.moving) if(!r.dead&&r.solid){s.pose(r);hi=Math.max(hi,r.p[1]);}
 const col=s.structures.filter(x=>x!==S).map(x=>{let q=0;for(let c=x.b.first;c<x.b.first+x.b.count;c++)if(s.state[c])q++;return q>20?x.b.name+':'+q+(x.fallen?'!':''):0}).filter(Boolean);
 const free=J.JoltInterface.prototype.sGetFreeMemory(); console.log((free/1e6|0)+'MB',name.padEnd(18),'fl',String(b.floors).padStart(2),S.fallen?`DOWN pass ${passes} @${fallAt.toFixed(1)}s`.padEnd(20):'standing            ','exit',exitV.toFixed(0).padStart(4),'tilt',maxTilt.toFixed(0).padStart(3),'st',st.join('/').padEnd(20),'peak',String(peak).padStart(5),'ms avg',(sum/n).toFixed(1),'max',worst.toFixed(0).padStart(3),'rubble top',hi.toFixed(1),'|',col.join(' ')); }
process.exit(0)
