import * as T from 'three';
import { modelBuilder } from './builder.js';
import { wind } from './scenery.js';
import { createLotusPatch } from './lotus.js';
import { createPavedPath } from './entrance-garden.js';

// Rectangular lotus pond and stone balustrade, based on VR360 nodes 66 and 158.
// Dimensions, water depth and obscured details are illustrative.
export function createFountainGarden(width, depth, {planting='classic',seed=9103,paving='classic'}={}) {
  if (!Number.isFinite(width) || !Number.isFinite(depth) || width<8 || depth<8
    || !['classic','lush','lotus-v2'].includes(planting) || !['classic','ivory'].includes(paving) || !Number.isInteger(seed)) {
    throw new Error('Kích thước hồ phun nước không hợp lệ.');
  }
  const {part,box,beam,finish}=modelBuilder();
  const w=width/2, d=depth/2, waterY=-.16, floorY=-.9;
  const stone='#a9a59a', light='#c7c1b2', trim='#89877e';

  // The mapped water polygon is cut from the ground; the lining and floor make its depth visible.
  box('#6d776c',0,floorY,0,width,.12,depth);
  for (const s of [-1,1]) {
    box(stone,s*(w-.12),floorY/2,0,.24,-floorY,depth);
    box(stone,0,floorY/2,s*(d-.12),width,-floorY,.24);
    box(light,s*(w-.15),.08,0,.3,.16,depth);
    box(light,0,.08,s*(d-.15),width,.16,.3);
    // Paved walkways with regularly spaced stone joints.
    if (paving==='classic') {
      box('#cbbfa9',s*(w+1.3),.015,0,2.4,.03,depth+5);
      box('#cbbfa9',0,.015,s*(d+1.3),width,.03,2.4);
      for (let z=-d-2;z<=d+2;z+=1.2) box('#aca492',s*(w+1.3),.034,z,2.4,.012,.025);
      for (let x=-w;x<=w;x+=1.2) box('#aca492',x,.034,s*(d+1.3),.025,.012,2.4);
    }
  }

  // Continuous low stone balustrades, with inset openings and square piers.
  function railing(length, alongX, side) {
    const segments=Math.max(2,Math.round(length/2.1)), step=length/segments;
    const at=(along,across)=>alongX?[along,side*across]:[side*across,along];
    const across=alongX?d-.3:w-.3;
    for (let i=0;i<segments;i++) {
      const a=-length/2+i*step, mid=a+step/2;
      const [x,z]=at(mid,across), horizontal=alongX?[step-.18,.14,.22]:[.22,.14,step-.18];
      for (const y of [.23,.83]) box(light,x,y,z,...horizontal);
      box(stone,x,.44,z,...(alongX?[step-.3,.22,.2]:[.2,.22,step-.3]));
      for (const offset of [-.32,.32]) {
        const [px,pz]=at(mid+offset*step,across);
        box(trim,px,.63,pz,.1,.24,.1);
      }
    }
    for (let i=0;i<=segments;i++) {
      const [x,z]=at(-length/2+i*step,across);
      box(stone,x,.5,z,.28,1,.28);
      box(light,x,1.04,z,.36,.12,.36);
    }
  }
  for (const s of [-1,1]) {
    railing(width-.6,true,s);
    railing(depth-.6,false,s);
  }

  // Four petal-shaped stone rims around a central circular fountain.
  const outer=Math.min(w,d)*.78, inner=outer*.26, petalWidth=outer*.32;
  const petalPoint=(angle,t,side)=>{
    const r=inner+(outer-inner)*t, spread=side*petalWidth*Math.sin(Math.PI*t);
    return [Math.sin(angle)*r+Math.cos(angle)*spread,
      Math.cos(angle)*r-Math.sin(angle)*spread];
  };
  for (let k=0;k<4;k++) for (const side of [-1,1]) {
    const a=k*Math.PI/2;
    for (let i=0;i<18;i++) {
      const [x,z]=petalPoint(a,i/18,side), [xx,zz]=petalPoint(a,(i+1)/18,side);
      beam('#b98270',[x,.04,z],[xx,.04,zz],.10);
    }
  }
  part('#b98270',new T.TorusGeometry(inner,.12,6,40).rotateX(Math.PI/2),0,.05,0);

  // Dense lotus leaves near the edges; the four ornamental basins remain visible.
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  if (planting==='classic') {
  for (let i=0;i<420;i++) {
    const x=(random()*2-1)*(w-.55), z=(random()*2-1)*(d-.55);
    if (Math.hypot(x,z)<outer+1) continue;
    const r=.18+random()*.2;
    part(i%3?'#668c50':'#86a45d',new T.CircleGeometry(r,9,0,5.9).rotateX(-Math.PI/2).rotateY(random()*6),x,waterY+.025,z);
    if (i%9===0) {
      beam('#5c8047',[x,waterY,z],[x,waterY+.48,z],.018);
      for (let j=0;j<6;j++) {
        const a=j*Math.PI/3;
        part(i%2?'#e98ba1':'#f1b6c0',new T.IcosahedronGeometry(.11,0).scale(.65,1.4,.7),
          x+Math.sin(a)*.09,waterY+.48,z+Math.cos(a)*.09);
      }
    }
  }
  // Flowering shrubs immediately inside the rail, as in the ground-level panorama.
  for (const s of [-1,1]) for (let i=-7;i<=7;i++) {
    const t=i/7;
    for (const [x,z] of [[t*(w-.7),s*(d-.65)],[s*(w-.65),t*(d-.7)]]) {
      part(i%2?'#668b45':'#789b4c',new T.IcosahedronGeometry(.38,1).scale(1,.8,1),x,.35,z);
      if (i%2===0) part('#d94b55',new T.IcosahedronGeometry(.10,0),x,.69,z);
    }
  }
  }
  const root=finish();
  if (planting!=='classic') root.add(createLushPlanting(width,depth,random,planting==='lotus-v2'));

  const waterMaterial=new T.MeshLambertMaterial({color:'#739e91',side:T.DoubleSide,transparent:true,opacity:.84,depthWrite:false});
  waterMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uFountainTime=wind;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nuniform float uFountainTime;\nvarying vec2 vFountainPosition;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vFountainPosition=position.xy;
        transformed.z+=.025*sin(position.x*1.6+uFountainTime*1.7)*cos(position.y*1.3-uFountainTime*1.2);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
      '#include <common>\nuniform float uFountainTime;\nvarying vec2 vFountainPosition;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float ripple=sin(length(vFountainPosition)*3.2-uFountainTime*3.0);
        diffuseColor.rgb*=1.0+0.07*ripple;`);
  };
  waterMaterial.customProgramCacheKey=()=> 'fountain-water-v2';
  const water=new T.Mesh(new T.PlaneGeometry(width-.3,depth-.3,40,40),waterMaterial);
  water.name='water'; water.rotation.x=-Math.PI/2; water.position.y=waterY;
  root.add(water);

  // A central plume plus a ring of arcing droplets; the shared clock freezes with ambient motion.
  const positions=[], velocities=[], phases=[];
  for (let i=0;i<1600;i++) {
    const central=i<1000, angle=random()*Math.PI*2;
    const radius=central?random()*.3:inner*(.65+random()*.22);
    positions.push(Math.cos(angle)*radius,0,Math.sin(angle)*radius);
    const outward=central?.12+random()*.35:.7+random()*.55;
    velocities.push(Math.cos(angle)*outward,central?4.7+random()*1.8:2.7+random()*.8,Math.sin(angle)*outward);
    phases.push(random());
  }
  const droplets=new T.BufferGeometry();
  droplets.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  droplets.setAttribute('velocity',new T.Float32BufferAttribute(velocities,3));
  droplets.setAttribute('phase',new T.Float32BufferAttribute(phases,1));
  const spray=new T.ShaderMaterial({
    uniforms:{uFountainTime:wind}, transparent:true, depthWrite:false,
    vertexShader:`uniform float uFountainTime;
      attribute vec3 velocity; attribute float phase; varying float alpha;
      void main() {
        float t=fract(phase+uFountainTime*.55)*1.8;
        vec3 p=position+velocity*t+vec3(0.,-2.8*t*t,0.);
        alpha=smoothstep(0.,.15,p.y)*(1.-smoothstep(1.1,1.8,t));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(65.0/-mv.z,1.5,10.0);
      }`,
    fragmentShader:`varying float alpha;
      void main() {
        float r=length(gl_PointCoord-vec2(.5));
        gl_FragColor=vec4(.91,.97,1.,alpha*.65*(1.-smoothstep(.2,.5,r)));
      }`
  });
  const jets=new T.Points(droplets,spray);
  jets.name='jets'; jets.position.y=waterY; jets.frustumCulled=false;
  root.add(jets);
  if (paving==='ivory') for (const side of [-1,1]) {
    const along=createPavedPath([[0,-d-2.5],[0,d+2.5]],2.4,{style:'ivory'});
    along.name='ivory-paving'; along.position.x=side*(w+1.3); root.add(along);
    const across=createPavedPath([[0,-w],[0,w]],2.4,{style:'ivory'});
    across.name='ivory-paving'; across.rotation.y=Math.PI/2; across.position.z=side*(d+1.3); root.add(across);
  }
  return root;
}

function createLushPlanting(width,depth,random,detailed=false) {
  const root=new T.Group(), leaves=modelBuilder(), flowers=modelBuilder(), shrubs=modelBuilder();
  const sites=[];
  const w=width/2, d=depth/2, outer=Math.min(w,d)*.78, inner=outer*.26;
  const step=.43;
  const inBasin=(x,z)=>{
    const along=Math.max(Math.abs(x),Math.abs(z)), across=Math.min(Math.abs(x),Math.abs(z));
    const t=(along-inner)/(outer-inner);
    return Math.hypot(x,z)<inner+.15
      || (t>=0 && t<=1 && across<outer*.32*Math.sin(Math.PI*t)+.15);
  };
  // Jittered patches fill the gaps between the four petals, not just a circular edge band.
  for (let x=-w+.85;x<w-.85;x+=step) for (let z=-d+.85;z<d-.85;z+=step) {
    const px=x+(random()-.5)*step*.8, pz=z+(random()-.5)*step*.8;
    const r=.18+random()*.17;
    const clearance=detailed?Math.max(r,.33):r;
    if (inBasin(px,pz) || Array.from({length:12},(_,i)=>i*Math.PI/6)
      .some(a=>inBasin(px+clearance*Math.cos(a),pz+clearance*Math.sin(a)))) continue;
    const density=.78+.15*Math.sin(px*.65+pz*.4);
    if (random()>density) continue;
    const y=-.07+random()*.12;
    if (detailed) {
      sites.push({kind:'leaf',x:px,y,z:pz,yaw:random()*6,scale:[r/.3,.8+random()*.4,r/.3]});
      if (random()<.32) {
        const stage=random(), h=.32+random()*.5, bloom=.8+random()*.45;
        sites.push({kind:stage<.2?'bud':stage>.94?'seedpod':'open',x:px,y:-.16,z:pz,
          yaw:random()*6,scale:[bloom,(h+.16)/.65,bloom]});
      }
      continue;
    }
    leaves.part(random()<.5?'#668c50':'#86a45d',
      new T.CircleGeometry(r,10,0,5.9).rotateX(-Math.PI/2).rotateY(random()*6),px,y,pz);
    if (random()>.32) continue;
    const h=.32+random()*.5, bloom=.8+random()*.65;
    flowers.beam('#5c8047',[px,-.16,pz],[px,h,pz],.014);
    for (let j=0;j<10;j++) {
      const a=j*Math.PI/5+random()*.15;
      flowers.part(j%3?'#e98ba1':'#f1b6c0',
        new T.IcosahedronGeometry(.12,0).scale(.7*bloom,1.3*bloom,bloom).rotateX(.5).rotateY(a),
        px+Math.sin(a)*.11*bloom,h,pz+Math.cos(a)*.11*bloom);
    }
    flowers.part('#e3bd5a',new T.IcosahedronGeometry(.055,0),px,h+.07,pz);
  }
  let distance=0;
  const perimeter=2*(width+depth-2.8);
  while (distance<perimeter) {
    const sideLengths=[width-1.4,depth-1.4,width-1.4,depth-1.4];
    let side=0, offset=distance;
    while (side<3 && offset>sideLengths[side]) offset-=sideLengths[side++];
    const inset=.7+(random()-.5)*.24;
    const [x,z]=[[-w+.7+offset,-d+inset],[w-inset,-d+.7+offset],
      [w-.7-offset,d-inset],[-w+inset,d-.7-offset]][side];
    const h=.25+random()*.35, r=.24+random()*.23;
    shrubs.part(random()<.5?'#668b45':'#789b4c',
      new T.IcosahedronGeometry(1,1).scale(r,h,r*(.8+random()*.4)),x,h-.02,z);
    if (random()<.65) for (let j=0;j<1+Math.floor(random()*4);j++) {
      shrubs.part(random()<.6?'#d94b55':'#ed926e',new T.IcosahedronGeometry(.07,0),
        x+(random()-.5)*r,h*1.8,z+(random()-.5)*r);
    }
    distance+=.42+random()*.55;
  }
  for (const [builder,name] of [[leaves,'lotus-leaves'],[flowers,'lotus-flowers'],[shrubs,'shrubs']]) {
    const group=builder.finish();
    group.name=name; root.add(group);
  }
  if (detailed) {
    const patch=createLotusPatch(sites);
    patch.name='lotus-v2'; root.add(patch);
  }
  return root;
}
