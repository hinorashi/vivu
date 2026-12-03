import * as T from 'three';

function triangles(rings) {
  const vectors=rings.map(r=>r.slice(0,-1).map(([x,z])=>new T.Vector2(x,z)));
  const points=vectors.flat();
  return T.ShapeUtils.triangulateShape(vectors[0],vectors.slice(1)).map(t=>t.map(i=>points[i].toArray()));
}
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const area = ring => ring.reduce((s,a,i)=>{
  const b=ring[(i+1)%ring.length];return s+a[0]*b[1]-a[1]*b[0];
},0);
const bounds = ring => [Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),
  Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
const overlaps=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];

function split(poly,a,b) {
  const positive=[],negative=[];
  for(let i=0;i<poly.length;i++) {
    const p=poly[i],q=poly[(i+1)%poly.length],d=cross(a,b,p),e=cross(a,b,q);
    if(d>=0)positive.push(p);
    if(d<=0)negative.push(p);
    if((d>0&&e<0)||(d<0&&e>0)) {
      const t=d/(d-e),hit=[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
      positive.push(hit);negative.push(hit);
    }
  }
  return [positive,negative];
}

// Subtract convex triangles one half-plane at a time; overlapping obstacles are safe.
function subtract(poly,cut) {
  let rest=poly;
  const out=[],ring=area(cut)>0?cut:cut.slice().reverse();
  for(let i=0;i<3&&rest.length>=3;i++) {
    const [inner,outer]=split(rest,ring[i],ring[(i+1)%3]);
    if(outer.length>=3&&Math.abs(area(outer))>1e-8)out.push(outer);
    rest=inner;
  }
  return out;
}

function material(style) {
  const colors={ivory:'#f1e8d2',concrete:'#d5d2c7','smooth-concrete':'#d0cdc2',asphalt:'#92968e',earth:'#b98258'};
  const mat=new T.MeshLambertMaterial({color:colors[style],side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vPaving;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPaving = position.xz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vPaving;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 p = vPaving / ${style==='ivory'?'vec2(0.9, 0.6)':'vec2(3.0, 3.0)'};
        ${style==='ivory'?'p.x += mod(floor(p.y), 2.0) * 0.5;':''}
        vec2 edge = min(fract(p), 1.0 - fract(p));
        vec2 aa = max(fwidth(p), vec2(0.0001));
        vec2 line = smoothstep(vec2(0.003), vec2(0.003) + aa, edge);
        float joint = ${['asphalt','smooth-concrete','earth'].includes(style)?'1.0':'min(line.x, line.y)'};
        float grain = fract(sin(dot(floor(vPaving * 95.0), vec2(127.1,311.7))) * 43758.5453);
        float fleck = step(0.94, grain);
        diffuseColor.rgb *= mix(0.83, 1.0, joint) * (0.985 + grain * 0.03);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.72,
          ${style==='earth'?'fleck * 0.35':'0.0'});
      `);
  };
  mat.customProgramCacheKey=()=>`site-paving-${style}`;
  return mat;
}

export function createWalkwayPaving({surfaces,exclusions,lawns=[],extent}) {
  const root=new T.Group();root.name='walkway-paving';
  const cuts=exclusions.flatMap(triangles).map(ring=>({ring,bounds:bounds(ring)}));
  const lawnCuts=lawns.flatMap(triangles).map(ring=>({ring,bounds:bounds(ring)}));
  const batches=new Map();
  for(const surface of surfaces) {
    if(!['ivory','concrete','smooth-concrete','asphalt','earth'].includes(surface.style))throw new Error('Vật liệu mặt đường không hợp lệ.');
    if(!batches.has(surface.style))batches.set(surface.style,[]);
    const positions=batches.get(surface.style);
    const surfaceCuts=surface.cutsLawn?cuts:cuts.concat(lawnCuts);
    for(const triangle of triangles(surface.rings)) {
      const b=bounds(triangle);
      let parts=[triangle];
      if(extent) {
        const ring=area(extent)>0?extent:extent.slice().reverse();
        for(let i=1;i<ring.length;i++)parts=parts.map(p=>split(p,ring[i-1],ring[i])[0]).filter(p=>p.length>=3);
      }
      for(const cut of surfaceCuts) {
        if(!parts.length)break;
        if(overlaps(b,cut.bounds))parts=parts.flatMap(p=>subtract(p,cut.ring));
      }
      for(const p of parts)for(let i=1;i<p.length-1;i++) {
        if(Math.abs(area([p[0],p[i],p[i+1]]))<1e-8)continue;
        for(const [x,z] of [p[0],p[i],p[i+1]])positions.push(
          x,surface.style==='earth'?.035:surface.style==='ivory'?.032:surface.style==='concrete'?.024:.016,z);
      }
    }
  }
  for(const [style,positions] of batches) {
    if(!positions.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material(style));mesh.name=style;mesh.receiveShadow=true;root.add(mesh);
  }
  return root;
}
