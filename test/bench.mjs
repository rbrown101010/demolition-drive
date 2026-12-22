const which=process.argv[2]||'wasm-compat';
const init=(await import('jolt-physics/'+which)).default;
const J=await init();
const s=new J.JoltSettings(); s.mMaxBodies=30000; s.mMaxBodyPairs=65536; s.mMaxContactConstraints=12288; s.mMaxWorkerThreads=+(process.argv[3]||0);
const opf=new J.ObjectLayerPairFilterTable(2); opf.EnableCollision(0,1); opf.EnableCollision(1,1);
const bp=new J.BroadPhaseLayerInterfaceTable(2,2); bp.MapObjectToBroadPhaseLayer(0,new J.BroadPhaseLayer(0)); bp.MapObjectToBroadPhaseLayer(1,new J.BroadPhaseLayer(1));
s.mObjectLayerPairFilter=opf; s.mBroadPhaseLayerInterface=bp; s.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(bp,2,opf,2);
const j=new J.JoltInterface(s); const ps=j.GetPhysicsSystem(), bi=ps.GetBodyInterfaceNoLock();
const mk=(hx,hy,hz,x,y,z,dyn)=>{const sh=new J.BoxShape(new J.Vec3(hx,hy,hz),0.02);const c=new J.BodyCreationSettings(sh,new J.RVec3(x,y,z),new J.Quat(0,0,0,1),dyn?J.EMotionType_Dynamic:J.EMotionType_Static,dyn?1:0);c.mAllowDynamicOrKinematic=true;const b=bi.CreateBody(c);bi.AddBody(b.GetID(),J.EActivation_Activate);J.destroy(c);return b;};
mk(200,1,200,0,-1,0,false);
let t=performance.now(); for(let i=0;i<12000;i++) mk(.4,.4,.1,(i%200)-100,0.5+((i/200|0)%10)*1.0,20+(i/2000|0)*3,false); console.log('static create',performance.now()-t);
ps.OptimizeBroadPhase();
const N=1000; for(let i=0;i<N;i++) mk(.5,.3,.15,(i%10)*0.9-4,1+(i/100|0)*1.2,((i/10|0)%10)*0.9-4,true);
let cb=0; if(process.argv[4]){const cl=new J.ContactListenerJS(); cl.OnContactValidate=()=>J.ValidateResult_AcceptAllContactsForThisBodyPair; cl.OnContactAdded=(a,b,m,st)=>{cb++;}; cl.OnContactPersisted=(a,b,m,st)=>{cb++;}; cl.OnContactRemoved=()=>{}; ps.SetContactListener(cl);}
let mx=0,sum=0; for(let i=0;i<240;i++){t=performance.now(); j.Step(1/60,1); const d=performance.now()-t; sum+=d; mx=Math.max(mx,d); if(i%40==39) console.log(i,'avg',(sum/40).toFixed(2),'max',mx.toFixed(2),'active',ps.GetNumActiveBodies(J.EBodyType_RigidBody),cb),sum=0,mx=0;}
process.exit(0)
