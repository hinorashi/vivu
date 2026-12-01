import * as T from 'three';
import { modelBuilder } from './builder.js';
import { createGardenTree } from './garden-trees.js';

export const courtyardDetailSizes={
  steps:[5.8,1.35],incense:[3.8,2.4],lamp:[.8,.8],planter:[2.6,2.6]
};

// Furnishing silhouettes from VR360 nodes 60/62; the bronze burner is illustrative.
export function createCourtyardDetail(kind,{species='dai',height=3.4,seed=29}={}) {
  if (!Object.hasOwn(courtyardDetailSizes,kind)) throw new Error('Chi tiết sân trong không hợp lệ.');
  const {part,box,beam,finish}=modelBuilder();
  function curve(color,points,radius) {
    part(color,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),16,radius,6,false));
  }
  function ring(color,radius,y,tube=.025) {
    part(color,new T.TorusGeometry(radius,tube,5,32).rotateX(Math.PI/2),0,y,0);
  }
  if (kind==='steps') {
    for (let i=0;i<3;i++) {
      const top=(3-i)*.7/3;
      box('#e1d9c5',0,top/2,-.45+i*.45,4.8,top,.45);
      box('#f0e7d4',0,top-.025,-.45+i*.45,4.87,.05,.46);
    }
    for (const side of [-1,1]) {
      box('#b7b7a5',side*2.65,.18,0,.4,.36,1.35);
      for (const z of [-.49,.49]) {
        const top=z<0?1.65:1.15;
        box('#d0d0bd',side*2.65,top/2,z,.24,top,.24);
        part('#e1dfcb',new T.SphereGeometry(.18,10,6),side*2.65,top+.05,z);
      }
      beam('#d9d8c3',[side*2.65,1.55,-.49],[side*2.65,1.05,.49],.085);
      for (const z of [-.25,0,.25]) {
        const y=1.3-z*.5;
        box('#c9cbb6',side*2.65,(y+.35)/2,z,.1,y-.35,.1);
      }
    }
  } else if (kind==='incense') {
    box('#c3bcaa',0,.1,0,3.8,.2,2.4);
    for (let i=0;i<3;i++) {
      const a=i*Math.PI*2/3;
      beam('#626352',[Math.sin(a)*.5,.85,Math.cos(a)*.5],[Math.sin(a)*.77,.24,Math.cos(a)*.77],.13);
    }
    const profile=[[.46,.65],[.72,.79],[.91,1.12],[.91,1.35],[.78,1.35],[.69,1.02],[0,1.02]];
    part('#797452',new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),32));
    part('#9a9380',new T.CircleGeometry(.7,32).rotateX(-Math.PI/2),0,1.08,0);
    ring('#b29a5b',.89,1.3,.04);ring('#a48d52',.67,.8);
    for (const side of [-1,1]) {
      curve('#777656',[[side*.85,1.15,0],[side*1.35,1.25,0],[side*1.5,1.85,0],[side*1.26,1.95,0]],.09);
    }
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      part('#a89760',new T.SphereGeometry(1,6,4).scale(.07,.13,.025).rotateY(a),
        Math.sin(a)*.84,1.07,Math.cos(a)*.84);
    }
  } else if (kind==='lamp') {
    part('#9b9e8d',new T.CylinderGeometry(.32,.39,.3,12),0,.15,0);
    part('#365947',new T.CylinderGeometry(.065,.13,3.7,10),0,2.15,0);
    ring('#b49b5b',.13,.5);
    for (const side of [-1,1]) {
      curve('#365947',[[0,3.5,0],[side*.3,3.55,0],[side*.63,3.96,0],[side*.63,4.1,0]],.045);
      part('#f3efda',new T.SphereGeometry(.24,14,10),side*.63,4.23,0);
    }
    part('#365947',new T.CylinderGeometry(.045,.065,.42,8),0,4.05,0);
    part('#f3efda',new T.SphereGeometry(.27,14,10),0,4.52,0);
  } else {
    if (!['dai','tung','giay'].includes(species)||!Number.isFinite(height)||height<1||height>6||!Number.isInteger(seed)) {
      throw new Error('Cây trong chậu không hợp lệ.');
    }
    const profile=[[.85,.13],[.93,.23],[1.08,.7],[1.2,.82],[1.2,.94],[1.08,.94],[1.02,.8]];
    part('#758981',new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),8).rotateY(Math.PI/8));
    part('#525542',new T.CircleGeometry(1.02,16).rotateX(-Math.PI/2),0,.82,0);
    for (const x of [-.65,.65]) for(const z of [-.65,.65])box('#929c8c',x,.08,z,.27,.16,.27);
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      part('#c2aa64',new T.BoxGeometry(.52,.3,.035).rotateY(a),Math.sin(a)*1.02,.52,Math.cos(a)*1.02);
    }
    ring('#c2b16e',1.17,.9);ring('#a1aa94',.94,.25);
  }
  const root=finish();
  if (kind==='planter') {
    const tree=createGardenTree(species,height,seed);tree.name='potted-tree';tree.position.y=.83;root.add(tree);
  }
  if (kind==='incense') {
    const sticks=modelBuilder();
    for (let i=0;i<19;i++) {
      const a=i*2.39996,r=.35*Math.sqrt(i/19),x=Math.sin(a)*r,z=Math.cos(a)*r,top=1.8+(i%5)*.11;
      sticks.beam('#963d2a',[x,1.08,z],[x,1.42,z],.012);
      sticks.beam('#c9a16d',[x,1.42,z],[x,top,z],.011);
      sticks.beam('#a25334',[x,top,z],[x,top+.025,z],.014);
    }
    const group=sticks.finish();group.name='incense-sticks';root.add(group);
  }
  return root;
}
