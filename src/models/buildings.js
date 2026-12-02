import * as T from 'three';
import { modelBuilder } from './builder.js';
import { thatchDoorway } from '../house-access.js';

// Variants are additive: keep old styles and add e.g. `memorial-v2` when a design changes.
export const buildingStyles = ['thatch','kitchen','memorial','dinh','nhatho','vanhoa',
  'baiduong','trungbay','memorial-v2','ngoi-tre','nha-go','loren','lao','den','thatch-open'];
export const footprintBuildingStyles = [
  'reception-hall','memorial-annex','registration-hall','service-house',
  'parking-office','service-kiosk'
];

function footprintShape(points, scale=1) {
  return new T.Shape(points.slice(0, -1).map(([x,z])=>new T.Vector2(x*scale,-z*scale)));
}

function footprintRoof(shape, material, y, bevelSize, builder, name) {
  const geometry=new T.ExtrudeGeometry(shape,{
    depth:.22,
    bevelEnabled:true,
    bevelThickness:.18,
    bevelSize,
    bevelSegments:1
  }).rotateX(-Math.PI/2).translate(0,y,0);
  builder.textured(name,material,geometry);
}

export function createFootprintBuilding(style, points, assets) {
  if(!footprintBuildingStyles.includes(style)||!Array.isArray(points)||points.length<4||!assets?.tile){
    throw new Error('Kiểu, mặt bằng hoặc tài nguyên mô hình footprint không hợp lệ.');
  }
  const {part,box,beam,sign,textured,finish}=modelBuilder();
  const ring=points.map(([x,z])=>[x,z]);
  if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])ring.push([...ring[0]]);
  const annex=style==='memorial-annex', registration=style==='registration-hall';
  const reception=style==='reception-hall';
  const kiosk=style==='service-kiosk', parking=style==='parking-office';
  const height=kiosk?2.8:parking?3.15:registration?3.55:annex?3.8:reception?4:3.25;
  const wallColor=reception?'#e8dfc7':registration?'#c76845':parking?'#d4c9b2':kiosk?'#dfcfad':
    annex?'#9d6b4f':'#d8cdb6';
  const trimColor=reception?'#8f3d2d':registration?'#8c3829':parking?'#745441':kiosk?'#8a4b32':
    annex?'#6e3024':'#8d5d43';
  const glassColor=registration?'#51736b':parking?'#617b76':'#78958d';
  const wallGeometry=new T.ExtrudeGeometry(footprintShape(ring),{
    depth:height,bevelEnabled:false
  }).rotateX(-Math.PI/2);
  part(wallColor,wallGeometry);
  const baseGeometry=new T.ExtrudeGeometry(footprintShape(ring),{
    depth:.28,bevelEnabled:false
  }).rotateX(-Math.PI/2);
  part('#aaa69b',baseGeometry);

  const center=ring.slice(0,-1).reduce((sum,p)=>[sum[0]+p[0]/(ring.length-1),sum[1]+p[1]/(ring.length-1)],[0,0]);
  for(let i=0;i<ring.length-1;i++){
    const a=ring[i],b=ring[i+1],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<2)continue;
    const middle=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    let normal=[-dz/length,dx/length];
    if((normal[0]*(middle[0]-center[0])+normal[1]*(middle[1]-center[1]))<0){
      normal=[-normal[0],-normal[1]];
    }
    const angle=-Math.atan2(dz,dx);
    const bays=Math.max(1,Math.floor(length/(annex?3.8:3.2)));
    const width=Math.min(2.35,length/bays*.68);
    for(let bay=0;bay<bays;bay++){
      const t=(bay+.5)/bays;
      const x=a[0]+dx*t+normal[0]*.055,z=a[1]+dz*t+normal[1]*.055;
      const window=new T.BoxGeometry(width,annex?1.55:1.35,.1).rotateY(angle);
      part(glassColor,window,x,annex?2.05:1.85,z);
      const sill=new T.BoxGeometry(width+.15,.1,.18).rotateY(angle);
      part('#eee2c9',sill,x,annex?1.22:1.12,z+normal[1]*.01);
    }
    for(let bay=0;bay<=bays;bay++){
      const t=bay/bays,x=a[0]+dx*t+normal[0]*.1,z=a[1]+dz*t+normal[1]*.1;
      part(trimColor,new T.CylinderGeometry(.09,.12,height-.15,8),x,(height-.15)/2+.15,z);
    }
    beam(trimColor,[a[0],height-.12,a[1]],[b[0],height-.12,b[1]],.08);
  }

  footprintRoof(footprintShape(ring),assets.tile,height-.05,.45,{textured},'tiled-footprint-roof');
  if(annex){
    const clerestoryHeight=1.1;
    const clerestory=new T.ExtrudeGeometry(footprintShape(ring,.58),{
      depth:clerestoryHeight,bevelEnabled:false
    }).rotateX(-Math.PI/2).translate(0,height+.18,0);
    part('#7b4935',clerestory);
    footprintRoof(footprintShape(ring,.62),assets.tile,height+clerestoryHeight,.3,
      {textured},'upper-tiled-footprint-roof');
  }else if(reception){
    const [,a,b]=ring.slice(0,-1).map((p,i)=>[
      Math.hypot(ring[i+1][0]-p[0],ring[i+1][1]-p[1]),p,ring[i+1]
    ]).sort((a,b)=>b[0]-a[0])[0];
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const middle=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    let normal=[-dz/length,dx/length];
    if(normal[0]*(middle[0]-center[0])+normal[1]*(middle[1]-center[1])<0)normal=[-normal[0],-normal[1]];
    const angle=Math.atan2(normal[0],normal[1]);
    const porchX=middle[0]+normal[0]*1.2,porchZ=middle[1]+normal[1]*1.2;
    part('#c7bca7',new T.BoxGeometry(length*.72,.22,2.4).rotateY(angle),
      porchX,.11,porchZ);
    for(const side of [-1,1]){
      const t=side*.28;
      part(trimColor,new T.CylinderGeometry(.14,.18,3.1,12),
        porchX+dx*t+normal[0]*.55,1.55,porchZ+dz*t+normal[1]*.55);
    }
    footprintRoof(footprintShape([
      [a[0]+dx*.14,a[1]+dz*.14],[a[0]+dx*.86,a[1]+dz*.86],
      [a[0]+dx*.86+normal[0]*2.7,a[1]+dz*.86+normal[1]*2.7],
      [a[0]+dx*.14+normal[0]*2.7,a[1]+dz*.14+normal[1]*2.7],
      [a[0]+dx*.14,a[1]+dz*.14]
    ]),assets.tile,3.28,.25,{textured},'entrance-canopy');
    sign('PHÒNG TIẾP KHÁCH VÀ HỘI TRƯỜNG',
      middle[0]+normal[0]*.12,3.25,middle[1]+normal[1]*.12,
      Math.min(16,length*.72),.72,'#7f3528','#fff0ce');
    const root=finish(),signMesh=root.getObjectByName('sign');
    signMesh.rotation.y=angle;
    root.userData.confidence='estimated';
    return root;
  }else if(registration){
    const lengths=ring.slice(0,-1).map((p,i)=>[
      Math.hypot(ring[i+1][0]-p[0],ring[i+1][1]-p[1]),p,ring[i+1]
    ]).sort((a,b)=>b[0]-a[0]);
    const [,a,b]=lengths[0],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    part('#7f3327',new T.BoxGeometry(length*.92,.28,.18).rotateY(-angle),
      mid[0],height+.08,mid[1]);
    for(let i=-2;i<=2;i++){
      const x=mid[0]+Math.cos(angle)*length*i/6;
      const z=mid[1]+Math.sin(angle)*length*i/6;
      part('#7f3327',new T.CylinderGeometry(.11,.14,height-.15,10),
        x,(height-.15)/2+.15,z);
    }
  }else if(kiosk){
    const roof=footprintShape(ring,.92);
    footprintRoof(roof,assets.tile,height+.12,.38,{textured},'awning-roof');
    const edges=ring.slice(0,-1).map((p,i)=>[
      Math.hypot(ring[i+1][0]-p[0],ring[i+1][1]-p[1]),p,ring[i+1]
    ]).sort((a,b)=>b[0]-a[0]);
    const [,a,b]=edges[0],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const normal=[-dz/length,dx/length];
    for(let i=-1;i<=1;i++){
      const t=.5+i*.22;
      part(trimColor,new T.CylinderGeometry(.08,.11,height+.1,8),
        a[0]+dx*t+normal[0]*.2,(height+.1)/2,a[1]+dz*t+normal[1]*.2);
    }
  }else{
    const lengths=ring.slice(0,-1).map((p,i)=>[
      Math.hypot(ring[i+1][0]-p[0],ring[i+1][1]-p[1]),p,ring[i+1]
    ]).sort((a,b)=>b[0]-a[0]);
    const [,a,b]=lengths[0];
    box('#80604b',(a[0]+b[0])/2,height+.55,(a[1]+b[1])/2,
      Math.max(4,Math.hypot(b[0]-a[0],b[1]-a[1])*.72),.25,.24);
  }
  const root=finish();
  root.userData.confidence='estimated';
  return root;
}

export function createBuilding(style, w, depth, assets) {
  if (!buildingStyles.includes(style)
    || !Number.isFinite(w) || !Number.isFinite(depth) || w<=0 || depth<=0) {
    throw new Error('Kiểu hoặc kích thước mô hình nhà không hợp lệ.');
  }
  const {part,box,sign,textured,beam,roof:roofMesh,model,finish}=modelBuilder();
  const thatch = ['thatch','thatch-open','kitchen','ngoi-tre'].includes(style), timber = thatch ? '#796044' : '#783d30';
  const h = thatch ? 2.6 : style === 'memorial' ? 4.1 : 3.2;
  const front=depth/2;
  if (style === 'vanhoa') {
    box('#c1b8a7',0,.18,0,w+.8,.36,depth+.8);
    box('#e8dcc2',0,2.55,0,w,4.75,depth);
    box('#c4b59c',0,4.85,0,w+.3,.25,depth+.3);
    box('#a2745c',0,.3,front+.8,14,.25,1.8);
    box('#dfd1b7',0,4.25,front+.85,14,.6,1.9);
    for (const x of [-5.8,-2.9,2.9,5.8]) {
      box('#ded1b9',x,2.25,front+1.45,.38,3.9,.38);
      box('#b7a792',x,.4,front+1.45,.58,.25,.58);
    }
    box('#76584a',0,1.65,front+.06,3.2,2.9,.12);
    box('#b99c76',0,1.65,front+.13,.08,2.9,.04);
    for (const x of [-9,-6,-3,3,6,9]) {
      box('#79695a',x,2.45,front+.05,1.8,1.9,.1);
      box('#afc1b4',x,2.45,front+.12,1.55,1.65,.04);
      box('#79695a',x,2.45,front+.16,.06,1.65,.04);
    }
    const W=w/2+.65,D=depth/2+.65,y=4.95,peak=7.15;
    const a=[-W,y,-D],b=[W,y,-D],c1=[W,y,D],d1=[-W,y,D],l=[-W,peak,0],r=[W,peak,0];
    const roof=new T.BufferGeometry();
    roof.setAttribute('position',new T.Float32BufferAttribute([a,l,r,a,r,b,d1,c1,r,d1,r,l,a,d1,l,b,r,c1].flat(),3));
    roof.computeVertexNormals(); part('#a65c46',roof);

    sign('NHÀ VĂN HÓA KIM LIÊN',0,4.25,front+1.81,12.8,.9,'#923c31','#fff0c8');
    return finish();
  }

  function woven(width, height, x, y, z, angle=0) {
    const g = new T.PlaneGeometry(width, height), uv = g.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i, uv.getX(i)*width/2, uv.getY(i)*height/2);
    g.rotateY(angle);
    textured('woven-wall', assets.bamboo, g, x, y, z);
  }
  if (thatch || ['memorial','memorial-v2','baiduong','trungbay','nha-go','loren','lao','den'].includes(style)) {
    if (!assets) throw new Error('Thiếu tài nguyên phỏng dựng di tích.');
  }
  // Village smithy of Cố Điền (VR360 node7): open thatched shed, half bamboo walls, furnace and anvil.
  if (style === 'loren') {
    const H=2.3;
    box('#9d8c70',0,.06,0,w,.12,depth);
    for (const x of [-1,0,1]) for (const z of [-1,1]) {
      part(timber,new T.CylinderGeometry(.09,.12,H,8),x*(w/2-.2),H/2,z*(depth/2-.2));
    }
    box('#6c563e',0,H-.06,0,w-.2,.14,depth-.2);
    woven(w-.4,1.2,0,.72,-depth/2+.2);
    for (const s of [-1,1]) woven(depth*.7,1.2,s*(w/2-.2),.72,-depth*.12,Math.PI/2);
    box('#8a4b35',-w*.22,.5,-depth*.15,1.2,1,1.1);
    box('#e0632a',-w*.22,1.02,-depth*.15,.6,.05,.5);
    part('#6b4f34',new T.CylinderGeometry(.22,.25,.45,10),w*.15,.34,.15);
    box('#3d3d3d',w*.15,.68,.15,.55,.22,.25);
    roofMesh('thatched-roof',assets.thatch,w+1.4,depth+1.4,H,Math.min(2,depth*.42),false);
    return finish();
  }
  // Teacher Vương Thúc Quý's house (VR360 node14): tiled roof, plank facade, plastered gables, brick yard.
  if (style === 'nha-go') {
    const H=2.9, z=depth*.18, bays=5, bay=(w-.6)/bays;
    box('#a9573f',0,.15,0,w+1,.3,depth+1);
    box('#b0634a',0,.03,front+3,w,.06,4.2);
    for (const s of [-1,1]) box('#e6e0d2',s*(w/2-.15),H/2+.3,0,.3,H,depth);
    box('#6e5039',0,H/2+.3,-depth/2+.2,w-.3,H,.15);
    for (let i=0;i<bays;i++) {
      const x=(i-(bays-1)/2)*bay;
      box(i===2?'#2a1f17':'#7a5a40',x,H*.45+.3,z,bay*.92,H*.9,.1);
      if (i!==2) for (const dx of [-.3,0,.3]) box('#5a4130',x+dx*bay,H*.45+.3,z+.06,.04,H*.85,.03);
    }
    for (let i=0;i<=bays;i++) {
      const x=(i/bays-.5)*(w-.6);
      part('#5d4330',new T.CylinderGeometry(.12,.15,H,10),x,H/2+.3,front-.35);
      part('#a39b8c',new T.CylinderGeometry(.2,.22,.16,10),x,.38,front-.35);
    }
    box('#5a4130',0,H+.2,front-.35,w-.3,.2,.22);
    roofMesh('tiled-roof',assets.tile,w+1.4,depth+1.6,H+.3,Math.min(2.4,depth*.34),false);
    return finish();
  }
  // Memorial house gifted by Laos (VR360 nodes 164–173): open ground floor on dark-red columns,
  // timber upper floor with gallery, two-tier steep tiled roof.
  if (style === 'lao') {
    const red='#6b2a1f', floor=2.6, H=2.6, top=floor+.3+H;
    box('#8c8a82',0,.08,0,w+1.2,.16,depth+1.2);
    for (let i=0;i<=4;i++) for (let j=0;j<=3;j++) {
      part(red,new T.CylinderGeometry(.2,.24,floor,10),(i/4-.5)*(w-.6),floor/2+.16,(j/3-.5)*(depth-.6));
    }
    box('#5a2a1e',0,floor+.15,0,w,.3,depth);
    box('#8a4a2e',0,floor+.3+H/2,0,w-1.8,H,depth-1.8);
    for (let i=-2;i<=2;i++) box('#d9b46a',i*(w-1.8)/5,floor+.3+H*.55,(depth-1.8)/2+.05,.9,1.1,.05);
    for (const s of [-1,1]) {
      box('#4f2219',0,floor+.85,s*(depth/2-.05),w,.08,.1);
      box('#4f2219',s*(w/2-.05),floor+.85,0,.1,.08,depth);
    }
    for (let i=0;i<9;i++) box(i%2?'#9a9184':'#a39b8e',0,(i+.5)*floor/9,front+.25+(8-i)*.32,2.2,.18,.32);
    roofMesh('lower-tiled-roof',assets.tile,w+1.6,depth+1.6,top,2,true);
    roofMesh('upper-tiled-roof',assets.tile,w*.62,depth*.55,top+1.5,1.8,true);
    return finish();
  }
  // Đền làng Sen (VR360 node178): small plastered shrine behind a walled yard and a green iron gate.
  if (style === 'den') {
    const plaster='#e9e4d6', core=depth-1.2, gz=front+5, side=w/2+1;
    box('#b9b3a6',0,.2,0,w+.6,.4,depth+.6);
    box(plaster,0,1.9,-.3,w-.4,3,core);
    for (let i=0;i<4;i++) part('#8c3b2a',new T.CylinderGeometry(.16,.18,3,10),(i/3-.5)*(w-.8),1.9,front-.3);
    box('#2c4a3a',0,1.5,core/2-.24,1.6,2.2,.08);
    roofMesh('tiled-roof',assets.tile,w+1.4,depth+1.2,3.4,1.6,true);
    for (const s of [-1,1]) {
      box(plaster,s*1.6,1.6,gz,.7,3.2,.7);
      box('#d9d3c4',s*1.6,3.35,gz,.9,.3,.9);
      box(plaster,s*(1.95+side)/2,.8,gz,side-1.95,1.6,.25);
      box(plaster,s*side,.8,(gz-depth/2-1)/2,.25,1.6,gz+depth/2+1);
      box('#2f5c45',s*.62,1.2,gz,1.2,2.4,.08);
    }
    box(plaster,0,.8,-depth/2-1,2*side,1.6,.25);
    return finish();
  }
  // Red-lacquered hall on a stone plinth (VR360 nodes 9, 41, 46, 47 of the memorial complex).
  function lacquerHall({base, wallHeight, bays, columnRows, rail}) {
    const red='#9a2f22', wood='#7b3524', stone='#aaa497', edge=depth/2+.8;
    box(stone,0,base/2,0,w+1.6,base,depth+1.6);
    box('#8f897d',0,base-.04,0,w+1.7,.12,depth+1.7);
    const steps=Math.max(2,Math.round(base/.18)), stairWidth=Math.min(5.5,w*.3);
    for (let i=0;i<steps;i++) {
      const top=base*(1-i/steps);
      box(i%2?'#b7b1a5':'#beb8ac',0,top/2,edge+.18+i*.36,stairWidth,top,.36);
    }
    if (rail) {
      for (const s of [-1,1]) {
        box(stone,s*(stairWidth/2+.25),base/2+.2,edge+steps*.18,.35,base+.4,steps*.36);
        const from=s*(stairWidth/2+.4), to=s*(w/2+.7);
        box('#c3bdb1',(from+to)/2,base+.75,edge-.1,Math.abs(to-from),.12,.16);
        for (let x=from; Math.abs(x)<=Math.abs(to); x+=s*1.2) box('#b5afa3',x,base+.38,edge-.1,.18,.75,.18);
      }
      for (const s of [-1,1]) {
        box('#c3bdb1',s*(w/2+.7),base+.75,0,.16,.12,depth+1.4);
        for (let z=-depth/2; z<=depth/2; z+=1.2) box('#b5afa3',s*(w/2+.7),base+.38,z,.18,.75,.18);
      }
    }
    const coreDepth=depth*(columnRows>1?.62:.72), coreZ=columnRows>1?0:-depth*.1, coreFront=coreZ+coreDepth/2;
    box(wood,0,base+wallHeight/2,coreZ,w-(columnRows>1?3:.8),wallHeight,coreDepth);
    const doorWidth=(w-(columnRows>1?3.4:1.2))/bays;
    for (let i=0;i<bays;i++) {
      const x=(i-(bays-1)/2)*doorWidth;
      box(i===(bays-1)/2?'#3b241b':'#8e3b27',x,base+wallHeight*.45,coreFront+.06,doorWidth*.88,wallHeight*.86,.1);
      for (const dx of [-.25,0,.25]) box('#c48a46',x+dx*doorWidth,base+wallHeight*.45,coreFront+.13,.05,wallHeight*.8,.04);
      box('#c48a46',x,base+wallHeight*.72,coreFront+.14,doorWidth*.85,.06,.04);
    }
    const columns=bays+1, colZ=[depth/2-.3];
    if (columnRows>1) colZ.push(-depth/2+.3);
    for (const z of colZ) for (let i=0;i<columns;i++) {
      const x=(i/(columns-1)-.5)*(w-.6);
      part(red,new T.CylinderGeometry(.2,.24,wallHeight,12),x,base+wallHeight/2,z);
      part('#8d877b',new T.CylinderGeometry(.34,.36,.22,12),x,base+.11,z);
    }
    if (columnRows>1) for (const s of [-1,1]) for (const z of [-depth/6,depth/6]) {
      part(red,new T.CylinderGeometry(.2,.24,wallHeight,12),s*(w/2-.3),base+wallHeight/2,z);
    }
    for (const z of colZ) box('#6d2b1f',0,base+wallHeight-.15,z,w-.3,.3,.35);
    return {top:base+wallHeight, front:depth/2-.3};
  }
  if (style === 'baiduong') {
    const {top,front:porch}=lacquerHall({base:.7,wallHeight:4,bays:7,columnRows:1,rail:false});
    roofMesh('tiled-roof',assets.tile,w+2,depth+2,top,Math.min(3.4,depth*.26),true);
    part('#c9a24a',new T.SphereGeometry(.45,12,8),0,top+Math.min(3.4,depth*.26)+.75,0);
    for (const s of [-1,1]) {
      box('#9c9284',s*1.2,top+Math.min(3.4,depth*.26)+.55,0,.9,.35,.3);
      model(assets.pot,'planter',s*w*.24,.04,porch+3.4,[1,1,1]);
      part('#5d7e46',new T.IcosahedronGeometry(.7,1).scale(1.2,.55,1.2),s*w*.24,1.25,porch+3.4);
    }
    return finish();
  }
  if (style === 'trungbay') {
    const {top}=lacquerHall({base:.45,wallHeight:3.4,bays:5,columnRows:1,rail:false});
    roofMesh('tiled-roof',assets.tile,w+1.6,depth+1.6,top,Math.min(2.6,depth*.3),true);
    sign('NHÀ TRƯNG BÀY',0,top-.75,depth/2-.1,Math.min(6,w*.36),.55,'#7a2a1e','#f4d58d');
    return finish();
  }
  if (style === 'memorial-v2') {
    const base=1.1, {top}=lacquerHall({base,wallHeight:4.3,bays:5,columnRows:2,rail:true});
    roofMesh('lower-tiled-roof',assets.tile,w+1.8,depth+1.8,top,1.6,true);
    const upperY=top+1.6, upperDepth=depth*.46;
    box('#8a3a26',0,upperY+.75,0,w*.62,1.5,upperDepth);
    for (let i=-3;i<=3;i++) box('#c48a46',i*w*.08,upperY+.75,upperDepth/2+.06,.07,1.3,.05);
    sign('NHÀ TƯỞNG NIỆM',0,upperY+.78,upperDepth/2+.12,w*.34,.6,'#7a2a1e','#f4d58d');
    roofMesh('upper-tiled-roof',assets.tile,w*.74,depth*.64,upperY+1.5,1.5,true);
    part('#c9a24a',new T.SphereGeometry(.5,12,8),0,upperY+3.75,0);
    for (const s of [-1,1]) {
      const x=s*w*.26, z=depth/2+3.2;
      model(assets.pot,'planter',x,.04,z,[1,1,1]);
      part('#5d7e46',new T.IcosahedronGeometry(.72,1).scale(1.25,.55,1.25),x,1.3,z);
    }
    return finish();
  }
  if (thatch) {
    const kitchen=style==='kitchen', bays=kitchen?3:5, roofY=h+.22, rise=kitchen?Math.min(2.7,depth*.3):Math.min(4.1,depth*.32);
    box('#aa9b82',0,.12,0,w+.3,.24,depth+.3);
    woven(w-.6,h,0,h/2+.24,-depth*.45);
    woven(depth*.7,h,-w/2+.3,h/2+.24,-depth*.1,Math.PI/2);
    woven(depth*.7,h,w/2-.3,h/2+.24,-depth*.1,Math.PI/2);
    if(style==='thatch-open') {
      const {doorWidth,facade,floor}=thatchDoorway(w,depth),side=(w-.65-doorWidth)/2,doorHeight=2.15;
      for(const s of [-1,1])box('#30271e',s*(doorWidth/2+side/2),h*.45+floor,facade,side,h*.9,.12);
      box('#30271e',0,floor+(h*.9+doorHeight)/2,facade,doorWidth,h*.9-doorHeight,.12);
      for(const s of [-1,1])box(timber,s*(doorWidth/2+.04),floor+doorHeight/2,facade,.08,doorHeight,.16);
      for(const [i,top] of [.16,.08].entries())
        box('#aa9b82',0,top/2,front+.15+.16+i*.32,doorWidth,top,.32);
    } else box('#30271e',0,h*.45+.24,depth*.22,w-.65,h*.9,.12);
    for(let i=0;i<=bays;i++) {
      const x=(i/bays-.5)*(w-.6);
      part(timber,new T.CylinderGeometry(.11,.14,h,10),x,h/2+.24,front-.35);
      part('#a89c83',new T.CylinderGeometry(.19,.21,.18,10),x,.22,front-.35);
      box('#65503a',x,h/2+.24,depth*.22,.15,h,.15);
    }
    box('#6c563e',0,h+.12,front-.35,w-.3,.2,.22);
    if (kitchen) {
      for (const x of [-w*.28,w*.28]) woven(w*.26,1.95,x,1.45,depth*.23+.12);
    } else {
      for (const i of [-2,-1,1,2]) {
        const open=i===-1;
        model(assets.panel,'bamboo-screen',i*w*.185,open?1.75:1.48,depth*.23+.15,
          [w*.16/3.28,1.95/3.074,.7],open ? .48 : 0);
      }
      box('#6f5840',-w*.36,.68,front-1,2.4,.15,.7);
      for (const x of [-w*.36-.95,-w*.36+.95]) box('#6f5840',x,.36,front-1,.12,.65,.56);
    }
    const roofWidth=w+1.6, roofSpan=depth+1.6, W=roofWidth/2, D=roofSpan/2;
    // Nhà cụ Nhậm (VR360 node12): same bamboo-walled frame under a tiled roof and brick yard.
    if (style === 'ngoi-tre') {
      box('#b0634a',0,.03,front+2.6,w*.8,.06,3.6);
      roofMesh('tiled-roof',assets.tile,roofWidth,roofSpan,roofY,rise*.8,false);
      return finish();
    }
    roofMesh('thatched-roof',assets.thatch,roofWidth,roofSpan,roofY,rise,false);
    for (const side of [-1,1]) for (const end of [-1,1]) {
      for (let j=0;j<6;j++) {
        const x=end*(W-.25-j*.35);
        beam('#a3987f',[x,roofY+rise+.05,0],[x,roofY+.05,side*D],.025);
      }
      for (let j=1;j<=6;j++) {
        const v=j/7;
        beam('#a3987f',[end*(W-.25),roofY+rise*(1-v)+.06,side*D*v],
          [end*(W-2),roofY+rise*(1-v)+.06,side*D*v],.025);
      }
    }
    return finish();
  }

  if (style === 'memorial') {
    box('#b8b2a7',0,.2,0,w+.8,.4,depth+.7);
    for (let i=0;i<3;i++) box('#bcb7ad',0,.09+i*.11,front+.95-i*.35,w*.67,.18,2.2-i*.6);
    box('#70452d',0,h/2+.38,-depth*.1,w-.7,h,depth*.72);
    for (let i=0;i<5;i++) {
      const x=(i-2)*w*.185, panelWidth=w*.16, z=depth*.27+.05;
      box(i===2?'#2d211b':'#8c5936',x,2.25,z,panelWidth,3.55,.14);
      if (i!==2) {
        for (const dx of [-.36,0,.36]) box('#b37a4d',x+dx*panelWidth,2.25,z+.09,.07,3.35,.05);
        for (const y of [.8,1.65,2.7,3.7]) box('#b37a4d',x,y,z+.10,panelWidth,.07,.05);
      }
    }
    for (let i=0;i<6;i++) {
      const x=(i/5-.5)*(w-.6);
      part('#834b2b',new T.CylinderGeometry(.21,.25,h,12),x,h/2+.39,front-.3);
      part('#aaa49a',new T.CylinderGeometry(.32,.35,.25,12),x,.4,front-.3);
    }
    box('#62402c',0,h+.34,front-.3,w-.3,.34,.45);
    box('#875532',0,5.75,-.3,w*.72,1.1,depth*.47);
    const upperFront=-.3+depth*.47/2;
    for (let i=-3;i<=3;i++) {
      const x=i*w*.095;
      box('#ac794b',x,5.78,upperFront+.06,w*.075,.65,.1);
      box('#6c422c',x,5.78,upperFront+.13,w*.068,.06,.04);
    }
    sign('NHÀ TƯỞNG NIỆM',0,5.84,upperFront+.16,w*.38,.48,'#764829','#f2d394');
    roofMesh('lower-tiled-roof',assets.tile,w+1.8,depth+1.6,h+.35,1.45,true);
    roofMesh('upper-tiled-roof',assets.tile,w*.8,depth*.6,6.35,1.2,true);
    for (const side of [-1,1]) {
      const x=side*w*.36, z=front+1.1;
      model(assets.pot,'planter',x,.04,z,[.9,.9,.9]);
      part('#64844d',new T.IcosahedronGeometry(.58,1).scale(1,.65,1),x,1.1,z);
      for (let i=0;i<3;i++) {
        const a=i*Math.PI*2/3;
        part('#e2a4a4',new T.IcosahedronGeometry(.12,0),x+.35*Math.cos(a),1.46,z+.35*Math.sin(a));
      }
    }
    return finish();
  }

  box('#c1afa0',0,.17,0,w+.8,.34,depth+1);
  box('#d7c09f',0,h/2+.24,-depth*.10,w-.55,h,depth*.72);
  for(let i=0;i<5;i++){
    const x=(i-2)*w*.185;
    box('#513b2c',x,h*.46+.20,depth*.27,w*.15,h*.86,.13);
    for(let j=-1;j<=1;j++) box(timber,x+j*w*.042,h*.46+.20,depth*.28,.085,h*.86,.15);
  }
  for(let i=0;i<6;i++) {
    const x=(i/5-.5)*(w-.6);
    part(timber,new T.CylinderGeometry(.13,.18,h,10),x,h/2+.27,front-.22);
    part('#b5ab92',new T.CylinderGeometry(.24,.27,.25,10),x,.4,front-.22);
  }
  function roof(width,span,y,rise) {
    const vertices=[], W=width/2, D=span/2;
    for(const side of [-1,1]){
      function p(u,v) {
        const curl=Math.pow(Math.abs(u),5)*(.22+.68*v*v);
        return [u*(W-(1-v)*Math.min(D*.6,W*.28)),y+rise*(1-v)+curl,side*D*v];
      }
      for(let i=0;i<12;i++){
        const l=i/6-1,r=(i+1)/6-1;
        const A=p(l,0),B=p(r,0),C=p(r,1),D1=p(l,1);
        vertices.push(...A,...B,...C,...A,...C,...D1);
      }
    }
    for(const s of [-1,1]) vertices.push(s*(W-Math.min(D*.6,W*.28)),y+rise+.22,0,s*W,y+.90,D,s*W,y+.90,-D);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3)); g.computeVertexNormals();
    part(style==='nhatho'?'#875546':'#ac6046',g);
    box('#805147',0,y+rise+.09,0,width-2*Math.min(D*.6,W*.28),.19,.25);
  }
  roof(w+1.6,depth+1.6,h+.22,2);
  box('#bb866d',0,.05,front+2.3,w*.68,.1,4.2);
  if(style==='nhatho') box('#bc7963',0,.055,front+6.6,2.4,.11,8);
  if(style==='dinh') for(const s of [-1,1]){
    box('#c5b7a3',s*w*.34,1.4,front+4,.56,2.8,.56);
    part('#a88d68',new T.ConeGeometry(.47,.67,4),s*w*.34,3.05,front+4);
  }
  return finish();
}
