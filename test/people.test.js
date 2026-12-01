import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, Scene } from 'three';
import { readMap } from '../src/map.js';
import { readWalkways } from '../src/walkways.js';
import { readPeople, personPosition } from '../src/people-layout.js';
import { createPeople } from '../src/people.js';
import { personVariants } from '../src/models/people.js';
import { entranceGarden, lotusSite, memorialGarden } from '../src/village-layout.js';

const map=readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json',import.meta.url))));
const layout=readPeople(map),walkways=readWalkways(map);

test('visitors stay on paved, obstacle-free ground through complete outward, return and turning cycles',()=>{
  const routes=new Set();
  for(const person of layout.filter(p=>p.role!=='seated')) {
    if(person.route&&routes.has(person.route))continue;
    if(person.route)routes.add(person.route);
    const duration=person.route?2*(person.route.length/person.speed+1.4):0;
    for(let time=0;time<=duration;time+=.15) {
      const p=personPosition(person,time);
      assert.ok(map.canWalk(p.x,p.z)&&walkways.contains(p.x,p.z),person.id);
      for(let angle=0;angle<Math.PI*2;angle+=Math.PI/4) {
        const x=p.x+Math.cos(angle)*.36*person.scale,z=p.z+Math.sin(angle)*.36*person.scale;
        assert.ok(map.canWalk(x,z)&&walkways.contains(x,z),`${person.id} body clearance`);
      }
    }
  }
});

test('walkers turn and change segments continuously instead of teleporting across the route',()=>{
  const routes=new Set();
  for(const person of layout.filter(p=>p.route)) {
    if(routes.has(person.route))continue;routes.add(person.route);
    const p={...person,phase:0},travel=p.route.length/p.speed;
    const times=[...p.route.ends.map(d=>d/p.speed),travel+1.4,2*travel+1.4,2*(travel+1.4)];
    for(const t of times.filter(t=>t>0)) {
      const a=personPosition(p,t-.00001),b=personPosition(p,t+.00001);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.0001,`${person.id} at ${t}`);
      assert.ok(Math.cos(a.yaw-b.yaw)>.99999,'Heading must stay continuous at turns');
    }
  }
});

test('resting visitors use existing bench orientation and distinct seat slots',()=>{
  const benches=lotusSite.props.concat(memorialGarden.props,entranceGarden.props).filter(p=>p.kind==='bench');
  for(const person of layout.filter(p=>p.role==='seated')) {
    const bench=benches.find(b=>b.id===person.benchId);assert.ok(bench);
    const dx=person.center[0]-bench.center[0],dz=person.center[1]-bench.center[1];
    const side=dx*Math.cos(bench.yaw)-dz*Math.sin(bench.yaw),forward=dx*Math.sin(bench.yaw)+dz*Math.cos(bench.yaw);
    assert.ok(Math.abs(forward)<1e-8&&Math.abs(side)<.5);
    assert.equal(person.yaw,bench.yaw);
    const feet=[person.center[0]+Math.sin(person.yaw)*.55,person.center[1]+Math.cos(person.yaw)*.55];
    assert.ok(map.canWalk(...feet),'Resting feet must be outside the solid bench footprint');
  }
});

test('all visitor variants appear in the scene and security officers patrol paved routes',()=>{
  const used=new Set(layout.map(p=>p.variant??'classic'));
  for(const variant of personVariants)assert.ok(used.has(variant),`${variant} is placed`);
  const patrols=layout.filter(p=>p.variant==='security');
  assert.ok(patrols.length>=2);
  for(const person of patrols) {
    assert.ok(person.route&&person.id.startsWith('people/patrol/'));
    const a=personPosition(person,0),b=personPosition(person,1);
    assert.ok(a.walking&&Math.hypot(a.x-b.x,a.z-b.z)>.5,'Officers walk rather than stand still');
  }
});

test('instanced people advance their gait and gestures, freeze exactly, resume and keep resting visitors fixed',()=>{
  const scene=new Scene(),people=createPeople(scene,map),root=scene.getObjectByName('people');
  const snapshot=()=>root.children.map(m=>Array.from(m.instanceMatrix.array));
  const initial=snapshot();
  people.update(.3);const advanced=snapshot();
  assert.notDeepEqual(advanced[0],initial[0]);
  const guide=root.children.findIndex(m=>m.name==='people-guide-8');
  assert.notDeepEqual(advanced[guide],initial[guide],'Guide gestures animate');
  people.update(0);assert.deepEqual(snapshot(),advanced);
  people.update(.3);assert.notDeepEqual(snapshot()[0],advanced[0]);
  for(const role of ['seated','photographer']) {
    const i=root.children.findIndex(m=>m.name===`people-${role}-0`);
    assert.deepEqual(snapshot()[i],initial[i],`${role} keeps their pose and placement`);
  }
  const listener=layout.find(p=>p.role==='walker'&&!p.route);
  const group=layout.filter(p=>p.role===listener.role&&p.variant===listener.variant),index=group.indexOf(listener);
  const foot=root.getObjectByName(`people-walker-${listener.variant}-3`),a=new Matrix4(),b=new Matrix4();
  foot.getMatrixAt(index,a);people.update(.25);foot.getMatrixAt(index,b);
  assert.ok(a.equals(b),'Listeners must not inherit the last walker gait');
  const patrol=root.getObjectByName('people-walker-security-3'),before=new Matrix4(),after=new Matrix4();
  patrol.getMatrixAt(0,before);people.update(.25);patrol.getMatrixAt(0,after);
  assert.ok(!before.equals(after),'Patrol gait and placement animate');
  assert.ok(root.children.length<=160,'Batch each variant instead of adding meshes per visitor');
  let triangles=0;
  for(const mesh of root.children) {
    triangles+=mesh.geometry.attributes.position.count/3*mesh.count;
    for(const n of mesh.instanceMatrix.array)assert.ok(Number.isFinite(n));
  }
  assert.ok(triangles<150000,`Crowd triangle budget exceeded: ${triangles}`);
  assert.throws(()=>people.update(-1));
  assert.throws(()=>people.update(NaN));
});
