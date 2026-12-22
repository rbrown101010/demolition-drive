import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d=await io.read(process.argv[2]);
const f=(a)=>a.map(x=>+x.toFixed(3)).join(', ');
const r=d.getRoot(); console.log(r.listExtensionsUsed().map(e=>e.extensionName).join(' '));
for(const s of r.listScenes()){const b=getBounds(s);console.log('scene',f(b.min),'|',f(b.max));for(const n of s.listChildren()) for(const c of [n,...n.listChildren()]) if(/Hood$|DoorRColor1|DoorLColor1|RearPanelsColor1|WheelFrontL$|WheelRearL$|PanelsColor2|Underside|Roof/.test(c.getName())){const q=getBounds(c);console.log(c.getName(),f(q.min),'|',f(q.max));}}
for(const m of r.listMaterials()) console.log(m.getName()||'(none)',f(m.getBaseColorFactor()),'M',m.getMetallicFactor(),'R',m.getRoughnessFactor(),m.listExtensions().map(e=>e.extensionName).join(','));
