import * as T from 'three';
import { modelBuilder } from './builder.js';

export const villageFenceDepth={woven:.28,hedge:1.2};
export const villageSignSizes={
  wayfinding:[2.9,.45],
  interpretive:[3.25,.7]
};

export function createVillageFence(length,style='woven',seed=10) {
  if(!Number.isFinite(length)||length<.8||!Object.hasOwn(villageFenceDepth,style)||!Number.isInteger(seed)){
    throw new Error('Kiểu, chiều dài hoặc hạt giống hàng rào làng không hợp lệ.');
  }
  const {box,beam,part,finish}=modelBuilder(),posts=Math.max(2,Math.ceil(length/1.45));
  let state=seed;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  box('#8e8060',0,.045,0,length+.18,.09,.26);
  for(let i=0;i<=posts;i++){
    const x=-length/2+i*length/posts,lean=(random()-.5)*.025;
    beam('#806c48',[x-.02,.055,lean],[x+.02,1.12,lean],.055);
    part('#a3a16d',new T.SphereGeometry(.072,6,4),x,1.14,lean);
  }
  for(const y of [.3,.77])beam('#789052',[-length/2,y,0],[length/2,y,0],.055);
  for(let i=0;i<posts;i++){
    const a=-length/2+i*length/posts+.08,b=-length/2+(i+1)*length/posts-.08;
    beam('#66814b',[a,.27,0],[b,.83,0],.026);
    beam('#66814b',[a,.83,0],[b,.27,0],.026);
  }
  if(style==='hedge'){
    const count=Math.max(1,Math.ceil((length-.98)/.46));
    for(let i=0;i<count;i++){
      const x=count===1?0:-length/2+.49+i*(length-.98)/(count-1);
      for(let j=0;j<3;j++){
        const y=.45+j*.22+random()*.1,z=.08+(random()-.5)*.18;
        part(j%2?'#4e713e':'#668647',
          new T.IcosahedronGeometry(.48,1).scale(1,.7,.72),x+(random()-.5)*.2,y,z);
      }
    }
  }
  const root=finish();
  root.name=`village-fence-${style}`;
  root.userData.confidence='estimated';
  return root;
}

export function createVillageSign(kind,text) {
  if(!Object.hasOwn(villageSignSizes,kind)||typeof text!=='string'||!text.trim()){
    throw new Error('Loại hoặc nội dung biển làng không hợp lệ.');
  }
  const {box,beam,sign,finish}=modelBuilder(),[width,depth]=villageSignSizes[kind];
  const board=kind==='wayfinding' ? [1.65,.84] : [1.58,1.02];
  for(const x of [-width*.34,width*.34]){
    box('#76634a',x,board[0]/2,0,.09,board[0],.09);
    beam('#76634a',[x,.03,-.18],[x,.72,0],.035);
  }
  box('#415c4d',0,board[0],-.02,width,board[1],.12);
  sign(text,0,board[0],.055,width-.12,board[1]-.12,
    kind==='wayfinding'?'#365c4b':'#f1ead5',
    kind==='wayfinding'?'#fff1cb':'#405345');
  box(kind==='wayfinding'?'#b8a98a':'#aaa58e',0,.055,0,width,.11,depth);
  const root=finish();
  root.name=`village-sign-${kind}`;
  root.userData.confidence='estimated';
  return root;
}
