import * as T from 'three';
import { modelBuilder } from './builder.js';
import { createSign } from './scenery.js';

export const entrancePropSizes={
  exhibit:[1.9,.8],bench:[1.8,.65],planter:[1.3,.7],direction:[2.4,.2]
};

export function createEntranceProp(kind,label='') {
  if (!Object.hasOwn(entrancePropSizes,kind) || (['exhibit','direction'].includes(kind)&&!label.trim())) {
    throw new Error('Đồ trang trí hoặc nội dung biển không hợp lệ.');
  }
  if (kind==='direction') return createSign(label,2.4);
  const {box,part,beam,sign,finish}=modelBuilder();
  if (kind==='exhibit') {
    for (const x of [-.72,.72]) {
      box('#8d3c32',x,.95,0,.065,1.9,.065);
      beam('#8d3c32',[x,.04,-.36],[x,.9,0],.035);
      box('#8d3c32',x,.035,0,.12,.07,.8);
    }
    box('#8d3c32',0,1.36,0,1.9,1.02,.08);
    sign(label,0,1.36,.046,1.78,.9,'#f1e7cb','#644832');
  } else if (kind==='bench') {
    for (const x of [-.62,.62]) {
      box('#b7b2a1',x,.22,0,.22,.44,.55);
      beam('#96978b',[x,.4,-.17],[x,.84,-.25],.045);
    }
    box('#d0c8b3',0,.46,0,1.8,.12,.65);
    for (const y of [.65,.8]) box('#c1bba8',0,y,-.25,1.8,.11,.08);
  } else {
    box('#a6987b',0,.25,0,1.3,.5,.7);
    box('#c9bb9a',0,.48,0,1.3,.09,.7);
    box('#514d37',0,.535,0,1.15,.02,.56);
    for (let i=0;i<9;i++) {
      const x=-.48+(i%5)*.24, z=i<5?-.14:.14, h=.19+(i%3)*.035;
      part(i%2?'#64824c':'#7f9859',new T.IcosahedronGeometry(1,1).scale(.15,h,.14),x,.58+h*.45,z);
      for (let j=0;j<3;j++) {
        const a=j*Math.PI*2/3+i;
        part(i%3?'#d56875':'#edd69a',new T.SphereGeometry(.044,5,4),
          x+Math.sin(a)*.075,.64+h,z+Math.cos(a)*.075);
      }
    }
  }
  return finish();
}

export function createPavedPath(points,width=3.2,{style='classic'}={}) {
  if (!Number.isFinite(width)||width<=0||points.length<2
    ||!['classic','ivory'].includes(style)
    ||points.some(p=>p.length!==2||!p.every(Number.isFinite))) throw new Error('Lối lát không hợp lệ.');
  const normals=points.slice(1).map(([x,z],i)=>{
    const dx=x-points[i][0], dz=z-points[i][1], length=Math.hypot(dx,dz);
    if (length<.1) throw new Error('Đoạn lối lát quá ngắn.');
    return new T.Vector2(dz/length,-dx/length);
  });
  const edges=points.map(([x,z],i)=>{
    const next=normals[Math.min(i,normals.length-1)], normal=next.clone();
    if (i>0&&i<points.length-1) normal.add(normals[i-1]).normalize();
    const dot=normal.dot(next);
    if (dot<.25) throw new Error('Góc ngoặt lối lát không hợp lệ.');
    normal.multiplyScalar(width/2/dot);
    return [[x-normal.x,z-normal.y],[x+normal.x,z+normal.y]];
  });
  const {part,finish}=modelBuilder();
  function quad(color,corners,y) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(
      [0,1,2,0,2,3].flatMap(i=>[corners[i][0],y,corners[i][1]]),3));
    geometry.computeVertexNormals(); part(color,geometry);
  }
  for (let i=0;i<points.length-1;i++) {
    const length=Math.hypot(points[i+1][0]-points[i][0],points[i+1][1]-points[i][1]);
    const rows=Math.ceil(length/(style==='ivory'?.6:.75));
    const cols=Math.max(2,Math.round(width/(style==='ivory'?.9:.8)));
    function at(u,v) {
      return [0,1].map(k=>(1-u)*(edges[i][0][k]*(1-v)+edges[i][1][k]*v)
        +u*(edges[i+1][0][k]*(1-v)+edges[i+1][1][k]*v));
    }
    quad(style==='ivory'?'#e4dcc7':'#807e70',[at(0,0),at(0,1),at(1,1),at(1,0)],.04);
    if (style==='ivory') {
      const gap=.002, offset=row=>row%2*.5;
      for (let row=0;row<rows;row++) for (let col=-1;col<cols;col++) {
        const left=Math.max(0,(col+offset(row))/cols),right=Math.min(1,(col+1+offset(row))/cols);
        if (right-left<=gap*2/width) continue;
        const a=row/rows+gap/length,b=(row+1)/rows-gap/length,c=left+gap/width,d=right-gap/width;
        if (b<=a) continue;
        quad(['#f4eedc','#f1e9d5','#f6f0e2'][(row*7+col+cols)%3],
          [at(a,c),at(a,d),at(b,d),at(b,c)],.048);
      }
      continue;
    }
    for (let row=0;row<rows;row++) for (let col=0;col<cols;col++) {
      const a=(row+.018)/rows,b=(row+.982)/rows,c=(col+.012)/cols,d=(col+.988)/cols;
      quad(['#b9b29f','#c6beaa','#b0aa98'][(row*7+col*3+Math.floor(row/3))%3],
        [at(a,c),at(a,d),at(b,d),at(b,c)],.048);
    }
  }
  return finish();
}
