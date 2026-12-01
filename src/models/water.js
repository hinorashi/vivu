import * as T from 'three';
import { distanceToRing, inside } from '../polygon.js';
import { modelBuilder } from './builder.js';
import { createLotusPatch } from './lotus.js';

function polygon(rings) {
  const shape=new T.Shape(rings[0].map(([x,z])=>new T.Vector2(x,-z)));
  shape.holes=rings.slice(1).map(r=>new T.Path(r.map(([x,z])=>new T.Vector2(x,-z))));
  return shape;
}

export function createGroundGeometry(bounds, holes=[]) {
  const {left,right,top,bottom}=bounds;
  const rings=[[[left,top],[right,top],[right,bottom],[left,bottom]],...holes];
  const g=new T.ShapeGeometry(polygon(rings)).rotateX(-Math.PI/2);
  const p=g.attributes.position, uv=g.attributes.uv;
  for (let i=0;i<p.count;i++) uv.setXY(i,(p.getX(i)-left)/(right-left),(bottom-p.getZ(i))/(bottom-top));
  return g;
}

export function createPond(rings, {lotus=false, seed=68, lotusStyle='classic'}={}) {
  if (!rings.length || rings[0].length<3) throw new Error('Thiếu đường bờ ao hợp lệ.');
  if (!['classic','detailed','meadow'].includes(lotusStyle)) throw new Error('Kiểu sen không hợp lệ.');
  const {part,finish}=modelBuilder();
  const sites=[];
  part('#70988b',new T.ShapeGeometry(polygon(rings)).rotateX(-Math.PI/2),0,.04,0);
  const xs=rings[0].map(p=>p[0]), zs=rings[0].map(p=>p[1]);
  const left=Math.min(...xs), top=Math.min(...zs), width=Math.max(...xs)-left, depth=Math.max(...zs)-top;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const inWater=p=>inside(p,rings[0])&&!rings.slice(1).some(r=>inside(p,r));
  if (lotus&&lotusStyle==='meadow') {
    for(let row=0;row<Math.ceil(depth/.88);row++)for(let col=0;col<Math.ceil(width/.88);col++){
      const x=left+(col+.15+rand()*.7)*.88,z=top+(row+.15+rand()*.7)*.88;
      if(!inWater([x,z])||rings.some(ring=>distanceToRing([x,z],ring)<.78))continue;
      const raised=rand()>.12,height=.48+rand()*.65,radius=.48+rand()*.18;
      sites.push({kind:raised?'raised-leaf':'leaf',x,y:.08,z,yaw:rand()*Math.PI*2,
        scale:[radius/.3,raised?height/.65:1,radius/.3]});
      if(rand()<.2){
        const stage=rand(),scale=.95+rand()*.3;
        sites.push({kind:stage<.24?'bud':stage>.94?'seedpod':'open',x:x+.08,y:.05,z:z-.08,
          yaw:rand()*Math.PI*2,scale:[scale,(height+.3)/.65,scale]});
      }
    }
    const root=finish(),patch=createLotusPatch(sites,{detail:'field'});
    patch.name='lotus-meadow';root.add(patch);
    return root;
  }
  const count=lotus?Math.min(320,Math.round(width*depth*.45)):18;
  for (let i=0;i<count;i++) {
    const x=left+rand()*width, z=top+rand()*depth, r=lotus ? .18+rand()*.28 : .6+rand()*.5;
    const clearance=lotus?Math.max(r,.35):r;
    const points=Array.from({length:10},(_,k)=>[x+clearance*Math.cos(k*Math.PI/5),z+clearance*Math.sin(k*Math.PI/5)]);
    if (!inWater([x,z]) || !points.every(inWater)) continue;
    if (!lotus) {
      part('#9db7a1',new T.TorusGeometry(r,.014,3,16,Math.PI*1.35).rotateX(Math.PI/2),x,.055,z);
      continue;
    }
    if (lotusStyle==='detailed') {
      if (rings.some(ring=>distanceToRing([x,z],ring)<clearance)) continue;
      sites.push({kind:'leaf',x,y:.10+rand()*.10,z,yaw:rand()*6,scale:[r/.3,1,r/.3]});
      if (i%4===0) {
        const stage=rand(), scale=.85+rand()*.3;
        sites.push({kind:stage<.2?'bud':stage>.94?'seedpod':'open',x,y:.04,z,yaw:rand()*6,
          scale:[scale,.8+rand()*.5,scale]});
      }
      continue;
    }
    part(i%3?'#638b4d':'#7d9d57',new T.CircleGeometry(r,10,0,5.92).rotateX(-Math.PI/2).rotateY(rand()*6),x,.12+rand()*.12,z);
    if (i%5===0) {
      part('#597949',new T.CylinderGeometry(.014,.014,.45,4),x,.3,z);
      for (let j=0;j<6;j++) {
        const a=j*Math.PI/3;
        part('#e2a1ad',new T.IcosahedronGeometry(.15,0).scale(.65,1.3,1).rotateX(.55).rotateY(a),
          x+.09*Math.sin(a),.52,z+.09*Math.cos(a));
      }
      part('#dec273',new T.IcosahedronGeometry(.065,0),x,.56,z);
    }
  }
  const root=finish();
  if (sites.length) {
    const patch=createLotusPatch(sites);
    patch.name='lotus-v2'; root.add(patch);
  }
  return root;
}
