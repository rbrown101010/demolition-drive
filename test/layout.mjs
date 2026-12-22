// verify raw memory layouts used by the contact hot path
import init from 'jolt-physics/wasm-compat-multithread';
const J=await init(); const g=J.getPointer;
const m=new J.ContactManifold(); m.mWorldSpaceNormal=new J.Vec3(11,12,13); m.mBaseOffset=new J.RVec3(1,2,3); m.mPenetrationDepth=77; m.mSubShapeID1.SetValue(5); m.mSubShapeID2.SetValue(6);
const p=g(m)>>2; console.log('manifold f', Array.from(J.HEAPF32.subarray(p,p+9))); console.log('u32', Array.from(J.HEAPU32?J.HEAPU32.subarray(p+8,p+20):[]));
m.mRelativeContactPointsOn1.push_back(new J.Vec3(101,102,103)); m.mRelativeContactPointsOn1.push_back(new J.Vec3(104,105,106)); m.mRelativeContactPointsOn2.push_back(new J.Vec3(201,202,203));
console.log('pts ptr off', g(m.mRelativeContactPointsOn1)-g(m), g(m.mRelativeContactPointsOn2)-g(m), Array.from(J.HEAPF32.subarray(p+12,p+30)));
const s=new J.ContactSettings(); s.mCombinedFriction=9; s.mCombinedRestitution=8; s.mInvMassScale1=7; s.mInvInertiaScale1=6; s.mInvMassScale2=5; s.mInvInertiaScale2=4; s.mIsSensor=true; const q=g(s); console.log('settings', Array.from(J.HEAPF32.subarray(q>>2,(q>>2)+6)), J.HEAPU8?J.HEAPU8[q+24]:'nou8');
console.log(Object.keys(J).filter(k=>/^HEAP/.test(k)), J.ValidateResult_AcceptAllContactsForThisBodyPair);
process.exit(0)
