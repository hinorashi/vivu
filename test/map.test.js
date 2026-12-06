import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { project, unproject, readMap, selectCanopy, inside } from '../src/map.js';
import { readArrival, onPath, paintArrival } from '../src/arrival.js';
import { createVisitors } from '../src/visitors.js';
import { footprintsOverlap } from '../src/avoidance.js';
import { createParkingTraffic, orientedFootprintsOverlap, readParkingPath, readWestParkingPath } from '../src/parking.js';
import { vehicleSizes } from '../src/models/vehicles.js';
import { Box3, BoxGeometry, Group, Mesh, MeshLambertMaterial, Scene, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { readPlaces } from '../src/places.js';
import { drawHeritage } from '../src/heritage.js';
import { advanceToTarget, locomotionState, movementSpeed, northUpOffset, overviewAutoRotateDelay, panOverview, targetMarkerKind, travelerCameraPosition, travelerCameraZoom, travelerHeading } from '../src/navigation.js';
import { centerSite, langSenParkingSite, onAxis, westParkingSite } from '../src/village-layout.js';
import { bodyClearOfActors, collisionBody } from '../src/collision.js';
import { advanceBody } from '../src/navigation.js';

const map = readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json', import.meta.url))));
const stops = readPlaces(map);

test('overview auto-rotate reads a configurable idle delay and defaults to ten seconds', () => {
  assert.equal(overviewAutoRotateDelay(), 10000);
  assert.equal(overviewAutoRotateDelay(''), 10000);
  assert.equal(overviewAutoRotateDelay('2.5'), 2500);
  assert.throws(() => overviewAutoRotateDelay('0'), /VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS/);
  assert.throws(() => overviewAutoRotateDelay('sau'), /VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS/);
});

test('north-up offset preserves overview distance and elevation while looking north', () => {
  const north = northUpOffset({ x: 30, z: 40, y: 70 });
  assert.deepEqual(north, { x: 0, y: 70, z: 50 });
  assert.equal(Math.hypot(north.x, north.z), Math.hypot(30, 40));
});

test('overview panning follows the view, preserves the camera offset and normalizes diagonals', () => {
  function view(yaw = 0) {
    const camera = new PerspectiveCamera(), orbit = { target: new Vector3(), update() {} };
    camera.position.set(0, 100, 50); camera.rotation.y = yaw;
    return { camera, orbit };
  }
  const bounds = { left: -1000, right: 1000, top: -1000, bottom: 1000 };
  const straight = view(Math.PI / 2), diagonal = view(Math.PI / 2);
  const offset = straight.camera.position.clone().sub(straight.orbit.target);
  panOverview(straight.camera, straight.orbit, bounds, 1, 0, 1, false);
  panOverview(diagonal.camera, diagonal.orbit, bounds, 1, 1, 1, false);
  assert.ok(straight.orbit.target.x < 0 && Math.abs(straight.orbit.target.z) < 1e-9);
  assert.deepEqual(straight.camera.position.clone().sub(straight.orbit.target).toArray(), offset.toArray());
  assert.ok(Math.abs(straight.orbit.target.length() - diagonal.orbit.target.length()) < 1e-9);
  assert.ok(diagonal.orbit.target.z < 0);
});

test('overview panning scales with zoom and shift, and clamps camera and target together', () => {
  function view(height) {
    const camera = new PerspectiveCamera(), orbit = { target: new Vector3(), update() {} };
    camera.position.y = height;
    return { camera, orbit };
  }
  const bounds = { left: -1000, right: 1000, top: -1000, bottom: 1000 };
  const near = view(100), far = view(200), fast = view(100);
  for (const [v, sprint] of [[near,false],[far,false],[fast,true]]) {
    panOverview(v.camera, v.orbit, bounds, 1, 0, 1, sprint);
  }
  assert.ok(far.orbit.target.z < near.orbit.target.z);
  assert.ok(Math.abs(fast.orbit.target.z - 2 * near.orbit.target.z) < 1e-9);
  const edge = view(100);
  edge.orbit.target.x = 18; edge.camera.position.x = 18;
  panOverview(edge.camera, edge.orbit, { left: -20, right: 20, top: -20, bottom: 20 }, 0, 1, 1, false);
  assert.equal(edge.orbit.target.x, 19);
  assert.equal(edge.camera.position.x, 19);
  panOverview(edge.camera, edge.orbit, { left: -20, right: 20, top: -20, bottom: 20 }, 0, 1, 1, false);
  assert.equal(edge.camera.position.x, 19);
});

test('third-person camera keeps a fixed view offset independent of collision obstacles', () => {
  const actor = { x: 10, y: 0, z: 20 };
  const walking = travelerCameraPosition(actor, 'walk', 'third', 0);
  const flying = travelerCameraPosition(actor, 'fly', 'third', Math.PI / 2);
  assert.deepEqual(walking, { x: 10, y: 3.75, z: 25.4 });
  assert.ok(Math.abs(flying.x - 18) < 1e-9);
  assert.equal(flying.y, 2.8);
  assert.ok(Math.abs(flying.z - 20) < 1e-9);
});

test('looking around preserves traveler heading while stationary or moving vertically', () => {
  const previous = { x: 10, y: 8, z: 20 };
  for (const position of [previous, { ...previous, y: 12 }]) {
    assert.equal(travelerHeading(.4, 1.2, position.x - previous.x, position.z - previous.z), .4);
  }
  assert.equal(travelerHeading(.4, 1.2, 1, 0), 1.2);
  assert.equal(travelerHeading(.4, -2, 0, -1), -2);
  assert.equal(travelerHeading(.4, 1.2, .00001, 0), .4);
  assert.throws(() => travelerHeading(.4, NaN, 0, 0), /hợp lệ/);
});

test('third-person wheel zoom stops at the original distance and caps zoom-out', () => {
  const zoom = travelerCameraZoom(1, 200);
  assert.ok(zoom > 1 && zoom < 4);
  assert.ok(Math.abs(travelerCameraZoom(zoom, -200) - 1) < 1e-9);
  assert.equal(travelerCameraZoom(zoom, -100000), 1);
  assert.equal(travelerCameraZoom(zoom, 100000), 4);
  assert.throws(() => travelerCameraZoom(1, NaN), /hợp lệ/);
});

test('zoom scales the third-person offset but leaves first-person position unchanged', () => {
  const actor = { x: 10, y: 7, z: 20 }, yaw = .8;
  for (const mode of ['walk', 'fly']) {
    const base = travelerCameraPosition(actor, mode, 'third', yaw);
    const far = travelerCameraPosition(actor, mode, 'third', yaw, 4);
    const eye = travelerCameraPosition(actor, mode, 'first', yaw);
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(Math.abs(far[axis] - eye[axis] - (base[axis] - eye[axis]) * 4) < 1e-9);
    }
    assert.deepEqual(travelerCameraPosition(actor, mode, 'first', yaw, 4), eye);
  }
  assert.throws(() => travelerCameraPosition(actor, 'walk', 'third', yaw, .5), /hợp lệ/);
});

test('click-to-move advances at mode speed and normalizes diagonal travel', () => {
  assert.equal(movementSpeed('walk', false), 3.3);
  assert.equal(movementSpeed('walk', true), 6.6);
  assert.equal(movementSpeed('fly', true), 54);
  const straight = { x: 0, z: 0 }, diagonal = { x: 0, z: 0 };
  advanceToTarget(straight, { x: 0, z: 10 }, 2);
  advanceToTarget(diagonal, { x: 10, z: 10 }, 2);
  assert.equal(Math.hypot(straight.x, straight.z), 2);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 2) < 1e-9);
});

test('walking locomotion selects idle, walk and directional running states', () => {
  assert.equal(locomotionState({moving:false,fast:true,forward:1}),'idle');
  assert.equal(locomotionState({moving:true,fast:false,forward:-1}),'walk');
  assert.equal(locomotionState({moving:true,fast:true,forward:1}),'run');
  assert.equal(locomotionState({moving:true,fast:true,forward:-1}),'run-back');
  assert.equal(locomotionState({moving:true,fast:true,sideways:-1}),'run-left');
  assert.equal(locomotionState({moving:true,fast:true,sideways:1}),'run-right');
  assert.equal(locomotionState({mode:'fly',moving:true,fast:true,forward:1}),'idle');
});

test('click-to-move stops at an obstacle and can still slide along an open axis', () => {
  const position = { x: 0, z: 0 };
  const canOccupy = x => x < 1;
  const first = advanceToTarget(position, { x: 2, z: 2 }, 1.5, canOccupy);
  assert.ok(position.x >= 0 && position.x < 1);
  assert.ok(position.z > 0);
  assert.equal(first.arrived, false);
  assert.ok(first.moved > 0);
  const blocked = { x: 0, z: 0 };
  assert.equal(advanceToTarget(blocked, { x: 2, z: 0 }, 1, () => false).moved, 0);
  assert.ok(position.x < 1, `Slide stepped through the obstacle at ${position.x}`);
});

test('collision sweeps long movement steps and stops before the blocked strip', () => {
  const position = { x: 0, y: 0, z: 0 };
  const moved = advanceBody(position, { x: 5, y: 0, z: 0 },
    (x) => x < 1.1, { maxStep: .2 });
  assert.ok(Math.abs(position.x - 1) < 1e-9, `stopped at ${position.x}`);
  assert.ok(Math.abs(moved - 1) < 1e-9);
});

test('map collision uses body clearance and lets fly mode clear a building roof', () => {
  const building = map.features.find(feature =>
    feature.kind === 'building' && feature.points?.[0]?.length >= 4);
  const [x, z] = building.points[0].slice(0, -1)
    .reduce(([sx, sz], point) => [sx + point[0], sz + point[1]], [0, 0])
    .map(value => value / (building.points[0].length - 1));
  const walking = collisionBody('walk', { x, y: 0, z });
  const flyingLow = collisionBody('fly', { x, y: 8, z });
  const flyingHigh = collisionBody('fly', { x, y: 12, z });
  assert.equal(map.canOccupy(walking), false);
  assert.equal(map.canOccupy(flyingLow), false);
  assert.equal(map.canOccupy(flyingHigh), true);
});

test('traveler collision follows vertical height and permits separating from an overlap', () => {
  const walker = collisionBody('walk', { x: 0, y: 0, z: 0 });
  const nearby = collisionBody('walk', { x: .45, y: 0, z: 0 });
  const overhead = collisionBody('fly', { x: .45, y: 3, z: 0 });
  const npc = { x: 0, y: 0, z: 0, radius: .22, bottom: 0, top: 1.85 };
  assert.equal(bodyClearOfActors(nearby, [npc]), false);
  assert.equal(bodyClearOfActors(overhead, [npc]), true);
  assert.equal(bodyClearOfActors(walker, [npc]), false);
  assert.equal(bodyClearOfActors(
    collisionBody('walk', { x: .4, y: 0, z: 0 }),
    [npc],
    walker
  ), true);
});

test('walking changes from the floating anchor to the ground anchor at 30 metres', () => {
  assert.equal(targetMarkerKind('fly', 3), 'floating');
  assert.equal(targetMarkerKind('walk', 30.01), 'floating');
  assert.equal(targetMarkerKind('walk', 30), 'ground');
  assert.equal(targetMarkerKind('walk', 3), 'ground');
  assert.throws(() => targetMarkerKind('walk', NaN));
});

test('arrival starts on QL46, turns at the real junction, ends inside parking and stays on roads', () => {
  const {route,loop} = readArrival(map);
  const way = id => map.features.find(f=>f.id===`way/${id}`);
  assert.equal(way(52674269).ref, 'QL.46');
  assert.ok(way(52674269).points.includes(route.points[0]));
  const junction=project([105.5651961,18.6849095]);
  assert.ok(route.points.some(p=>p.every((v,i)=>v===junction[i])));
  assert.ok(inside(route.points.at(-1),way(428480343).points[0]));
  assert.ok(route.length>1970 && route.length<2010);
  assert.deepEqual(loop.points[0],loop.points.at(-1));
  for(const path of [route,loop]) for(let d=0;d<path.length;d+=3){
    const {x,z,dx,dz}=onPath(path,d);
    for (const offset of [.85,.94,1.25]) assert.ok(map.canWalk(x-dz*offset,z+dx*offset));
  }
});

test('arrival draws the road route without a speculative village boundary', () => {
  const strokes = [], labels = [];
  let fills = 0;
  const context = {
    save() {}, restore() {}, beginPath() {}, closePath() {}, setLineDash() {},
    moveTo() {}, lineTo() {}, fill() { fills++; },
    stroke() { strokes.push(this.strokeStyle); },
    strokeText() {}, fillText(text) { labels.push(text); }
  };
  paintArrival(context, readArrival(map));
  assert.equal(fills, 0);
  assert.ok(strokes.includes('#d35e30'));
  assert.ok(!labels.some(label => label.includes('Đường vòng Làng Sen')));
});

test('cars, motorcycles and bicycles advance independently and pause at zero elapsed time', () => {
  const scene=new Scene(),visitors=createVisitors(scene,readArrival(map));
  for(const kind of ['car','motorbike','bicycle']){
    const mesh=scene.getObjectByName(`visitors-${kind}`),a=new Matrix4(),b=new Matrix4();
    mesh.getMatrixAt(0,a);visitors.update(.2);mesh.getMatrixAt(0,b);
    assert.ok(!a.equals(b)); visitors.update(0);mesh.getMatrixAt(0,a);assert.ok(a.equals(b));
  }
});

test('imported CAR Model replaces one looping road car without adding another trip',()=>{
  const source=new Group();
  source.add(new Mesh(new BoxGeometry(2,1,4),new MeshLambertMaterial()));
  const scene=new Scene(),arrival=readArrival(map);
  const visitors=createVisitors(scene,arrival,{vehicles:{'car-racing':source}});
  const model=scene.getObjectByName('model/road/car-racing');
  assert.ok(model);
  assert.equal(visitors.trips.length,18);
  assert.equal(visitors.trips.filter(trip=>trip.kind==='car'&&trip.path===arrival.loop).length,4);
  const first=model.position.clone();
  visitors.update(.2);
  assert.ok(!model.position.equals(first));
});

test('road visitors never overlap outside the fade zones and nobody stalls for long',()=>{
  const {trips,update}=createVisitors(new Scene(),readArrival(map)),dt=1/25;
  const stopped=new Map(trips.map(trip=>[trip,0])),longest=new Map(trips.map(trip=>[trip,0]));
  for(let i=0;i<180/dt;i++) {
    update(dt);
    const solid=trips.filter(trip=>!trip.ghost?.(trip.progress));
    for(const [k,a] of solid.entries())for(const b of solid.slice(k+1))
      assert.ok(!footprintsOverlap(a.current,b.current),`${a.id} overlaps ${b.id} at ${(i*dt).toFixed(1)}s`);
    for(const trip of trips) {
      stopped.set(trip,trip.moved>1e-6?0:stopped.get(trip)+dt);
      longest.set(trip,Math.max(longest.get(trip),stopped.get(trip)));
    }
  }
  for(const [trip,seconds] of longest)assert.ok(seconds<20,`${trip.id} stalled for ${seconds.toFixed(1)}s`);
});

test('western parking has mixed moving coach, minibus and pickup traffic with an exact pause',()=>{
  const path=readWestParkingPath(map);
  assert.ok(path.length>180&&path.length<300,`Full terminal loop is unexpectedly ${path.length.toFixed(1)}m`);
  assert.ok(Math.hypot(path.points[0][0]-path.points.at(-1)[0],path.points[0][1]-path.points.at(-1)[1])<1e-6);
  let bends=0;
  for(let i=2;i<path.points.length;i++){
    const a=path.points[i-2],b=path.points[i-1],c=path.points[i];
    const u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]];
    const dot=u[0]*v[0]+u[1]*v[1];
    if(dot/(Math.hypot(...u)*Math.hypot(...v))<.995)bends++;
  }
  assert.ok(bends>15,'Route must contain smooth entry, central and perimeter turns');
  const scene=new Scene(),traffic=createParkingTraffic(scene,map);
  const root=scene.getObjectByName('west-parking-traffic');
  assert.equal(root.children.length,3);
  assert.ok(root.getObjectByName('model/west-parking/coach-29-c'));
  assert.ok(root.getObjectByName('model/west-parking/minibus-9-b'));
  assert.ok(root.getObjectByName('model/west-parking/car-sports-moving'));
  const matrix=()=>root.children.map(model=>model.matrix.clone());
  const before=matrix();traffic.update(.25);const moved=matrix();
  assert.ok(moved.every((item,i)=>!item.equals(before[i])));
  traffic.update(0);
  assert.ok(matrix().every((item,i)=>item.equals(moved[i])));
  assert.throws(()=>traffic.update(-1));
  assert.throws(()=>traffic.update(NaN));
});

test('western parking moving vehicles never overlap through a full traffic cycle',()=>{
  const scene=new Scene(),traffic=createParkingTraffic(scene,map);
  const vehicles=scene.getObjectByName('west-parking-traffic').children;
  const parked=westParkingSite.parked.map(vehicle=>({
    name:vehicle.id,
    position:{x:vehicle.center[0],z:vehicle.center[1]},
    rotation:{y:vehicle.yaw},
    userData:{vehicleVariant:vehicle.variant}
  }));
  const axes=model=>{
    const c=Math.cos(model.rotation.y),s=Math.sin(model.rotation.y);
    return [[c,-s],[s,c]];
  };
  const overlap=(a,b,clearance=westParkingSite.traffic.clearance)=>{
    const [aw,ad]=vehicleSizes[a.userData.vehicleVariant],[bw,bd]=vehicleSizes[b.userData.vehicleVariant];
    const [ax,az]=axes(a),[bx,bz]=axes(b),dx=b.position.x-a.position.x,dz=b.position.z-a.position.z;
    return [ax,az,bx,bz].every(normal=>{
      const ar=aw/2*Math.abs(normal[0]*ax[0]+normal[1]*ax[1])
        +ad/2*Math.abs(normal[0]*az[0]+normal[1]*az[1]);
      const br=bw/2*Math.abs(normal[0]*bx[0]+normal[1]*bx[1])
        +bd/2*Math.abs(normal[0]*bz[0]+normal[1]*bz[1]);
      return Math.abs(dx*normal[0]+dz*normal[1])<ar+br+clearance;
    });

  };
  const progress=[];let yielded=false;
  for(let step=0;step<4000;step++){
    const before=vehicles.map(vehicle=>[vehicle.position.x,vehicle.position.z]);
    for(let a=0;a<vehicles.length;a++)for(let b=a+1;b<vehicles.length;b++){
      assert.equal(overlap(vehicles[a],vehicles[b]),false,`${step}: ${vehicles[a].name} hits ${vehicles[b].name}`);
    }
    for(const moving of vehicles)for(const stopped of parked){
      assert.equal(overlap(moving,stopped,westParkingSite.traffic.obstacleClearance),false,
        `${step}: ${moving.name} hits ${stopped.name}`);
    }
    yielded ||= vehicles.some(vehicle=>vehicle.userData.yielding);
    traffic.update(.1);
    progress.push(vehicles.some((vehicle,i)=>Math.hypot(
      vehicle.position.x-before[i][0],vehicle.position.z-before[i][1])>.0001));
  }
  assert.ok(yielded,'A smaller vehicle should yield when meeting a higher-priority vehicle');
  for(let start=0;start<progress.length;start+=100)
    assert.ok(progress.slice(start,start+100).some(Boolean),`Traffic deadlocked during steps ${start}-${start+99}`);
});

test('Lang Sen parking follows an OSM loop and keeps moving vehicles clear without deadlock',()=>{
  const path=readParkingPath(map,langSenParkingSite);
  assert.ok(path.length>180&&path.length<260,`Lang Sen loop is unexpectedly ${path.length.toFixed(1)}m`);
  assert.ok(Math.hypot(path.points[0][0]-path.points.at(-1)[0],
    path.points[0][1]-path.points.at(-1)[1])<1e-6);
  const scene=new Scene(),traffic=createParkingTraffic(scene,map,langSenParkingSite);
  const vehicles=scene.getObjectByName('lang-sen-parking-traffic').children;
  const parked=langSenParkingSite.parked.map(vehicle=>({
    id:vehicle.id,variant:vehicle.variant,x:vehicle.center[0],z:vehicle.center[1],yaw:vehicle.yaw
  }));
  const pose=model=>({variant:model.userData.vehicleVariant,x:model.position.x,z:model.position.z,
    yaw:model.rotation.y});
  let maxStopped=0,stopped=0;
  for(let step=0;step<4000;step++){
    const before=vehicles.map(vehicle=>[vehicle.position.x,vehicle.position.z]);
    for(let a=0;a<vehicles.length;a++){
      for(let b=a+1;b<vehicles.length;b++)
        assert.equal(orientedFootprintsOverlap(pose(vehicles[a]),pose(vehicles[b]),3),false,
          `${step}: ${vehicles[a].name} hits ${vehicles[b].name}`);
      for(const obstacle of parked)
        assert.equal(orientedFootprintsOverlap(pose(vehicles[a]),obstacle,.6),false,
          `${step}: ${vehicles[a].name} hits ${obstacle.id}`);
    }
    traffic.update(.1);
    const moved=vehicles.some((vehicle,i)=>Math.hypot(
      vehicle.position.x-before[i][0],vehicle.position.z-before[i][1])>.0001);
    stopped=moved?0:stopped+1;maxStopped=Math.max(maxStopped,stopped);
  }
  assert.ok(maxStopped<100,`Lang Sen parking stopped for ${maxStopped} consecutive steps`);
});

test('illustrated đình and ancestral hall have solid footprints and outdoor viewpoints',()=>{
  for(const id of ['dinh-lang-sen','nha-tho-nguyen-sinh']){
    const stop=stops.find(s=>s.id===id);
    assert.equal(map.canWalk(...stop.anchor),false);
    assert.ok(map.canWalk(...stop.eye));
  }
});

test('illustrated cultural hall fits the OSM yard and has a clear outdoor approach', () => {
  const stop = stops.find(s => s.id === 'way/446762236');
  const yard = map.features.find(f => f.id === stop.id);
  const hall = map.features.find(f => f.id === 'model/vanhoa');
  assert.ok(hall.points[0].slice(0, -1).every(p => inside(p, yard.points[0])));
  assert.equal(map.canWalk(...stop.anchor), false);
  for (let t = 0; t <= .65; t += .05) {
    const point = stop.eye.map((v, i) => v + t * (stop.anchor[i] - v));
    assert.ok(map.canWalk(...point), `Blocked cultural hall approach at ${t}`);
  }
  assert.deepEqual(selectCanopy(map, [[...unproject(stop.anchor), 7]], []), []);
  assert.match(stop.note, /phỏng dựng/);
  assert.equal(stop.source, 'https://www.openstreetmap.org/way/446762236');
});

test('cultural hall renders a labeled, roofed 3D model', () => {
  const hall = map.features.find(f => f.id === 'model/vanhoa'), scene = new Scene(), labels = [];
  const oldDocument = globalThis.document;
  globalThis.document = {
    createElement() {
      return { getContext: () => ({ fillRect() {}, fillText(text) { labels.push(text); } }) };
    }
  };
  let maxHeight = 0;
  try {
    assert.equal(drawHeritage(hall, scene), true);
    maxHeight = new Box3().setFromObject(scene).max.y;
    assert.ok(maxHeight > 7);
    assert.deepEqual(labels, ['NHÀ VĂN HÓA KIM LIÊN']);
    assert.ok(scene.getObjectByName('model/vanhoa/sign').material.map);
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
});

test('photo-inspired buildings render textured roofs, bamboo screens and planters', () => {
  const material = new MeshLambertMaterial();
  const panel = new Group(), pot = new Group();
  panel.add(new Mesh(new BoxGeometry(), material));
  pot.add(new Mesh(new BoxGeometry(), material));
  const assets = { panel, pot, thatch: material, bamboo: material, tile: material };
  const scene = new Scene();
  const oldDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  try {
    for (const id of ['model/nha-cu-sac', 'way/241936043', 'way/428165586', 'way/428165580']) {
      const feature = map.features.find(f => f.id === id);
      assert.equal(drawHeritage(feature, scene, assets), true);
      const center = feature.points[0].slice(0, 4).reduce((p, q) => [p[0]+q[0]/4, p[1]+q[1]/4], [0,0]);
      assert.equal(map.canWalk(...center), false, id);
    }
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
  for (const name of ['model/nha-cu-sac/thatched-roof', 'way/241936043/tiled-roof', 'way/428165586/tiled-roof',
    'way/428165580/lower-tiled-roof', 'way/428165580/upper-tiled-roof']) {
    const roof = scene.getObjectByName(name);
    assert.ok(roof?.geometry.attributes.uv, name);
    assert.equal(roof.geometry.attributes.uv.count, roof.geometry.attributes.position.count);
    assert.equal(roof.material, material);
  }
  const screens = [], planters = [];
  scene.traverse(o => {
    if (o.name === 'model/nha-cu-sac/bamboo-screen') screens.push(o);
    if (o.name === 'way/428165580/planter') planters.push(o);
  });
  assert.ok(screens.length > 0 && planters.length >= 2);
  assert.equal(screens[0].children[0].geometry, panel.children[0].geometry);
  assert.equal(planters[0].children[0].geometry, pot.children[0].geometry);
  assert.ok(scene.getObjectByName('way/428165580/sign').material.map);
  assert.match(stops.find(s => s.id === 'way/428165580').note, /sự bình dị/);
});

test('memorial footprints match VR360 and the gate axis stays open outside the mapped beds', () => {
  const nodes = JSON.parse(readFileSync(new URL('../assets/panoramas.json', import.meta.url))).nodes;
  const at = id => project(nodes.find(n => n.id === id).position);
  for (const [way, node] of [['way/241936043','node9'],['way/428165580','node49'],
    ['way/428165586','node38'],['way/428165582','node42']]) {
    assert.ok(inside(at(node), map.features.find(f => f.id === way).points[0]), `${node} in ${way}`);
    assert.match(stops.find(s => s.id === way).tour360, /vr360\.com\.vn\/.+#node\d+$/);
  }
  for (const stop of stops) if (stop.source) assert.doesNotMatch(stop.source, /openstreetmap\.org\/model\//, stop.id);
  for (const [start,end] of [[14,37],[48,50],[70,104]]) for (let t=start;t<=end;t++) {
    assert.ok(map.canWalk(...onAxis(t)), `Blocked axis at ${t}`);
  }
  assert.equal(map.canWalk(...onAxis(90, 2.6)), false);
  assert.equal(map.canWalk(...onAxis(43)), false);
  assert.ok(Math.hypot(...[0,1].map(i => centerSite.gate.center[i] - at('node54')[i])) < 15);
});

test('licensed 3D models include their resources for offline use', () => {
  for (const name of ['bamboo-panel', 'clay-pot', 'quaternius-business-man']) {
    const bytes = readFileSync(new URL(`../assets/${name}.glb`, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    assert.equal(bytes.readUInt32LE(8), bytes.length);
    const jsonLength = bytes.readUInt32LE(12);
    const model = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    assert.ok(model.meshes?.length > 0, name);
    for (const resource of [...(model.buffers ?? []), ...(model.images ?? [])]) {
      assert.ok(!resource.uri || resource.uri.startsWith('data:'), `${name}: external resource`);
    }
  }
});

test('imported character runtimes keep the six safe locomotion clips', () => {
  const names = [
    'quaternius-adventurer-opt',
    'quaternius-swat-opt',
    'quaternius-business-man-opt',
    'quaternius-witch-opt'
  ];
  for (const name of names) {
    const bytes = readFileSync(new URL(`../assets/${name}.glb`, import.meta.url));
    const jsonLength = bytes.readUInt32LE(12);
    const model = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    assert.deepEqual(
      model.animations.map(animation => animation.name.split('|').at(-1)).sort(),
      ['Idle', 'Run', 'Run_Back', 'Run_Left', 'Run_Right', 'Walk'].sort(),
      name
    );
  }
});

test('a point north and east of the shared pin has metre-scale offsets and round-trips', () => {
  const point = [105.5564976, 18.6757468];
  const [x, z] = project(point);
  assert.ok(x > 105 && x < 106 && z > -112 && z < -111);
  const [lon, lat] = unproject([x, z]);
  assert.ok(Math.abs(lat - point[1]) < 1e-9 && Math.abs(lon - point[0]) < 1e-9);
});

test('all tour pins are distinct, inside the modeled area and have a walkable approach', () => {
  assert.equal(new Set(stops.map(s => s.id)).size, stops.length);
  for (const stop of stops) {
    const [x, z] = stop.anchor;
    assert.ok(x > map.left && x < map.right && z > map.top && z < map.bottom, stop.name);
    assert.ok(map.canWalk(...stop.eye), `Blocked viewpoint: ${stop.name}`);
  }
});

test('walking excludes the eastern pond, house interior and uncharted ground', () => {
  assert.equal(map.canWalk(44, -30), false);
  assert.equal(map.canWalk(-19, -67), false);
  assert.equal(map.canWalk(map.left - 2, 0), false);
});

test('Maps points to each landmark, not its walking approach, and preserves the supplied place link', () => {
  for (const stop of stops) {
    if (stop.id === 'lang-sen') {
      assert.equal(stop.mapsUrl, 'https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6');
      continue;
    }
    const u = new URL(stop.mapsUrl);
    assert.equal(u.origin + u.pathname, 'https://www.google.com/maps/search/');
    assert.equal(u.searchParams.get('api'), '1');
    const [lat, lon] = u.searchParams.get('query').split(',').map(Number);
    const [x, z] = project([lon, lat]);
    assert.ok(Math.hypot(x - stop.anchor[0], z - stop.anchor[1]) < .02, stop.name);
  }
});

test('both shared photo stops retain their original photo, camera position and separate map pin', () => {
  const views = stops.filter(s => s.photoUrl);
  assert.deepEqual(views.map(s => s.photoUrl), ['https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7', 'https://maps.app.goo.gl/PazvvMdET4MSbN766']);
  for (const v of views) {
    assert.deepEqual(v.eye, v.anchor);
    assert.notDeepEqual(v.eye, v.target);
    assert.notEqual(v.mapsUrl, v.photoUrl);
  }
});

test('satellite raster and crown centres cover the same north-up extent as the tour', () => {
  const c = JSON.parse(readFileSync(new URL('../assets/canopy.json', import.meta.url)));
  const png = readFileSync(new URL('../assets/sentinel.png', import.meta.url));
  assert.deepEqual(c.bbox, map.bbox);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], c.rgbSize);
  assert.ok(Math.abs((map.right - map.left) / c.rgbSize[0] - 10) < .1);
  assert.ok(Math.abs((map.bottom - map.top) / c.rgbSize[1] - 10) < .1);
  assert.ok(c.crowns.length > 0);
  for (const [lon, lat, h] of c.crowns) {
    const [x, z] = project([lon, lat]);
    assert.ok(x > map.left && x < map.right && z > map.top && z < map.bottom && h >= 3);
  }
});

test('canopy filtering preserves courtyard holes but rejects paving, road centres and mapped trees', () => {
  const square = n => [[-n,-n],[n,-n],[n,n],[-n,n],[-n,-n]];
  const courtyard = { kind: 'plaza', points: [square(40), square(20)] };
  const road = { kind: 'road', highway: 'secondary', points: [[-25,0],[25,0]] };
  const candidates = [[8,8],[30,25],[6,2],[9,-10]].map(p => [...unproject(p), 7]);
  const chosen = selectCanopy({ canWalk: () => true, features: [courtyard, road] }, candidates, [[10,-10,5]]);
  assert.equal(chosen.length, 1);
  assert.ok(Math.hypot(chosen[0][0] - 8, chosen[0][1] - 8) < .01);
});
