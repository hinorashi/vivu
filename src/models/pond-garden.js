import * as T from 'three';
import { modelBuilder } from './builder.js';

export const litterBinSize=[.68,.68];
export const pondRailDepth=.32;

// Green bamboo-look railing and yellow-lidded bin observed in VR360 node57.
export function createPondRail(length) {
  if(!Number.isFinite(length)||length<.25)throw new Error('Chiều dài lan can hồ không hợp lệ.');
  const {box,beam,part,finish}=modelBuilder(),count=Math.max(1,Math.ceil(length/1.7)),step=length/count;
  box('#afa88d',0,.055,0,length+.18,.11,.3);
  for(const y of [.27,.99])beam('#477e56',[-length/2,y,0],[length/2,y,0],.05);
  for(let i=0;i<=count;i++){
    const x=-length/2+i*step;
    beam('#4d8456',[x,.08,0],[x,1.1,0],.075);
    part('#74934d',new T.SphereGeometry(.08,7,5),x,1.1,0);
    for(const y of [.28,.89,1.07])part('#b0ac65',new T.TorusGeometry(.076,.01,4,8).rotateX(Math.PI/2),x,y,0);
    if(i===count)continue;
    beam('#52865a',[x+.1,.32,0],[x+step-.1,.94,0],.034);
    beam('#52865a',[x+.1,.94,0],[x+step-.1,.32,0],.034);
  }
  return finish();
}

export function createLitterBin() {
  const {box,part,sign,finish}=modelBuilder();
  box('#687154',0,.035,0,.62,.07,.62);
  part('#528739',new T.CylinderGeometry(.37,.32,.82,4).rotateY(Math.PI/4),0,.48,0);
  box('#c6aa52',0,.91,0,.64,.08,.64);
  part('#c9ac54',new T.ConeGeometry(.46,.22,4).rotateY(Math.PI/4),0,1.06,0);
  box('#303d2d',0,.98,.306,.32,.12,.02);
  sign('GIỮ GÌN\nVỆ SINH',0,.51,.266,.32,.24,'#528739','#f1e9d0');
  return finish();
}

export function createPondLawn(width,depth,seed=57,canPlant=()=>true) {
  if(![width,depth].every(n=>Number.isFinite(n)&&n>=1)||!Number.isInteger(seed)||typeof canPlant!=='function'){
    throw new Error('Thảm cỏ ven hồ không hợp lệ.');
  }
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const turf=new T.MeshLambertMaterial({color:'#809c59',transparent:true,depthWrite:false});
  // Blend turf into the map rather than leaving hard rectangular carpet edges.
  turf.onBeforeCompile=shader=>{
    shader.uniforms.uLawnSize={value:new T.Vector2(width,depth)};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vLawnUv;')
      .replace('#include <uv_vertex>','#include <uv_vertex>\nvLawnUv=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec2 vLawnUv;\nuniform vec2 uLawnSize;')
      .replace('#include <color_fragment>','#include <color_fragment>\nvec2 lawnEdge=min(vLawnUv,1.0-vLawnUv)*uLawnSize;\ndiffuseColor.a*=smoothstep(0.0,1.1,min(lawnEdge.x,lawnEdge.y));');
  };
  turf.customProgramCacheKey=()=>'pond-lawn-soft-edge';
  const root=new T.Group(),ground=new T.Mesh(new T.PlaneGeometry(width,depth).rotateX(-Math.PI/2),turf);
  ground.position.y=.018;ground.receiveShadow=true;root.add(ground);
  const positions=[],colors=[],low=new T.Color('#587c3e'),high=new T.Color('#a6ba70');
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3,c=Math.cos(a),s=Math.sin(a);
    positions.push(-.018*c,0,-.018*s,.018*c,0,.018*s,.035*c,1,.035*s);
    colors.push(low.r,low.g,low.b,low.r,low.g,low.b,high.r,high.g,high.b);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
  const grass=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),
    Math.ceil(width*depth*16)),dummy=new T.Object3D();
  let planted=0;
  for(let i=0;i<grass.count;i++){
    const x=(random()-.5)*(width-.14),z=(random()-.5)*(depth-.14);
    if(random()>Math.min(1,(width/2-Math.abs(x))/.7,(depth/2-Math.abs(z))/.7))continue;
    if(!canPlant(x,z))continue;
    dummy.position.set(x,.02,z);
    dummy.rotation.y=random()*Math.PI*2;dummy.scale.set(1,.07+random()*.13,1);dummy.updateMatrix();
    grass.setMatrixAt(planted++,dummy.matrix);
  }
  grass.count=planted;
  grass.name='grass-blades';grass.receiveShadow=true;root.add(grass);
  return root;
}
