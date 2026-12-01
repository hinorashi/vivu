import * as T from 'three';
import { modelBuilder } from './builder.js';
import { createFlag } from './scenery.js';
import { createLotusPatch } from './lotus.js';

const stone='#86918b', light='#acb4a9', dark='#6c7973';
const copingMaterial=new T.MeshLambertMaterial({color:'#798d80',side:T.DoubleSide});
export const memorialFenceDepth=.7, gardenBorderDepth=.6;
export const memorialGateBlocks=[
  [-2.6,0,1.55,1.55],[2.6,0,1.55,1.55],[-6.4,0,1.45,1.45],[6.4,0,1.45,1.45],
  [-10,0,6.2,.7],[10,0,6.2,.7],
  [-1.94,-1.1,.2,2.1],[1.94,-1.1,.2,2.1],
  [-5.62,-.85,.2,1.6],[5.62,-.85,.2,1.6]
];

function relief(builder,x,y,z,width,height) {
  const {box,part,beam}=builder;
  for (const side of [-1,1]) {
    box(light,x+side*width/2,y,z,.045,height,.035);
    box(light,x,y+side*height/2,z,width,.045,.035);
  }
  const r=Math.min(width,height)*.26;
  part(light,new T.TorusGeometry(r,.018,4,12),x,y,z+.03);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    beam(light,[x,y,z+.03],[x+Math.sin(a)*r*.85,y+Math.cos(a)*r*.85,z+.03],.018);
  }
}

function coping(builder,width,y,depth,x=0) {
  builder.roof('stone-coping',copingMaterial,width,depth,y,.16,false,x);
  for (let i=0;i<=Math.floor(width/.16);i++) {
    const px=x-width/2+.03+i*.16;
    for (const side of [-1,1]) {
      builder.beam('#95a394',[px,y+.17,0],[px,y+.02,side*depth/2],.025);
    }
  }
}

// Grey stone panels and low green-grey coping, observed beside VR360 node54.
export function createMemorialFence(length) {
  if (!Number.isFinite(length)||length<1.5) throw new Error('Chiều dài tường không hợp lệ.');
  const builder=modelBuilder(), {box,finish}=builder;
  const bays=Math.max(1,Math.ceil(length/3.2)), span=(length-.64)/bays;
  box(dark,0,.12,0,length,.24,.64);
  for (let i=0;i<=bays;i++) {
    const x=-length/2+.32+i*span;
    box(stone,x,.83,0,.38,1.5,.4);
    box(light,x,1.54,0,.57,.13,.57);
    box(dark,x,1.66,0,.48,.12,.48);
    box(light,x,1.76,0,.64,.08,.64);
  }
  for (let i=0;i<bays;i++) {
    const x=-length/2+.32+(i+.5)*span, width=span-.38;
    box(stone,x,.77,0,width,1.1,.32);
    for (const side of [-1,1]) relief(builder,x,.78,side*.18,width-.12,.78);
    box(light,x,1.34,0,width,.12,.45);
  }
  coping(builder,length-.1,1.4,.48);
  return finish();
}

// A new variant: the earlier red-roofed createGate remains available.
export function createMemorialGate() {
  const builder=modelBuilder(), {box,part,sign,finish}=builder;
  for (const x of [-6.4,-2.6,2.6,6.4]) {
    const tall=Math.abs(x)<3, height=tall?5.9:4.35, width=tall?1.05:.94;
    box(dark,x,.14,0,width+.5,.28,width+.5);
    box(light,x,.37,0,width+.25,.18,width+.25);
    box(stone,x,(height+.35)/2,0,width,height-.35,width);
    for (const side of [-1,1]) relief(builder,x,2.45,side*(width/2+.025),width-.18,tall?3.5:2.6);
    box(light,x,height,0,width+.2,.19,width+.2);
    box(stone,x,height+.56,0,width+.24,.95,width+.24);
    for (const side of [-1,1]) relief(builder,x,height+.56,side*(width/2+.14),width-.1,.7);
    box(light,x,height+1.07,0,width+.48,.13,width+.48);
    part(stone,new T.SphereGeometry(.24,10,6).scale(1,.65,1),x,height+1.28,0);
  }
  box(stone,0,4.78,0,5.2,.9,1);
  relief(builder,0,4.53,.52,3.8,.24);
  sign('KHÔNG CÓ GÌ QUÝ HƠN ĐỘC LẬP, TỰ DO',0,4.99,.53,4.05,.34,'#5b6961','#e8ca76');
  coping(builder,5.9,5.26,1.25);
  for (const side of [-1,1]) {
    box(stone,side*4.5,3.36,0,2.9,.55,.88);
    relief(builder,side*4.5,3.36,.46,2.35,.35);
    coping(builder,3.65,3.65,1.08,side*4.5);
    for (const [x,z,height,depth] of [[side*1.94,-1.1,3.7,2.1],[side*5.62,-.85,2.75,1.6]]) {
      box('#71372c',x,height/2,z,.12,height,depth);
      for (let i=0;i<6;i++) box('#a5583e',x+side*.075,height*.55,z-depth*.42+i*depth*.168,.025,height*.78,.035);
      for (const y of [.22,height*.35,height*.92]) box('#c1a06b',x+side*.075,y,z,.035,.055,depth*.94);
    }
  }
  const root=finish(), flank=createMemorialFence(6.2);
  for (const side of [-1,1]) {
    const wall=flank.clone(true); wall.name='flank-wall'; wall.position.x=side*10; root.add(wall);
  }
  return root;
}

export function createGardenBorder(length) {
  if (!Number.isFinite(length)||length<.5) throw new Error('Chiều dài bồn cây không hợp lệ.');
  const {box,part,finish}=modelBuilder();
  box('#a6a38f',0,.08,0,length,.16,.34);
  const count=Math.ceil(length/.45);
  for (let i=0;i<count;i++) {
    const x=-length/2+(i+.5)*length/count;
    part(i%3?'#718e49':'#8b9e53',
      new T.IcosahedronGeometry(1,1).scale(Math.min(.27,length/count*.5),.2,.27),x,.29,0);
  }
  return finish();
}

export function createCourtPlanter(kind='bonsai',seed=29) {
  if (!['bonsai','lotus'].includes(kind)||!Number.isInteger(seed)) throw new Error('Chậu cây không hợp lệ.');
  const builder=modelBuilder(), {part,box,beam,finish}=builder;
  const profile=[[.46,.12],[.5,.18],[.56,.25],[.72,.65],[.84,.76],[.84,.84],[.75,.84],[.7,.75]];
  part('#3e777d',new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),16));
  for (const x of [-.34,.34]) for (const z of [-.34,.34]) box('#9eaa8b',x,.08,z,.18,.16,.18);
  for (const [radius,y] of [[.5,.23],[.81,.78]]) {
    part('#c5ad60',new T.TorusGeometry(radius,.025,4,32).rotateX(Math.PI/2),0,y,0);
  }
  part('#525a38',new T.CircleGeometry(.7,24).rotateX(-Math.PI/2),0,.76,0);
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    part('#c5ad60',new T.SphereGeometry(1,6,4).scale(.06,.1,.025).rotateY(a),
      Math.sin(a)*.67,.53,Math.cos(a)*.67);
  }
  if (kind==='bonsai') {
    beam('#7e7256',[0,.75,0],[.15,1.7,-.05],.1);
    beam('#7e7256',[.15,1.7,-.05],[-.12,2.35,.05],.075);
    for (const [x,y,z,r] of [[-.45,1.4,.12,.54],[.45,1.8,-.12,.52],[-.12,2.35,.04,.62]]) {
      beam('#7e7256',[.1,Math.max(1,y-.2),0],[x,y,z],.05);
      part('#476d3c',new T.IcosahedronGeometry(1,1).scale(r,.23,r*.8),x,y,z);
    }
  }
  let sites;
  if (kind==='lotus') {
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    sites=[];
    for (let i=0;i<14;i++) {
      const a=i*2.4,r=.52*Math.sqrt((i+.5)/14), x=Math.sin(a)*r,z=Math.cos(a)*r,y=.9+rand()*.45;
      sites.push({kind:'leaf',x,y,z,yaw:a,scale:[1.1,2,1.1]});
      if (i%4===0) sites.push({kind:i%3?'open':'bud',x,y:.76,z,yaw:a,scale:[.85,1.4,.85]});
      beam('#62824a',[x,.76,z],[x,y,z],.012);
    }
  }
  const root=finish();
  if (sites) {
    const plants=createLotusPatch(sites); plants.name='potted-lotus'; root.add(plants);
  }
  return root;
}

export function createCourtLamp() {
  const {part,beam,finish}=modelBuilder();
  part('#8f9383',new T.CylinderGeometry(.22,.27,.25,10),0,.125,0);
  part('#435d50',new T.CylinderGeometry(.055,.095,3.65,8),0,2.05,0);
  for (const side of [-1,1]) {
    beam('#435d50',[0,3.45,0],[side*.48,3.8,0],.035);
    part('#e2e4c8',new T.SphereGeometry(.22,12,8),side*.48,3.97,0);
    part('#596957',new T.CylinderGeometry(.16,.1,.12,8),side*.48,3.77,0);
  }
  return finish();
}

export function createMemorialFlowerBed(width=9,depth=4.5) {
  if (![width,depth].every(Number.isFinite)||width<5||depth<3) throw new Error('Bồn hoa không hợp lệ.');
  const {part,box,beam,sign,finish}=modelBuilder(), sites=[];
  part('#aca991',new T.CylinderGeometry(1,1,.24,48).scale(width/2,1,depth/2),0,.12,0);
  part('#658343',new T.SphereGeometry(1,32,8,0,Math.PI*2,0,Math.PI/2)
    .scale(width/2-.16,.95,depth/2-.16),0,.24,0);
  for (let i=0;i<60;i++) {
    const a=i*Math.PI/30,x=Math.cos(a)*(width/2-.2),z=Math.sin(a)*(depth/2-.2);
    part(i%3?'#dca05e':'#d56b79',new T.IcosahedronGeometry(.075,0),x,.34,z);
  }
  for (let i=-3;i<=3;i++) {
    const scale=i===0?2.8:1.75-Math.abs(i)*.12;
    sites.push({kind:'open',x:i*width*.115,y:.72,z:.55,yaw:i*.33,scale:[scale,.8,scale]});
  }
  sign('LÀNG SEN QUÊ BÁC',0,.47,depth/2+.025,width*.62,.34,'#4d6c3e','#f0dfa4');
  beam('#e1dfd1',[0,.2,-depth/2-1.2],[0,11,-depth/2-1.2],.085);
  box('#a7a48e',0,.2,-depth/2-1.2,1.1,.4,1.1);
  const root=finish(), flowers=createLotusPatch(sites), flag=createFlag(2.4);
  flowers.name='ornamental-lotus'; root.add(flowers);
  flag.position.set(.09,10.1,-depth/2-1.2); root.add(flag);
  return root;
}
