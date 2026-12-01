import * as T from 'three';
import { modelBuilder } from './builder.js';

// VR360 node62: forked trunk, horizontal limbs, aerial roots, support poles and square raised bed.
export function createCourtyardBanyan(size=18,seed=62) {
  if (!Number.isFinite(size)||size<14||!Number.isInteger(seed)) throw new Error('Bồn hoặc seed cây đa sân chính không hợp lệ.');
  const builder=modelBuilder(),{part,box,beam,sign,finish}=builder;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const half=size/2,grassY=.46;
  function tube(points,radius,color='#8b826c') {
    part(color,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),16,radius,7,false));
  }
  const bed=modelBuilder();
  bed.box('#a6a18e',0,.07,0,size,.14,size);
  bed.box('#77914d',0,.4,0,size-.6,.12,size-.6);
  for (const side of [-1,1]) {
    for (const [y,height,inset,depth,color] of [
      [.28,.34,.22,.35,'#c7c2ac'],[.17,.07,.07,.14,'#e1dac6'],
      [.39,.045,.04,.08,'#aaa894'],[.53,.1,.13,.26,'#e3dfcc']
    ]) {
      bed.box(color,0,y,side*(half-inset),size,height,depth);
      bed.box(color,side*(half-inset),y,0,depth,height,size);
    }
    for (const corner of [-1,1]) bed.box('#e9e2cd',side*(half-.24),.56,corner*(half-.24),.46,.12,.46);
  }
  const count=Math.floor((size-1.7)/.43);
  for (let side=0;side<4;side++) for(let i=0;i<count;i++) {
    const along=(i/(count-1)-.5)*(size-1.7),edge=half-.78;
    const x=side<2?along:(side===2?-edge:edge),z=side<2?(side===0?-edge:edge):along;
    bed.part(i%3?'#718b42':'#8fa052',new T.IcosahedronGeometry(1,1).scale(.3,.22,.28),x,.68,z);
  }
  for (const x of [-1,1]) for (const z of [-1,1]) {
    const cx=x*(half-2.2),cz=z*(half-2.2);
    bed.part('#5d7e3e',new T.IcosahedronGeometry(1,1).scale(.48,.8,.46),cx,1.13,cz);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      bed.part(i%2?'#e7c86d':'#d99362',new T.IcosahedronGeometry(.085,0),
        cx+Math.sin(a)*.65,.57,cz+Math.cos(a)*.65);
    }
  }
  part('#8a826f',new T.CylinderGeometry(.56,1.03,5.2,16),0,3.06,0);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,x=Math.sin(a),z=Math.cos(a),reach=1.6+random()*.8;
    tube([[x*reach,grassY,z*reach],[x*.85,1.2,z*.85],[x*.53,3.6,z*.53],[.08,5.5,-.06]],.14+random()*.09);
    const g=new T.BufferGeometry(),tx=z*.24,tz=-x*.24;
    g.setAttribute('position',new T.Float32BufferAttribute([
      x*reach+tx,grassY,z*reach+tz,x*.65,2.5,z*.65,x*reach-tx,grassY,z*reach-tz
    ],3));g.computeVertexNormals();part('#8a826f',g);
  }
  const limbs=[
    [8.4,8.6,1.5,4.2,.4],[-7.2,11.8,-2.8,3.8,.38],
    [2.4,13.1,-6.8,5.4,.32],[-4.4,10.5,6.8,4.6,.3],
    [5.9,12.5,5.1,5.8,.28],[-6.3,9.6,3.2,4.9,.27],[5.7,10.6,-4.8,4.7,.29]
  ];
  const clusters=[];
  for(const [i,[x,y,z,fork,radius]] of limbs.entries()){
    tube([[0,fork,0],[x*.32,fork+2,z*.3],[x*.7,y-1.4,z*.8],[x,y,z]],radius);
    for(let j=0;j<4;j++){
      const a=i*2.4+j*1.7,reach=1.1+random()*1.7;
      const tip=[x+Math.sin(a)*reach,y+.3+random()*1.1,z+Math.cos(a)*reach];
      tube([[x*.65,y-1.5,z*.7],[x,y,z],tip],.055+random()*.04);
      const crown={x:tip[0],y:tip[1]+.5,z:tip[2],rx:1.2+random()*.6,ry:.65+random()*.4,rz:1.1+random()*.5};
      clusters.push(crown);
      part(['#527341','#648548','#769451'][i%3],new T.IcosahedronGeometry(1,1)
        .scale(crown.rx*.85,crown.ry*.75,crown.rz*.85),crown.x,crown.y,crown.z);
    }
    for(let j=0;j<2;j++){
      const t=.35+j*.25,rx=x*t,rz=z*t,top=fork+2+(y-fork-2)*t;
      const grounded=i===0&&j===0;
      tube([[rx,top,rz],[rx+.1,top*.7,rz-.06],[rx+.18,grounded?grassY:3.4+random()*1.5,rz+.08]],
        grounded?.07:.025,'#a3947b');
    }
  }
  for(const [limb,foot] of [[1,[-6.2,grassY,-2.7]],[0,[6.1,grassY,3]],[2,[3,grassY,-6.8]]]){
    const [x,y,z]=limbs[limb],tip=[x*.7,y-1.4,z*.8];
    beam('#4d7862',foot,tip,.05);
    box('#9e967c',...tip,.24,.18,.28);
  }
  part('#9c9e8c',new T.DodecahedronGeometry(1,0).scale(.64,.65,.25),.8,1.05,3.6);
  sign('CÂY ĐA · SÂN CHÍNH\nPhỏng dựng theo ảnh 360°',.8,1.13,3.87,1.2,.4,'#596452','#efecdc');
  const root=finish(),planter=bed.finish();planter.name='square-bed';root.add(planter);
  const leafGeometry=new T.BufferGeometry();
  leafGeometry.setAttribute('position',new T.Float32BufferAttribute([
    -.1,0,0, 0,0,-.24, 0,.035,0,
    0,0,-.24, .1,0,0, 0,.035,0,
    .1,0,0, 0,0,.24, 0,.035,0,
    0,0,.24, -.1,0,0, 0,.035,0
  ],3));leafGeometry.computeVertexNormals();
  const leaves=new T.InstancedMesh(leafGeometry,new T.MeshLambertMaterial({side:T.DoubleSide}),clusters.length*140);
  const dummy=new T.Object3D(),colors=['#50733e','#6b8d4b','#86a05b'].map(color=>new T.Color(color));
  let index=0;
  for(const crown of clusters)for(let i=0;i<140;i++){
    const a=random()*Math.PI*2,v=Math.acos(2*random()-1),r=.6+random()*.5;
    dummy.position.set(crown.x+Math.sin(v)*Math.cos(a)*crown.rx*r,
      crown.y+Math.cos(v)*crown.ry*r,crown.z+Math.sin(v)*Math.sin(a)*crown.rz*r);
    dummy.rotation.set((random()-.5)*1.3,random()*Math.PI*2,(random()-.5)*1.1);
    dummy.scale.setScalar(.7+random()*.8);dummy.updateMatrix();
    leaves.setMatrixAt(index,dummy.matrix);leaves.setColorAt(index,colors[index%colors.length]);index++;
  }
  leaves.name='banyan-leaves';leaves.castShadow=leaves.receiveShadow=true;root.add(leaves);
  root.userData.confidence='estimated';root.userData.reference='VR360 node62';
  return root;
}
