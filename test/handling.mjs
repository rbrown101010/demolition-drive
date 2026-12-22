import init from 'jolt-physics/wasm-compat-multithread';
import { Sim } from '../src/sim/sim.js';
const J=await init(); const s=new Sim(J), c=s.car; const run=(sec,inp,cb)=>{for(let i=0;i<sec*60;i++){s.step(1/60,inp);cb&&cb(i);}};
const at=(v,x=0,z=150)=>{c.place(x,0.05,z,Math.PI);run(.3,{});let i=0;while(c.vf*3.6<v&&i++<600)s.step(1/60,{throttle:1});run(.12,{throttle:.3});};const at0=(v,x=0,z=140)=>{c.place(x,0.05,z,Math.PI);s.step(1/60,{});s.v1.Set(0,0,-v/3.6);s.bi.SetLinearVelocity(c.rec.id,s.v1);for(const w of c.wheels)w.SetAngularVelocity(v/3.6/0.384);};
for(const v of [60,120]){at(v);let t=0;const z=c.p[2];run(6,{brake:1},i=>{if(!t&&c.vf<.5){t=i/60;console.log('brake',v,t.toFixed(2)+'s',(z-c.p[2]).toFixed(1)+'m',(v/3.6/t/9.81).toFixed(2)+'g','abs',c.abs.toFixed(2));}});}
for(const [v,st] of [[60,1],[100,1],[140,1],[100,.4]]){at(v);console.log('--- steer',st,'at',v);run(1.5,{throttle:.35,steer:st},i=>{if(i%15===14)console.log((i/60).toFixed(2),'v',(c.speed*3.6).toFixed(0),'yawrate',c.rec.wy.toFixed(2),'latg',(c.speed*Math.abs(c.rec.wy)/9.81).toFixed(2),'slip',(Math.atan2(c.vl,c.vf)*57).toFixed(1),'pos',c.p.map(x=>x.toFixed(1)).join(','),'up',c.u[1].toFixed(2),'gr',c.grounded);});}
at(90);console.log('--- handbrake');run(1.6,{throttle:.6,steer:1,hand:1},i=>{if(i%12===11)console.log((i/60).toFixed(2),'v',(c.speed*3.6).toFixed(0),'yaw',c.rec.wy.toFixed(2),'slip',(Math.atan2(c.vl,c.vf)*57).toFixed(1),'pos',c.p.map(x=>x.toFixed(1)).join(','));});
process.exit(0);
