import * as T from 'three';
import { modelBuilder } from './builder.js';

export function createSign(text, width=3) {
  const {box,sign,finish}=modelBuilder();
  for (const x of [-width*.35,width*.35]) box('#70634a',x,.95,0,.1,1.9,.1);
  sign(text,0,1.55,.07,width,1,'#36594c','#fff0c8');
  return finish();
}

export function createVillageWell(radius=4.5) {
  const {part,box,finish}=modelBuilder();
  part('#8f8c72',new T.CylinderGeometry(radius,radius*.53,3.8,48,1,true),0,-1.9,0);
  part('#b5ad8d',new T.RingGeometry(radius,radius+.35,48).rotateX(-Math.PI/2),0,.035,0);
  for (let i=1;i<=5;i++) {
    const y=-i*.4, r=radius*(1-.47*(-y/3.8));
    part('#6b7054',new T.TorusGeometry(r,.025,4,48).rotateX(Math.PI/2),0,y,0);
  }
  part('#688f6b',new T.CircleGeometry(radius*.86,48).rotateX(-Math.PI/2),0,-1.2,0);
  for (let i=0;i<6;i++) {
    const height=.2, z=radius*.5+(i+.5)*radius/12;
    box(i%2?'#aba27d':'#b9af8b',0,-1.2+(i+.5)*height,z,1.1,height,radius/12+.03);
  }
  return finish();
}

// Local collision rectangles [x, z, width, depth] of createGate: pillars and side walls only,
// so the three doorways stay walkable.
export const gateBlocks = [
  [-2.6,0,1.1,1.1],[2.6,0,1.1,1.1],[-6.4,0,1,1],[6.4,0,1,1],[-10,0,6.2,.6],[10,0,6.2,.6]
];

// Stone three-door gate (VR360 node54): lantern-topped pillars, tiled roofs, red doors.
export function createGate(assets) {
  if (!assets?.tile) throw new Error('Thiếu tài nguyên cổng tam quan.');
  const {part,box,sign,roof,finish}=modelBuilder(), stone='#7e8985', light='#98a39e';
  for (const [x,,width] of gateBlocks.slice(0,4)) {
    const tall=Math.abs(x)<3, h=tall?6.2:4.6;
    box('#6f7975',x,.25,0,width+.4,.5,width+.4);
    box(stone,x,h/2,0,width,h,width);
    box(light,x,h+.45,0,width+.25,.9,width+.25);
    box('#e7d9a6',x,h+.45,0,width+.27,.35,width*.5);
    part(light,new T.ConeGeometry(width*.85,.7,4).rotateY(Math.PI/4),x,h+1.25,0);
    part('#b9b097',new T.SphereGeometry(.22,10,6),x,h+1.7,0);
  }
  box(stone,0,4.2,0,5.2,.45,1);
  sign('KHÔNG CÓ GÌ QUÝ HƠN\nĐỘC LẬP, TỰ DO',0,3.55,.52,4,.85,'#2f3a37','#f2d58a');
  roof('gate-roof',assets.tile,6,2.6,4.45,.95,true);
  for (const s of [-1,1]) {
    box('#97291f',s*1.95,1.6,-.95,.1,3.1,1.7);
    box(stone,s*4.5,3.05,0,2.9,.35,.9);
    roof('side-roof',assets.tile,3.6,1.9,3.2,.55,true,s*4.5);
    box('#8d2a20',s*4.5,1.45,-.4,2.6,2.9,.08);
    box('#6f7975',s*10,.8,0,6.2,1.6,.6);
    box(light,s*10,1.7,0,6.4,.2,.8);
  }
  return finish();
}

// Raised "LÀNG SEN QUÊ BÁC" bed in front of the courtyard, with the flagpole behind it.
export function createFlowerBed(width=9, depth=4.5) {
  const {part,box,sign,beam,finish}=modelBuilder();
  part('#a6a08f',new T.CylinderGeometry(1,1,.45,40).scale(width/2,1,depth/2),0,.22,0);
  part('#5f8a45',new T.CylinderGeometry(1,1,.2,40).scale(width/2-.25,1,depth/2-.25),0,.5,0);
  for (let i=0;i<46;i++) {
    const a=i*2.4, r=Math.sqrt((i+.5)/46)*.9;
    part(i%3?'#d8405a':'#f2c14e',new T.IcosahedronGeometry(.16,0),Math.cos(a)*r*(width/2-.4),.66,Math.sin(a)*r*(depth/2-.4));
  }
  sign('LÀNG SEN QUÊ BÁC',0,.95,0,width*.78,.8,'#3d6b35','#f7e08c');
  beam('#ddd9cf',[0,0,-depth/2-1.2],[0,11,-depth/2-1.2],.09);
  box('#a6a08f',0,.2,-depth/2-1.2,1.1,.4,1.1);
  const root=finish();
  root.getObjectByName('sign').rotation.x=-1;
  const flag=createFlag(2.4);
  flag.position.set(.09,10.1,-depth/2-1.2);
  root.add(flag);
  return root;
}

// Shared wind clock (seconds); the render loop advances it so every flag waves in sync.
export const wind={value:0};

// Five-pointed star outline, first point straight up (canvas Y grows downward).
export function starPoints(cx,cy,radius) {
  const inner=radius*Math.sin(Math.PI/10)/Math.sin(3*Math.PI/10);
  return Array.from({length:10},(_,i)=>{
    const a=-Math.PI/2+i*Math.PI/5, r=i%2?inner:radius;
    return [cx+Math.cos(a)*r,cy+Math.sin(a)*r];
  });
}

// Vietnamese national flag (Hiến pháp 2013, Điều 13): height = 2/3 length, centred yellow star,
// centre-to-tip = 1/5 length. Hoist edge sits at local X=0, the fly extends along +X facing +Z.
export function createFlag(length=2.4) {
  const height=length*2/3, canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=512;
  const context=canvas.getContext('2d');
  context.fillStyle='#da251d'; context.fillRect(0,0,canvas.width,canvas.height);
  context.fillStyle='#ffff00'; context.beginPath();
  starPoints(canvas.width/2,canvas.height/2,canvas.width/5).forEach(([x,y],i)=>i?context.lineTo(x,y):context.moveTo(x,y));
  context.closePath(); context.fill();
  const texture=new T.CanvasTexture(canvas); texture.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uWind=wind; shader.uniforms.uLength={value:length};
    const head='#include <common>\nuniform float uWind;\nuniform float uLength;\nvarying float vShade;';
    shader.vertexShader=shader.vertexShader.replace('#include <common>',head).replace('#include <begin_vertex>',`
      vec3 transformed=vec3(position);
      float u=clamp(position.x/uLength,0.,1.);
      float phase=7.*u-uWind*4.5+position.y/uLength*1.5;
      transformed.z+=sin(phase)*.12*uLength*u;
      transformed.x-=.03*uLength*u*(1.+cos(phase));
      transformed.y-=.04*uLength*u*u;
      vShade=1.-.22*u*cos(phase);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',head)
      .replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=vShade;');
  };
  material.customProgramCacheKey=()=>'waving-flag';
  const mesh=new T.Mesh(new T.PlaneGeometry(length,height,24,8).translate(length/2,0,0),material);
  mesh.name='flag'; mesh.frustumCulled=false;
  return mesh;
}

// Clipped ornamental tree in a glazed pot, as lined along the memorial courtyard.
export function createBonsai(assets, height=2.4) {
  if (!assets?.pot) throw new Error('Thiếu chậu cây cảnh.');
  const {part,beam,model,finish}=modelBuilder();
  model(assets.pot,'pot',0,.04,0,[1,1,1]);
  beam('#6b5440',[0,.6,0],[.25,height*.55,.1],.09);
  beam('#6b5440',[.25,height*.55,.1],[-.15,height*.85,-.05],.07);
  for (const [x,y,z,r] of [[.45,height*.5,.15,.42],[-.4,height*.68,0,.38],[0,height*.9,0,.5]]) {
    part('#47703b',new T.IcosahedronGeometry(r,1).scale(1.5,.55,1.5),x,y,z);
  }
  return finish();
}

export function createKiosk(width, depth, label, assets) {
  if (!(width>0 && depth>0) || !assets?.tile || !assets.pot) throw new Error('Thiếu kích thước hoặc tài nguyên hàng quán.');
  const {part,box,sign,textured,model,finish}=modelBuilder(), front=depth/2;
  box('#a19a82',0,.1,0,width,.2,depth);
  box('#c9b88e',0,1.4,-depth*.14,width-.15,2.6,depth*.7);
  box('#453c2c',0,1.45,depth*.22,width-.4,2.4,.08);
  box('#8d6743',0,.65,front-.65,width-.45,1.1,.65);
  box('#c8a576',0,1.23,front-.65,width-.25,.12,.85);
  for (const x of [-width/2+.15,width/2-.15]) box('#756047',x,1.5,front-.2,.13,2.8,.13);
  textured('kiosk-roof',assets.tile,new T.BoxGeometry(width+.5,.15,depth+.45).rotateX(-.12),0,3.05,0);
  for (let i=0;i<8;i++) {
    const x=(i/8-.5)*width+width/16;
    part(i%2?'#e1d7b6':'#628573',new T.BoxGeometry(width/8,.045,1.25).rotateX(.16),x,2.5,front-.55);
  }
  sign(label,0,2.85,front-.04,width*.9,.4,'#405f50','#fff0ce');
  for (let i=0;i<4;i++) {
    const x=(i-1.5)*width*.19;
    part('#d8bf82',new T.ConeGeometry(.32,.23,18).rotateX(Math.PI/2),x,1.93,depth*.24+.09);
    box(i%2?'#b96346':'#658d89',x,1.37,front-.65,.32,.2,.4);
    model(assets.pot,'display-pot',x,1.29,front-.38,[.14,.14,.14]);
  }
  return finish();
}

export function createPalm(height=8) {
  const {part,finish}=modelBuilder();
  part('#9c9880',new T.CylinderGeometry(.11,.18,height,9),0,height/2,0);
  for (let i=1;i<height*2;i++) part('#787d64',new T.TorusGeometry(.14,.014,3,9).rotateX(Math.PI/2),0,i*.5,0);
  part('#628458',new T.CylinderGeometry(.17,.13,.8,8),0,height-.15,0);
  for (let k=0;k<9;k++) {
    const a=k*Math.PI*2/9, vertices=[];
    function p(t,s=0) {
      const r=height*.31*t, spread=.42*Math.sin(Math.PI*t)*s;
      return [Math.sin(a)*r+Math.cos(a)*spread,height+.7*Math.sin(Math.PI*t)-t*t,Math.cos(a)*r-Math.sin(a)*spread];
    }
    for (let j=0;j<9;j++) for (const side of [-1,1]) vertices.push(...p(j/9),...p((j+.65)/9,side),...p((j+1)/9));
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3)); g.computeVertexNormals();
    part(k%2?'#4c7849':'#668d4c',g);
  }
  return finish();
}

export function createBamboo(height=6) {
  const {part,beam,finish}=modelBuilder();
  for (let i=0;i<7;i++) {
    const a=i*2.4, x=.45*Math.cos(a), z=.45*Math.sin(a), h=height*(.75+.25*(i%3)/2);
    const top=[x*2.7,h,z*2.7];
    beam('#6b8c48',[x,0,z],top,.045);
    for (let j=1;j<10;j++) {
      const t=j/10, cx=x+(top[0]-x)*t, cz=z+(top[2]-z)*t;
      part('#a5ad67',new T.CylinderGeometry(.055,.055,.035,6),cx,h*t,cz);
      if (j<4) continue;
      const dx=Math.cos(a+j)*.9, dz=Math.sin(a+j)*.9;
      beam('#78934e',[cx,h*t,cz],[cx+dx,h*t+.25,cz+dz],.012);
      for (let k=1;k<=4;k++) {
        const px=cx+dx*k/4, pz=cz+dz*k/4, y=h*t+.25*k/4;
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute([
          px,y,pz, px+.35*Math.cos(a+k),y+.08,pz+.35*Math.sin(a+k),
          px+.08*Math.sin(a+k),y-.09,pz-.08*Math.cos(a+k)
        ],3)); g.computeVertexNormals();
        part(k%2?'#567d43':'#73954e',g);
      }
    }
  }
  return finish();
}

// Old banyan of Làng Sen stadium (VR360 node176): buttressed trunk, broad crown, stone stele in a kerbed lawn.
export function createBanyan(radius=7) {
  const {part,box,sign,beam,finish}=modelBuilder();
  part('#a4a197',new T.TorusGeometry(radius*.7,.15,4,40).rotateX(Math.PI/2),0,.12,0);
  part('#6f8f4a',new T.CircleGeometry(radius*.7,40).rotateX(-Math.PI/2),0,.06,0);
  part('#6a5b49',new T.CylinderGeometry(.9,1.5,7,12),0,3.5,0);
  for (let i=0;i<7;i++) {
    const a=i*Math.PI*2/7, r=1.3+(i%2)*.4;
    beam('#665746',[Math.cos(a)*r,0,Math.sin(a)*r],[Math.cos(a)*.6,3.5,Math.sin(a)*.6],.16);
    beam('#6a5b49',[0,6.5,0],[Math.cos(a)*radius*.7,9+(i%3),Math.sin(a)*radius*.7],.3);
    beam('#7d6f5d',[Math.cos(a)*radius*.5,8.5,Math.sin(a)*radius*.5],[Math.cos(a)*radius*.5,.2,Math.sin(a)*radius*.5],.03);
  }
  for (let i=0;i<14;i++) {
    const a=i*2.4, r=i?radius*(.35+.5*((i*7)%10)/10):0;
    part(i%3?'#3f6b35':'#52803f',new T.IcosahedronGeometry(radius*.42,1).scale(1,.55,1),
      Math.cos(a)*r,10.5+(i%4)*.7,Math.sin(a)*r);
  }
  part('#8e8a80',new T.DodecahedronGeometry(1,0).scale(.95,1.15,.5),2.4,1,2.6);
  sign('CÂY ĐA\nSÂN VẬN ĐỘNG LÀNG SEN',2.4,1.15,3.08,1.1,.9,'#2f3330','#e8e2c8');
  box('#2e5aa8',4.6,1.6,4.6,1.6,1,.08);
  return finish();
}

// Village pitch: grass field, painted lines and two goals; length along local X.
export function createPitch(length=60, width=38) {
  const {part,box,beam,finish}=modelBuilder();
  box('#6d9a4c',0,.03,0,length,.06,width);
  const line=(x,z,w,d)=>box('#eef0e6',x,.07,z,w,.02,d);
  for (const s of [-1,1]) {
    line(0,s*width/2,length,.12); line(s*length/2,0,.12,width);
    line(s*(length/2-6),0,.12,14); line(s*(length/2-3),7,6,.12); line(s*(length/2-3),-7,6,.12);
    for (const z of [-3.6,3.6]) beam('#f6f6f0',[s*length/2,0,z],[s*length/2,2.4,z],.06);
    beam('#f6f6f0',[s*length/2,2.4,-3.6],[s*length/2,2.4,3.6],.06);
  }
  line(0,0,.12,width);
  part('#eef0e6',new T.RingGeometry(4.5,4.65,40).rotateX(-Math.PI/2),0,.07,0);
  return finish();
}

// Plaza fountain (VR360 node158): tiered jet, optionally inside its own round balustraded basin.
export function createFountain(radius=6, basin=true) {
  const {part,box,finish}=modelBuilder();
  if (basin) {
    part('#c9c3b5',new T.CylinderGeometry(radius,radius,.6,40,1,true),0,.3,0);
    part('#5c8fa3',new T.CircleGeometry(radius,40).rotateX(-Math.PI/2),0,.4,0);
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      box('#d2ccbe',Math.cos(a)*radius,.75,Math.sin(a)*radius,.4,.9,.4);
    }
    part('#d2ccbe',new T.TorusGeometry(radius,.12,4,40).rotateX(Math.PI/2),0,1.2,0);
  }
  part('#e8f3f7',new T.ConeGeometry(.6,6,12),0,3.4,0);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    part('#e8f3f7',new T.ConeGeometry(.3,2.6,8),Math.cos(a)*1.6,1.7,Math.sin(a)*1.6);
  }
  return finish();
}
