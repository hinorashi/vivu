import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, Scene } from 'three';
import { readMap } from '../src/map.js';
import { readWalkways } from '../src/walkways.js';
import { readPeople, personCycle, personPosition } from '../src/people-layout.js';
import { createPeople, pedestrianVehicleClearance } from '../src/people.js';
import { footprintsOverlap } from '../src/avoidance.js';
import { readArrival } from '../src/arrival.js';
import { createVisitors } from '../src/visitors.js';
import { createAllParkingTraffic } from '../src/parking.js';
import { personVariants, vendorVariants } from '../src/models/people.js';
import { entranceGarden, lotusSite, memorialGarden, shopPlacement, shopSites } from '../src/village-layout.js';
import { houseEntrances, houseHeightAt, housePoint } from '../src/house-access.js';

const map=readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json',import.meta.url))));
const layout=readPeople(map),walkways=readWalkways(map);

test('Business Man replaces the retired Hooded Adventurer on a walking route',()=>{
  const businessMan=layout.find(person=>person.id==='people/entrance/1');
  assert.ok(businessMan);
  assert.ok(businessMan.route);
  assert.ok(businessMan.speed>0);
  const before=personPosition(businessMan,0),after=personPosition(businessMan,1);
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>.5);
  assert.equal(before.walking,true);
  assert.equal(after.walking,true);
});

test('visitors stay on paved, obstacle-free ground through complete outward, return and turning cycles',()=>{
  const routes=new Set();
  for(const person of layout.filter(p=>!['seated','vendor'].includes(p.role))) {
    if(person.route&&routes.has(person.route))continue;
    if(person.route)routes.add(person.route);
    const duration=personCycle(person);
    const scale=person.route?Math.max(...layout.filter(p=>p.route===person.route).map(p=>p.scale)):person.scale;
    for(let time=0;time<=duration;time+=.15) {
      const p=personPosition(person,time);
      assert.ok(map.canWalk(p.x,p.z)&&walkways.contains(p.x,p.z),person.id);
      for(let angle=0;angle<Math.PI*2;angle+=Math.PI/4) {
        const x=p.x+Math.cos(angle)*.36*scale,z=p.z+Math.sin(angle)*.36*scale;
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
    const dwell=p.dwell??0;
    const times=[...p.route.ends.map(d=>d/p.speed),travel+1.4,travel+1.4+dwell,
      ...p.route.ends.map(d=>travel+1.4+dwell+(p.route.length-d)/p.speed),personCycle(p)];
    for(const t of times.filter(t=>t>0)) {
      const a=personPosition(p,t-.00001),b=personPosition(p,t+.00001);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.0001,`${person.id} at ${t}`);
      assert.ok(Math.cos(a.yaw-b.yaw)>.99999,'Heading must stay continuous at turns');
    }
  }
});

test('additional walkers cover the surrounding village, western houses, northern sites and cultural hall',()=>{
  const routes=layout.filter(p=>p.id.startsWith('people/approach/')).map(p=>p.route);
  const points=routes.flatMap(r=>r.points);
  for(const [name,near] of [
    ['western houses',([x,z])=>x<-300&&z<0],
    ['northern sites',([x,z])=>x<-230&&z<-310],
    ['cultural hall',([x,z])=>x>350&&z>350],
    ['eastern village',([x,z])=>x>25&&z<-20],
    ['parking approach',([x,z])=>x>-100&&z>100]
  ])assert.ok(points.some(near),name);
});

test('house visitors enter the open doorway, rise with the steps, linger inside and walk back out',()=>{
  for(const entrance of houseEntrances) {
    const visitors=layout.filter(p=>p.entrance===entrance);
    assert.ok(visitors.length>=2,entrance.id);
    const person={...visitors[0],phase:0},travel=person.route.length/person.speed;
    const start=personPosition(person,0),inside=personPosition(person,travel+1.5);
    const waiting=personPosition(person,travel+2.5),outside=personPosition(person,personCycle(person));
    assert.ok(start.walking&&!inside.walking&&outside.walking);
    assert.deepEqual(inside,waiting,'Visitors stop moving while visiting inside');
    assert.equal(inside.y,entrance.floor);assert.equal(start.y,0);
    assert.ok(Math.hypot(outside.x-start.x,outside.z-start.z)<1e-8);
    const facade=housePoint(entrance,0,entrance.facade);
    const direction=[Math.sin(entrance.yaw),Math.cos(entrance.yaw)];
    assert.ok((inside.x-facade[0])*direction[0]+(inside.z-facade[1])*direction[1]<-.3,'Body crosses the doorway');
    const returning=personPosition(person,travel+1.4+person.dwell+travel*.6);
    assert.ok(returning.walking&&Math.cos(returning.yaw-start.yaw)<-.9,'Return trip faces outside');
    for(let time=0;time<personCycle(person);time+=.1) {
      const p=personPosition(person,time);
      assert.equal(p.y,houseHeightAt(entrance,p.x,p.z));
      assert.equal(p.y,map.heightAt(p.x,p.z),'Camera and visitors share the stair height');
    }
  }
});

test('instanced house visitors stand on the raised floor while pausing inside',()=>{
  const scene=new Scene(),people=createPeople(scene,map),visitor=layout.find(p=>p.entrance);
  const time=visitor.route.length/visitor.speed+2;
  const dt=(time-visitor.phase*personCycle(visitor)+personCycle(visitor))%personCycle(visitor);
  people.update(dt);
  const group=layout.filter(p=>p.role===visitor.role&&p.variant===visitor.variant),matrix=new Matrix4();
  scene.getObjectByName(`people-walker-${visitor.variant}-0`).getMatrixAt(group.indexOf(visitor),matrix);
  assert.ok(Math.abs(matrix.elements[13]-visitor.entrance.floor-.032)<1e-6);
  const pose=matrix.clone();people.update(0);
  scene.getObjectByName(`people-walker-${visitor.variant}-0`).getMatrixAt(group.indexOf(visitor),matrix);
  assert.ok(matrix.equals(pose),'Pausing must preserve the raised-floor pose');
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

test('three distinct vendors staff every mapped shop outside the parking area',()=>{
  const vendors=layout.filter(p=>p.role==='vendor');
  assert.equal(vendors.length,shopSites.length);
  assert.equal(new Set(vendors.map(p=>p.variant)).size,3);
  for(const [i,shop] of shopSites.entries()) {
    const vendor=vendors.find(p=>p.id===`people/vendor/${i}`),feature=map.features.find(f=>f.id===shop.id);
    const {center:[cx,cz],depth,yaw}=shopPlacement(feature);
    const localX=(vendor.center[0]-cx)*Math.cos(yaw)-(vendor.center[1]-cz)*Math.sin(yaw);
    const localZ=(vendor.center[0]-cx)*Math.sin(yaw)+(vendor.center[1]-cz)*Math.cos(yaw);
    assert.ok(Math.abs(localX)<.6&&Math.abs(localZ-(depth/2-1.35))<1e-8,shop.id);
    assert.equal(personPosition(vendor,0).y,.2,`${shop.id} staff stand on the raised kiosk floor`);
    assert.equal(vendor.yaw,yaw);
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
  for(const [i,mesh] of root.children.entries()) {
    if(/^people-(seated|photographer|vendor)-/.test(mesh.name))
      assert.deepEqual(snapshot()[i],initial[i],`${mesh.name} keeps their pose and placement`);
  }
  const listener=layout.find(p=>p.role==='walker'&&!p.route);
  const group=layout.filter(p=>p.role===listener.role&&p.variant===listener.variant),index=group.indexOf(listener);
  const foot=root.getObjectByName(`people-walker-${listener.variant}-3`),a=new Matrix4(),b=new Matrix4();
  foot.getMatrixAt(index,a);people.update(.25);foot.getMatrixAt(index,b);
  assert.ok(a.equals(b),'Listeners must not inherit the last walker gait');
  const patrol=root.getObjectByName('people-walker-security-3'),before=new Matrix4(),after=new Matrix4();
  patrol.getMatrixAt(0,before);people.update(.25);patrol.getMatrixAt(0,after);
  assert.ok(!before.equals(after),'Patrol gait and placement animate');
  assert.ok(root.children.length<=160+vendorVariants.length,'Batch each vendor variant instead of adding meshes per shop');
  let triangles=0;
  for(const mesh of root.children) {
    triangles+=mesh.geometry.attributes.position.count/3*mesh.count;
    for(const n of mesh.instanceMatrix.array)assert.ok(Number.isFinite(n));
  }
  assert.ok(triangles<150000,`Crowd triangle budget exceeded: ${triangles}`);
  assert.throws(()=>people.update(-1));
  assert.throws(()=>people.update(NaN));
});

test('walkers give way without overlapping each other or crossing vehicles, leaving the paving or stalling',()=>{
  const scene=new Scene(),visitors=createVisitors(scene,readArrival(map)),parking=createAllParkingTraffic(scene,map);
  const people=createPeople(scene,map,{traffic:[visitors.avoidance,...parking.avoidances]}),walkers=people.walkers,dt=1/25;
  const vehicles=[...visitors.trips,...parking.avoidances.flatMap(a=>a.agents)],encounters=new Set();
  const standing=layout.filter(p=>!p.route).map(p=>({...personPosition(p,0),radius:.22*p.scale}));
  const longest=new Map(walkers.map(w=>[w,0])),stopped=new Map(walkers.map(w=>[w,0]));
  for(let i=0;i<120/dt;i++) {
    // Same order as the render loop: road traffic, people, then parking lots.
    visitors.update(dt);people.update(dt);parking.update(dt);
    for(const [k,a] of walkers.entries()) {
      for(const b of walkers.slice(k+1))
        assert.ok(!footprintsOverlap(a.current,b.current),`${a.id} overlaps ${b.id} at ${(i*dt).toFixed(1)}s`);
      for(const b of standing)assert.ok(!footprintsOverlap(a.current,b),`${a.id} walks through a standing person`);
      for(const b of vehicles) {
        if(b.ghost?.(b.progress))continue;
        assert.ok(!footprintsOverlap(a.current,b.current,pedestrianVehicleClearance*.99),
          `${a.id} collides with ${b.id} at ${(i*dt).toFixed(1)}s`);
        if(footprintsOverlap(a.current,b.current,1.5))encounters.add(visitors.trips.includes(b)?b.kind:'parking');
      }
      if(a.lane)assert.ok(walkways.contains(a.current.x,a.current.z),`${a.id} side-steps off the paving`);
      stopped.set(a,a.moved>1e-6||!a.current.walking?0:stopped.get(a)+dt);
      longest.set(a,Math.max(longest.get(a),stopped.get(a)));
    }
  }
  assert.ok(encounters.has('bicycle')&&encounters.has('parking'),`no walker met crossing traffic: ${[...encounters]}`);
  // Scripted pauses (house visits, turning points) are not stalls; avoidance waits are 3s each.
  for(const [w,seconds] of longest)assert.ok(seconds<20,`${w.id} stalled for ${seconds.toFixed(1)}s`);
});
