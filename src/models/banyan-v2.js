import * as T from 'three';
import { modelBuilder } from './builder.js';

// VR360 node176: buttressed multi-ridged trunk, hanging roots and a stele in a round bed.
export function createBanyanV2(seed=176) {
  if (!Number.isInteger(seed)) throw new Error('Seed cây đa không hợp lệ.');
  const {part,box,sign,finish}=modelBuilder();
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function rootTube(points,radius,color='#81735b') {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    part(color,new T.TubeGeometry(curve,12,radius,6,false));
  }
  part('#7c735e',new T.CylinderGeometry(.65,1.25,8,14),0,4.15,0);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6, r=.7+rand()*.3, x=Math.sin(a),z=Math.cos(a), reach=1.5+rand()*.65;
    rootTube([[x*reach,.2,z*reach],[x*r,.7,z*r],[x*r*.85,3.5,z*r*.85],
      [x*.48,7.4,z*.48]],.12+rand()*.1,i%3?'#8a8068':'#6e6755');
    const g=new T.BufferGeometry();
    const tangent=[z*.17,0,-x*.17];
    g.setAttribute('position',new T.Float32BufferAttribute([
      x*reach+tangent[0],.16,z*reach+tangent[2],
      x*.65,2.2,z*.65,
      x*reach-tangent[0],.16,z*reach-tangent[2]
    ],3)); g.computeVertexNormals(); part('#7c735e',g);
  }
  for (let i=0;i<11;i++) {
    const a=i*2.4, reach=5.2+rand()*2.2, x=Math.sin(a)*reach,z=Math.cos(a)*reach, y=9+rand()*3;
    rootTube([[0,5.5,0],[x*.3,8,z*.3],[x*.72,y,z*.72],[x,y+.6,z]],.16+rand()*.12);
    const rootCount=2+Math.floor(rand()*3);
    for (let j=0;j<rootCount;j++) {
      const grounded=j===0, t=grounded?.28+rand()*.22:.35+rand()*.5;
      const rx=x*t+(rand()-.5)*.4,rz=z*t+(rand()-.5)*.4, top=8+(y-8)*t;
      const bottom=grounded?.3:3+rand()*3;
      rootTube([[rx,top,rz],[rx+.12,top*.65,rz-.06],[rx+.08,bottom,rz+.07]],
        grounded?.033:.018,'#968570');
    }
    for (let j=0;j<4;j++) {
      const angle=a+(rand()-.5)*1.1, r=reach*(.45+j*.17), h=y+.7+rand()*1.7;
      part(['#496e3c','#587c43','#66874c'][i%3],
        new T.IcosahedronGeometry(1,1).scale(2.2+rand(),1.1+rand()*.7,2+rand()),
        Math.sin(angle)*r,h,Math.cos(angle)*r);
    }
  }
  part('#a8a18e',new T.RingGeometry(5.15,5.38,64).rotateX(-Math.PI/2),0,.23,0);
  part('#9c9785',new T.CylinderGeometry(5.38,5.38,.22,64,1,true),0,.12,0);
  part('#829458',new T.CircleGeometry(5.15,64).rotateX(-Math.PI/2),0,.12,0);
  part('#bbb39c',new T.RingGeometry(5.4,5.9,64).rotateX(-Math.PI/2),0,.035,0);
  for (let i=0;i<80;i++) {
    const a=i*2.4,r=2.4+rand()*2.6,x=Math.sin(a)*r,z=Math.cos(a)*r;
    part(i%3?'#8a9e5e':'#9ba66b',new T.ConeGeometry(.035,.18+rand()*.14,3),
      x,.23,z);
  }
  part('#9a9a8b',new T.DodecahedronGeometry(1,1).scale(.85,.95,.4),0,1.05,3.5);
  sign('CÂY ĐA\nSÂN VẬN ĐỘNG LÀNG SEN\nPhỏng dựng',0,1.05,3.89,1.05,.78,'#3b403b','#e6e2ce');
  for (const x of [2.4,3.6]) box('#868b7b',x,.8,2.05,.065,1.6,.065);
  sign('CÂY ĐA · LÀNG SEN\nKhông gian di sản · minh họa',3,1.65,2.1,1.6,.7,'#38698a','#edf0d9');
  const model=finish(); model.name='banyan-v2';
  return model;
}
