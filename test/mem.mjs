import init from 'jolt-physics/wasm-compat-multithread'; import { Sim } from '../src/sim/sim.js';
const J=await init(); const f=()=> (J.JoltInterface.prototype.sGetFreeMemory()/1e6).toFixed(1); console.log('total',J.JoltInterface.prototype.sGetTotalMemory()/1e6,'free',f()); const s=new Sim(J); console.log('after sim',f()); process.exit(0)
