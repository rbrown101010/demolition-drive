import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import draco from 'draco3dgltf';import {MeshoptDecoder} from 'meshoptimizer';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco.createDecoderModule(),'meshopt.decoder':MeshoptDecoder});
for(const f of process.argv.slice(2)){const d=await io.read(f),r=d.getRoot();console.log('\n==',f.split('/').pop());
for(const m of r.listMeshes())for(const p of m.listPrimitives())console.log(' mesh',m.getName(),p.getMaterial()?.getName(),(p.getIndices()?.getCount()/3)|0,p.listSemantics().join(','));
for(const t of r.listTextures())console.log(' tex',t.getName(),t.getSize(),(t.getImage().length/1e6).toFixed(2));
for(const s of r.listSkins())console.log(' skin',s.listJoints().length,s.listJoints().map(j=>j.getName()).join(' '));
for(const a of r.listAnimations()){let e=0;for(const s of a.listSamplers())e=Math.max(e,s.getInput().getMax([])[0]);console.log(' anim',a.getName(),e.toFixed(2),a.listChannels().length)}}
