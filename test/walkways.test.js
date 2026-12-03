import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readMap, readTreeSites } from '../src/map.js';
import { inside } from '../src/polygon.js';
import { readPlaces } from '../src/places.js';
import { pathRings, readWalkways, walkwayApproaches } from '../src/walkways.js';
import { createWalkwayPaving } from '../src/models/paving.js';
import { createPondLawn } from '../src/models/pond-garden.js';
import { gardenPlants, lotusSite, neighborhoodGardens } from '../src/village-layout.js';
import { Matrix4 } from 'three';

const map=readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json',import.meta.url))));
const walkways=readWalkways(map);
const square=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]];

test('paving clips concave surfaces, islands, overlapping obstacles and the site extent exactly',()=>{
  const outer=[[0,0],[12,0],[12,4],[8,4],[8,10],[0,10],[0,0]];
  const root=createWalkwayPaving({
    surfaces:[{style:'ivory',rings:[outer,square(1,1,3,3)]}],
    exclusions:[[square(4,1,6,3)],[square(5,2,7,4)]],
    extent:square(0,0,10,10)
  });
  let area=0;
  for(const mesh of root.children) {
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i+=3) {
      const a=[p.getX(i),p.getZ(i)],b=[p.getX(i+1),p.getZ(i+1)],c=[p.getX(i+2),p.getZ(i+2)];
      const center=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3];
      area+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
      assert.ok(inside(center,outer));
      for(const hole of [square(1,1,3,3),square(4,1,6,3),square(5,2,7,4)])assert.ok(!inside(center,hole));
      for(const q of [a,b,c])assert.ok(q.every(Number.isFinite)&&q[0]>=0&&q[0]<=10&&q[1]>=0&&q[1]<=10);
    }
  }
  assert.ok(Math.abs(area-77)<1e-5,`Expected 88 - 4 - 7 m², got ${area}`);
});

test('offset sidewalks meet bends without gaps and leave the carriageway width intact',()=>{
  const road=[[0,0],[0,10],[10,10]];
  const rings=pathRings(road,1.5,3);
  assert.deepEqual(rings[0].slice(2,4),[rings[1][1],rings[1][0]]);
  assert.ok(rings.some(r=>inside([3,5],r)));
  assert.ok(rings.every(r=>!inside([0,5],r)));
  assert.throws(()=>pathRings([[0,0],[0,0]],2));
  assert.throws(()=>pathRings(road,0));
});

test('planned paths cut through lawns without paving the rest of the grass',()=>{
  const root=createWalkwayPaving({
    surfaces:[{style:'concrete',rings:[square(0,0,8,8)]},
      {style:'ivory',rings:[square(2,3,6,5)],cutsLawn:true}],
    exclusions:[],lawns:[[square(2,2,6,6)]]
  });
  let area=0;
  for(const mesh of root.children) {
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i+=3)area+=Math.abs(
      (p.getX(i+1)-p.getX(i))*(p.getZ(i+2)-p.getZ(i))
      -(p.getZ(i+1)-p.getZ(i))*(p.getX(i+2)-p.getX(i)))/2;
  }
  assert.ok(Math.abs(area-56)<1e-5);
});

test('Giếng Cốc approach reaches the Sắc house through the bamboo yard opening',()=>{
  const approaches=['sac-house','danh-khai','hoang-my'].map(id=>
    walkwayApproaches.find(route=>route.id===`approach/${id}`));
  assert.deepEqual(approaches[0].points.at(-1),[-154.59,-139.4]);
  assert.deepEqual(approaches[1].points.at(-1),[-153.38,-89.06]);
  assert.deepEqual(approaches[2].points.at(-1),[-156.63,-63]);
  for(const approach of approaches)for(let i=1;i<approach.points.length;i++){
    const a=approach.points[i-1],b=approach.points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    for(let distance=0;distance<=length;distance+=.2)for(const side of [-.6,0,.6]){
      const x=a[0]+dx*distance/length+dz*side/length,z=a[1]+dz*distance/length-dx*side/length;
      assert.ok(walkways.contains(x,z),`${i}/${distance}/${side}`);
    }
  }
  for(const surface of ['sac-house','danh-khai','hoang-my','well'])
    assert.equal(walkways.surfaces.find(s=>s.id.startsWith(`approach/${surface}/`)).style,'earth');
  for(const item of neighborhoodGardens.flatMap(garden=>garden.fences.concat(garden.signs,garden.trees))){
    assert.ok(map.features.some(feature=>feature.id===item.id),item.id);
  }
});

test('visitor surfaces preserve water, beds, tree trunks, lawns and private access exclusions',()=>{
  const custom=readWalkways({features:[
    {id:'public',kind:'road',highway:'service',points:[[0,0],[0,20]]},
    {id:'private',kind:'road',highway:'service',access:'private',points:[[20,0],[20,20]]},
    {id:'closed',kind:'road',highway:'footway',foot:'no',points:[[30,0],[30,20]]},
    {id:'pond',kind:'water',points:[square(-1,4,1,6)]}
  ]});
  assert.ok(custom.contains(0,2));
  assert.ok(!custom.contains(0,5));
  assert.ok(!custom.contains(20,10)&&!custom.contains(30,10));
  for(const f of map.features.filter(f=>['water','building','barrier','garden'].includes(f.kind))) {
    const ring=f.points[0],p=ring.reduce((s,p)=>[s[0]+p[0]/ring.length,s[1]+p[1]/ring.length],[0,0]);
    if(inside(p,ring)&&!f.points.slice(1).some(r=>inside(p,r)))assert.ok(!walkways.contains(...p),f.id);
  }
  assert.ok(!walkways.contains(-185,-66),'Do not pave the lotus lawn');
  for(const tree of readTreeSites(map.features).concat(gardenPlants)) {
    assert.ok(!map.canWalk(...tree.position),'Mapped trunks must block walking');
    assert.ok(!walkways.contains(...tree.position),'Paving must leave a trunk opening');
  }
});

test('grass can leave a paved opening while the original full lawn remains available',()=>{
  const full=createPondLawn(4,4,57),trimmed=createPondLawn(4,4,57,x=>x<-.25);
  const blades=trimmed.getObjectByName('grass-blades'),matrix=new Matrix4();
  assert.ok(blades.count>0&&blades.count<full.getObjectByName('grass-blades').count);
  for(let i=0;i<blades.count;i++) {
    blades.getMatrixAt(i,matrix);
    assert.ok(matrix.elements[12]<-.25);
  }
});

test('site paving renders bounded batches and keeps neighborhood lanes on earthy surfaces',()=>{
  const root=createWalkwayPaving(walkways);
  assert.equal(root.children.length,5);
  assert.ok(root.getObjectByName('smooth-concrete'));
  assert.ok(root.getObjectByName('earth'));
  assert.ok(!walkways.surfaces.find(s=>s.id==='way/428480338').style.includes('tiles'));
  assert.equal(walkways.surfaces.find(s=>s.id==='way/428480343').style,'smooth-concrete');
  let triangles=0;
  for(const mesh of root.children) {
    assert.ok(mesh.receiveShadow);
    const p=mesh.geometry.attributes.position;triangles+=p.count/3;
    for(const n of p.array)assert.ok(Number.isFinite(n));
  }
  assert.ok(triangles<38000,`Too many paving triangles: ${triangles}`);
});

test('all modeled destinations connect to parking on paving with 0.6m pedestrian clearance',()=>{
  const [left,top]=walkways.extent[0],[right,bottom]=walkways.extent[2],step=.5;
  const nx=Math.round((right-left)/step)+1,nz=Math.round((bottom-top)/step)+1;
  const states=new Uint8Array(nx*nz),queue=new Int32Array(states.length);
  const index=([x,z])=>Math.round((z-top)/step)*nx+Math.round((x-left)/step);
  const offsets=[[0,0],...[0,1,2,3,4,5,6,7].map(i=>[.3*Math.cos(i*Math.PI/4),.3*Math.sin(i*Math.PI/4)])];
  function usable(i) {
    if(states[i])return states[i]===2;
    const x=left+(i%nx)*step,z=top+Math.floor(i/nx)*step;
    const ok=offsets.every(([dx,dz])=>walkways.contains(x+dx,z+dz));
    states[i]=ok?2:1;return ok;
  }
  const start=index([-15,178]);
  assert.ok(usable(start));
  let head=0,tail=0;queue[tail++]=start;states[start]=3;
  while(head<tail) {
    const i=queue[head++];
    for(const delta of [-1,1,-nx,nx]) {
      const next=i+delta;
      if(next<0||next>=states.length||states[next]===3||Math.abs(i%nx-next%nx)>1)continue;
      if(usable(next)){states[next]=3;queue[tail++]=next;}
    }
  }
  const destinations=readPlaces(map).filter(p=>!p.photoUrl&&p.id!=='nut-re-ql46');
  const disconnected=destinations.filter(p=>!offsets.every(([dx,dz])=>
    walkways.contains(p.eye[0]+dx,p.eye[1]+dz))||states[index(p.eye)]!==3);
  assert.deepEqual(disconnected.map(p=>p.name),[]);
  const unreachableBenches=lotusSite.props.filter(p=>p.kind==='bench').filter(bench=>{
    const front=[bench.center[0]+Math.sin(bench.yaw),bench.center[1]+Math.cos(bench.yaw)];
    return !offsets.every(([dx,dz])=>walkways.contains(front[0]+dx,front[1]+dz))||states[index(front)]!==3;
  });
  assert.deepEqual(unreachableBenches.map(p=>p.id),[]);
});
