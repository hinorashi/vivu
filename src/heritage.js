import * as T from 'three';
import { inside } from './map.js';

// Original low-poly interpretations; dimensions and frontages are not surveyed.
const halls = {
  'model/dinh': ['dinh',29,-72],
  'model/nhatho': ['nhatho',-144,-257],
  'model/vanhoa': ['vanhoa',373,395],
  'way/428165580': ['memorial',-1,-63],
  'way/241936043': ['thatch',-25,-44]
};

export function drawHeritage(f, batch, scene) {
  if (!halls[f.id]) return false;
  const [style,eyeX,eyeZ] = halls[f.id];
  const [a,b,c,d] = f.points[0];
  const cx = (a[0]+b[0]+c[0]+d[0])/4, cz = (a[1]+b[1]+c[1]+d[1])/4;
  const w = Math.hypot(b[0]-a[0],b[1]-a[1]), depth = Math.hypot(c[0]-b[0],c[1]-b[1]);
  let yaw = Math.atan2(a[1]-b[1],b[0]-a[0]);
  if ((eyeX-cx)*Math.sin(yaw)+(eyeZ-cz)*Math.cos(yaw)<0) yaw += Math.PI;
  const thatch = style === 'thatch', timber = thatch ? '#796044' : '#783d30';
  const h = thatch ? 2.6 : style === 'memorial' ? 4.1 : 3.2;
  function part(color,g,x=0,y=0,z=0) {
    g.translate(x,y,z).rotateY(yaw).translate(cx,0,cz);
    batch(color,g.index ? g.toNonIndexed() : g);
  }
  function box(color,x,y,z,width,height,length) {
    part(color,new T.BoxGeometry(width,height,length),x,y,z);
  }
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

    const canvas=document.createElement('canvas');
    canvas.width=1024; canvas.height=96;
    const context=canvas.getContext('2d');
    context.fillStyle='#923c31'; context.fillRect(0,0,canvas.width,canvas.height);
    context.fillStyle='#fff0c8'; context.font='bold 55px sans-serif';
    context.textAlign='center'; context.textBaseline='middle';
    context.fillText('NHÀ VĂN HÓA KIM LIÊN',canvas.width/2,canvas.height/2);
    const texture=new T.CanvasTexture(canvas); texture.colorSpace=T.SRGBColorSpace;
    const sign=new T.Mesh(new T.PlaneGeometry(12.8,.9),new T.MeshBasicMaterial({map:texture}));
    sign.position.set(0,4.25,front+1.81).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(new T.Vector3(cx,0,cz));
    sign.rotation.y=yaw; scene.add(sign);
    return true;
  }
  box('#c1afa0',0,.17,0,w+.8,.34,depth+1);
  box(thatch?'#c9ac79':'#d7c09f',0,h/2+.24,-depth*.10,w-.55,h,depth*.72);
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
        const curl=thatch?0:Math.pow(Math.abs(u),5)*(.22+.68*v*v);
        return [u*(W-(1-v)*Math.min(D*.6,W*.28)),y+rise*(1-v)+curl,side*D*v];
      }
      for(let i=0;i<12;i++){
        const l=i/6-1,r=(i+1)/6-1;
        const A=p(l,0),B=p(r,0),C=p(r,1),D1=p(l,1);
        vertices.push(...A,...B,...C,...A,...C,...D1);
      }
    }
    for(const s of [-1,1]) vertices.push(s*(W-Math.min(D*.6,W*.28)),y+rise+(thatch?0:.22),0,s*W,y+(thatch?0:.90),D,s*W,y+(thatch?0:.90),-D);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3)); g.computeVertexNormals();
    part(thatch?'#a7854e':style==='nhatho'?'#875546':'#ac6046',g);
    box(thatch?'#896d42':'#805147',0,y+rise+.09,0,width-2*Math.min(D*.6,W*.28),.19,.25);
  }
  roof(w+1.6,depth+1.6,h+.22,thatch?1.7:2);
  if(style==='memorial') roof(w*.76,depth*.55,h+1.75,1.35);
  if(!thatch){
    box('#bb866d',0,.05,front+2.3,w*.68,.1,4.2);
    if(style==='nhatho') box('#bc7963',0,.055,front+6.6,2.4,.11,8);
    if(style==='dinh') for(const s of [-1,1]){
      box('#c5b7a3',s*w*.34,1.4,front+4,.56,2.8,.56);
      part('#a88d68',new T.ConeGeometry(.47,.67,4),s*w*.34,3.05,front+4);
    }
  }
  return true;
}

export function drawLotus(map,batch) {
  const ring=map.features.find(f=>f.id==='way/428166830').points[0];
  let seed=68;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<260;i++){
    const x=-126+rand()*28,z=59+rand()*27;
    if(!inside([x,z],ring)||Math.sin(.36*x)+Math.cos(.4*z)<.05) continue;
    const r=.18+rand()*.28;
    batch('#639056',new T.CircleGeometry(r,9,0,5.92).rotateX(-Math.PI/2).rotateY(rand()*6).translate(x,.1+rand()*.1,z).toNonIndexed());
    if(i%5===0) for(let j=0;j<5;j++){
      const a=j*2*Math.PI/5;
      batch('#e8a7ae',new T.IcosahedronGeometry(.15,0).scale(.62,1.3,1).rotateX(.55).rotateY(a)
        .translate(x+.09*Math.sin(a),.31,z+.09*Math.cos(a)));
    }
  }
}
