import * as T from 'three';
import { modelBuilder } from './builder.js';
import { createPalm } from './scenery.js';

export const gardenTreeSpecies=['bang','phuong','dai','cau','tung','giay'];

// Illustrative species silhouettes; StarGlobal entrance views 1, 8, 9 and 10
// show the canopy mix, not enough detail to identify each real tree.
export function createGardenTree(species, height=8, seed=17) {
  if (!gardenTreeSpecies.includes(species) || !Number.isFinite(height) || height<=0 || !Number.isInteger(seed)) {
    throw new Error('Chủng loại, chiều cao hoặc hạt giống cây không hợp lệ.');
  }
  if (species==='cau') {
    const root=createPalm(8);
    root.name=species;
    root.rotation.y=(seed%31)*.23;
    root.scale.setScalar(height/new T.Box3().setFromObject(root).max.y);
    return root;
  }
  const {part,beam,finish}=modelBuilder();
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Pruned evergreen and bougainvillea silhouettes seen around the VR360 courtyard.
  if (species==='tung'||species==='giay') {
    const evergreen=species==='tung';
    beam('#88785d',[0,.1,0],[.12,6.6,0],.17);
    part('#88785d',new T.CylinderGeometry(.18,.28,.3,8),0,.15,0);
    for (let i=0;i<(evergreen?6:11);i++) {
      const a=i*2.4+random()*.4,y=evergreen?2.3+i*.88:4.7+random()*1.8;
      const r=evergreen?2.1-i*.23:1.3+random()*.8,tip=[Math.sin(a)*r,y,Math.cos(a)*r];
      beam('#88785d',[.1,y-1.1,0],tip,.06);
      part(i%2?'#426a41':'#648248',new T.IcosahedronGeometry(1,1)
        .scale(evergreen?1.25:1,evergreen?.35:.6,evergreen?1.05:1),...tip);
      if (!evergreen) for (let j=0;j<12;j++) {
        const x=tip[0]+(random()-.5)*1.8,z=tip[2]+(random()-.5)*1.8;
        part(['#d9638c','#e995a5','#eaac5c'][j%3],new T.IcosahedronGeometry(.16,0).scale(1,.6,1),
          x,y+.35+random()*.3,z);
      }
    }
    const root=finish();root.name=species;
    root.scale.setScalar(height/new T.Box3().setFromObject(root).max.y);
    return root;
  }
  const bark=species==='dai'?'#9c9780':'#766b50';
  const lean=[(random()-.5)*.5,4.2,(random()-.5)*.5];
  beam(bark,[0,.2,0],lean,species==='dai'?.22:.27);
  part(bark,new T.CylinderGeometry(.25,.36,.4,9),0,.2,0);
  const greens=species==='phuong'?['#477344','#59834a','#71934f']:['#527a42','#6e914e','#8ba45d'];
  function crown(x,y,z,rx,ry,rz) {
    const g=new T.IcosahedronGeometry(1,1).scale(rx,ry,rz).rotateY(random()*Math.PI);
    part(greens[Math.floor(random()*greens.length)],g,x,y,z);
  }
  function flower(x,y,z,white) {
    for (let j=0;j<5;j++) {
      const a=j*Math.PI*.4;
      part(white?'#f4eed7':'#d96542',new T.SphereGeometry(.075,5,3).scale(1,.35,1.5),
        x+.075*Math.sin(a),y,z+.075*Math.cos(a));
    }
    if (white) part('#e2bd50',new T.SphereGeometry(.04,5,3),x,y+.025,z);
  }
  if (species==='bang') {
    for (let tier=0;tier<3;tier++) {
      const spread=3.1-tier*.65, y=4.1+tier*1.35;
      for (let i=0;i<5;i++) {
        const a=i*Math.PI*.4+tier*.9+(random()-.5)*.4, r=spread*(.7+random()*.3);
        const tip=[lean[0]+Math.sin(a)*r,y+(random()-.5)*.45,lean[2]+Math.cos(a)*r];
        beam(bark,[lean[0],y-.7,lean[2]],tip,.10-tier*.02);
        crown(...tip,1.3+random()*.5,.48+random()*.22,1.1+random()*.5);
      }
    }
  } else {
    const frangipani=species==='dai', branches=frangipani?7:11;
    for (let i=0;i<branches;i++) {
      const a=i*2.4+random()*.5, r=(frangipani?1.8:3.1)*(.5+random()*.5);
      const tip=[lean[0]+Math.cos(a)*r,5.1+random()*1.5,lean[2]+Math.sin(a)*r];
      const fork=[lean[0]*.7,2.4+random()*1.1,lean[2]*.7];
      beam(bark,fork,tip,frangipani?.13:.12);
      crown(...tip,frangipani?.8:1.55,frangipani?.5:.7,frangipani?.9:1.5);
      for (let j=0;j<(frangipani?5:7);j++) {
        const x=tip[0]+(random()-.5)*1.6, z=tip[2]+(random()-.5)*1.6;
        if (frangipani) {
          part('#547646',new T.SphereGeometry(1,5,3).scale(.12,.04,.48).rotateY(random()*6),
            x,tip[1]+.3,z);
        }
        flower(x,tip[1]+.42+random()*.25,z,frangipani);
      }
    }
  }
  const root=finish();
  root.name=species;
  root.scale.setScalar(height/new T.Box3().setFromObject(root).max.y);
  return root;
}
