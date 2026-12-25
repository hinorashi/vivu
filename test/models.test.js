import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { createBuilding, createFootprintBuilding, footprintBuildingStyles } from '../src/models/buildings.js';
import { createBanyan, createBonsai, createFlowerBed, createFountain, createGate, createKiosk, createPitch, createVillageWell, gateBlocks, starPoints } from '../src/models/scenery.js';
import { tourOpener } from '../src/tour-link.js';
import { createGroundGeometry, createPond } from '../src/models/water.js';
import { createFountainGarden } from '../src/models/fountain-garden.js';
import { createGardenTree, gardenTreeSpecies } from '../src/models/garden-trees.js';
import { createLotus, createLotusLeaf } from '../src/models/lotus.js';
import { createEntranceProp, createPavedPath, entrancePropSizes } from '../src/models/entrance-garden.js';
import { createBanyanV2 } from '../src/models/banyan-v2.js';
import { createCourtyardBanyan } from '../src/models/courtyard-banyan.js';
import { createPerson, mergePersonGeometry, personRoles, personVariants, posePerson, vendorVariants } from '../src/models/people.js';
import { createCourtyardDetail } from '../src/models/courtyard-details.js';
import { createLitterBin, createPondLawn, createPondRail, litterBinSize, pondRailDepth } from '../src/models/pond-garden.js';
import { createVillageFence, createVillageSign, villageFenceDepth, villageSignSizes } from '../src/models/village-garden.js';
import { distanceToRing } from '../src/polygon.js';
import { createCourtLamp, createCourtPlanter, createGardenBorder, createMemorialFence, createMemorialFlowerBed, createMemorialGate } from '../src/models/memorial-garden.js';
import { wind } from '../src/models/scenery.js';
import { inside, project, readMap, roadWidth, selectCanopy, unproject } from '../src/map.js';
import { readPlaces } from '../src/places.js';
import { drawHeritage, drawVillage, drawVillageStages } from '../src/heritage.js';
import { centerSite, courtyardBanyan, entranceGarden, fountainSite, gardenPlants, langSenParkingSite, lotusSite, memorialGarden, neighborhoodGardens, onAxis, parkingSites, sacGarden, sacHouse, shopPlacement, shopSites, stadiumSite, villageHouses, wellSite, westParkingSite } from '../src/village-layout.js';
import { houseEntrances, housePoint, thatchDoorway } from '../src/house-access.js';
import { createSceneGrowth } from '../src/scene-growth.js';
import { emptySceneEdits } from '../src/scene-edits-domain.js';
import { drawLandscapeBuilding } from '../src/landscape-buildings.js';
import { createVehicle, vehicleSizes, vehicleVariants } from '../src/models/vehicles.js';
import { createParkingBay } from '../src/models/parking-bay.js';
import { createToyPlane, planeVariants } from '../src/models/toy-plane.js';
import { createImportedPerson, createImportedStaticPerson, createImportedVehicle, selectLocomotionAnimations, selectWalkingAnimation } from '../src/models/imported-assets.js';

const map=readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json',import.meta.url))));

test('Live Editor rebuilds layout roots from editable landscape footprints',()=>{
  const edits={...emptySceneEdits(),shapes:{
    'model/san-van-dong':{points:[[-330,-380],[-280,-380],[-280,-350],[-330,-350]]},
    'model/lotus-lawn/0':{points:[[-192,-90],[-172,-90],[-172,-50],[-192,-50]]},
    'model/sac-garden/fence/front-west':{points:[[-175,-132],[-160,-132],[-160,-130.8],[-175,-130.8]]},
    'model/west-parking/coach-29-a':{points:[[-212,-80],[-208,-80],[-208,-70],[-212,-70]]},
    'model/cay-da':{points:Array.from({length:32},(_,i)=>{
      const angle=i/32*Math.PI*2;
      return [-270+Math.cos(angle)*8,-320+Math.sin(angle)*8];
    })}
  }};
  const data=JSON.parse(readFileSync(new URL('../lang-sen.geo.json',import.meta.url)));
  const edited=readMap(data,{edits}),scene=new T.Scene();
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}
  })})};
  try {
    drawVillage(scene,edited,assets());scene.updateMatrixWorld(true);
    const pitch=new T.Box3().setFromObject(scene.getObjectByName('model/san-van-dong'));
    assert.ok(Math.abs((pitch.max.x-pitch.min.x)-50)<.2,'pitch length follows edited footprint');
    assert.ok(Math.abs((pitch.max.z-pitch.min.z)-30)<.2,'pitch width follows edited footprint');
    const lawn=scene.getObjectByName('model/lotus-lawn/0');
    assert.ok(Math.abs(lawn.position.x+182)<.01&&Math.abs(lawn.position.z+70)<.01,'lawn follows edited center');
    const vehicle=scene.getObjectByName('model/west-parking/coach-29-a');
    assert.ok(Math.abs(vehicle.position.x+210)<.01&&Math.abs(vehicle.position.z+75)<.01,'parked vehicle follows edited center');
    const fence=scene.getObjectByName('model/sac-garden/fence/front-west');
    const fenceBox=new T.Box3().setFromObject(fence),fenceSize=fenceBox.getSize(new T.Vector3());
    assert.ok(Math.abs(fence.position.x+167.5)<.01&&Math.abs(fence.position.z+131.4)<.01,'fence follows edited center');
    assert.ok(Math.max(fenceSize.x,fenceSize.z)>14.5,'fence length follows edited footprint');
    const banyan=scene.getObjectByName('model/cay-da');
    assert.ok(Math.abs(banyan.position.x+270)<.01&&Math.abs(banyan.position.z+320)<.01,'banyan follows edited circle center');
    assert.ok(banyan.scale.x>1.4&&banyan.scale.z>1.4,'banyan grows with edited circle');
    const hidden=readMap(data,{edits:{...emptySceneEdits(),hidden:['model/san-van-dong','model/sac-garden/fence/front-west']}});
    const hiddenScene=new T.Scene();
    drawVillage(hiddenScene,hidden,assets());
    assert.ok(hiddenScene.getObjectByName('model/san-van-dong'),'hidden pitch still has a root for runtime visibility toggling');
    assert.ok(hiddenScene.getObjectByName('model/sac-garden/fence/front-west'),'hidden fence still has a root for runtime visibility toggling');
  } finally {
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
});
test('online toy planes have distinct compact silhouettes and a spinning propeller',()=>{
  const silhouettes=new Set();
  for(const variant of planeVariants) {
    const model=createToyPlane(variant),bounds=new T.Box3().setFromObject(model);
    assert.ok(bounds.max.x-bounds.min.x>2,variant);
    assert.ok(bounds.max.z-bounds.min.z>1.7,variant);
    assert.ok(bounds.max.y<.8,variant);
    assert.ok(model.getObjectByName('propeller'),variant);
    assert.equal(model.userData.confidence,'illustrative');
    assert.equal(model.userData.planeVariant,variant);
    silhouettes.add(model.children.map(child=>`${child.type}:${child.geometry?.type}:${child.position.toArray()}`).join('|'));
  }
  assert.equal(silhouettes.size,planeVariants.length);
  assert.throws(()=>createToyPlane('unknown'));
});
test('imported GLB wrappers fit grounded local dimensions',()=>{
  const geometry=new T.BoxGeometry(2,2,4);
  geometry.translate(0,.8,0);
  const source=new T.Group();
  source.add(new T.Mesh(geometry,new T.MeshBasicMaterial()));
  const vehicle=createImportedVehicle(source,{width:1.8,height:1.55,depth:4.5});
  const vehicleBounds=new T.Box3().setFromObject(vehicle);
  assert.ok(Math.abs(vehicleBounds.min.y)<1e-6);
  assert.ok(vehicleBounds.max.y>1.35&&vehicleBounds.max.y<=1.550001);
  assert.ok(vehicleBounds.max.x-vehicleBounds.min.x<=1.800001);
  assert.ok(vehicleBounds.max.z-vehicleBounds.min.z<=4.500001);
  geometry.dispose();
  const personGeometry=new T.BoxGeometry(.8,2,.8);
  personGeometry.translate(0,.8,0);
  const personSource=new T.Group();
  const body=new T.Group();
  body.name='Body';
  body.add(new T.Mesh(personGeometry,new T.MeshBasicMaterial()));
  personSource.add(body);
  const idle=new T.AnimationClip('Idle',1,[]);
  const clip=new T.AnimationClip('Walk',1,[
    new T.VectorKeyframeTrack('Body.position',[0],[0,1,0])
  ]);
  const run=new T.AnimationClip('Run',.5,[]);
  const person=createImportedPerson(personSource,[idle,clip,run],1.75);
  const personBounds=new T.Box3().setFromObject(person.root);
  assert.ok(Math.abs(personBounds.min.y)<1e-6);
  assert.ok(personBounds.max.y>1.74&&personBounds.max.y<=1.750001);
  assert.equal(person.action.getClip(),clip);
  assert.equal(person.action.paused,true);
  person.setLocomotion('run');
  assert.equal(person.locomotion,'run');
  assert.equal(person.action.getClip(),run);
  const staticPerson=createImportedStaticPerson(personSource,1.75);
  const staticPersonBounds=new T.Box3().setFromObject(staticPerson.root);
  assert.ok(Math.abs(staticPersonBounds.min.y)<1e-6);
  assert.ok(staticPersonBounds.max.y>1.74&&staticPersonBounds.max.y<=1.750001);
  assert.equal(staticPerson.mixer,null);
  assert.equal(staticPerson.action,null);
  personGeometry.dispose();
});
test('imported people choose an in-place Walk clip and reject root-motion clips',()=>{
  const moving=new T.AnimationClip('mixamo.com',1,[
    new T.VectorKeyframeTrack('mixamorig:Hips.position',[0,.5,1],[0,1,0,0,1,2,0,1,0])
  ]);
  assert.throws(()=>selectWalkingAnimation([moving]),/chuyển động gốc/);
  const idle=new T.AnimationClip('Idle',1,[]);
  const walk=new T.AnimationClip('CharacterArmature|Walk',1,[
    new T.VectorKeyframeTrack('Body.position',[0,.5,1],[0,1,0,0,1.01,0,0,1,0])
  ]);
  assert.equal(selectWalkingAnimation([idle,walk]),walk);
  const locomotion=selectLocomotionAnimations([
    new T.AnimationClip('Idle',1,[]),
    walk,
    new T.AnimationClip('Run',1,[]),
    new T.AnimationClip('Run_Back',1,[]),
    new T.AnimationClip('Run_Left',1,[]),
    new T.AnimationClip('Run_Right',1,[])
  ]);
  assert.equal(locomotion.walk,walk);
  assert.ok(locomotion['run-right']);
  const unsafeRun=new T.AnimationClip('Run',1,[
    new T.VectorKeyframeTrack('Root.position',[0,.5,1],[0,0,0,0,0,2,0,0,0])
  ]);
  assert.throws(()=>selectLocomotionAnimations([idle,walk,unsafeRun]),/chuyển động gốc/);
});
test('scene growth eases models from the ground and restores exact transforms',()=>{
  const root=new T.Group();
  root.position.y=2;
  root.scale.y=3;
  const growth=createSceneGrowth({reducedMotion:false,duration:500,sink:.5});
  assert.equal(growth.add([root],100),true);
  assert.equal(root.position.y,1.5);
  assert.equal(root.scale.y,.045);
  assert.equal(growth.update(100),true);
  assert.equal(root.position.y,1.5);
  growth.update(350);
  assert.ok(root.position.y>1.5&&root.position.y<2);
  growth.update(600);
  assert.equal(root.position.y,2);
  assert.equal(root.scale.y,3);
  assert.equal(growth.active,0);
});

test('scene growth skips animation when reduced motion is requested',()=>{
  const root=new T.Group();
  root.position.y=4;
  root.scale.y=2;
  const growth=createSceneGrowth({reducedMotion:true});
  assert.equal(growth.add([root],0),false);
  assert.equal(root.position.y,4);
  assert.equal(root.scale.y,2);
});
test('visitor models have recognizable roles, grounded articulated feet and bench-height sitting poses',()=>{
  const examples=personRoles.map(role=>[role,'classic']).concat([['seated','elder-man'],['seated','elder-woman']]);
  for(const [role,variant] of examples) {
    const model=createPerson(role,variant),bounds=new T.Box3().setFromObject(model);
    assert.ok(bounds.min.y>=-1e-6&&bounds.min.y<.01,role);
    assert.ok(bounds.max.y>(role==='seated'?1.45:1.7),role);
    assert.ok(bounds.max.y<(role==='guide'?2.4:1.9),role);
    assert.ok(bounds.max.x-bounds.min.x<1,role);
    model.traverse(o=>{if(o.isMesh)for(const n of o.geometry.attributes.position.array)assert.ok(Number.isFinite(n));});
    if(role==='photographer')assert.ok(bounds.max.z>.45,'Camera must extend in front of the face');
    if(role==='guide')assert.ok(bounds.max.y>2.2,'Guide pennant must stand above the crowd');
    if(role==='seated') {
      const thigh=model.getObjectByName('left-thigh-mesh'),p=thigh.geometry.attributes.position,vertex=new T.Vector3();
      let seat=Infinity;
      for(let i=0;i<p.count;i++) {
        vertex.fromBufferAttribute(p,i).applyMatrix4(thigh.matrixWorld);
        if(vertex.z<.2)seat=Math.min(seat,vertex.y);
      }
      assert.ok(Math.abs(seat-.52)<.003,'Thigh rests on the existing bench seat');
      assert.ok(bounds.max.z>.55,'Seated feet extend in front of the bench');
    }
  }
  const walker=createPerson();
  for(let phase=0;phase<Math.PI*2;phase+=Math.PI/12) {
    posePerson(walker,'walker',phase);walker.updateMatrixWorld(true);
    for(const side of ['left','right']) {
      const foot=new T.Box3().setFromObject(walker.getObjectByName(`${side}-foot`));
      assert.ok(foot.min.y>=-1e-6,'Feet must not swing below the ground');
      assert.ok(foot.max.y-foot.min.y<.112,'Ankles keep soles level during the stride');
    }
  }
  posePerson(walker,'walker',Math.PI/2);
  const walkingStride=walker.getObjectByName('left-thigh').rotation.x;
  posePerson(walker,'walker',Math.PI/2,{stride:.58});
  assert.ok(Math.abs(walker.getObjectByName('left-thigh').rotation.x)>Math.abs(walkingStride),
    'Running uses a larger procedural stride');
  assert.throws(()=>createPerson('unknown'));
});

test('new visitor variants have distinct silhouettes, child proportions and grounded articulated feet',()=>{
 const silhouettes=new Set();
 for(const variant of personVariants) {
   const model=createPerson('walker',variant),bounds=new T.Box3().setFromObject(model);
   const child=/^(boy|girl)-/.test(variant);
   assert.ok(bounds.max.y>(child?1.15:1.55)&&bounds.max.y<(child?1.55:2.05),variant);
   assert.ok(Math.abs(bounds.min.y)<1e-6,`${variant} grounded`);
   assert.ok(bounds.max.x-bounds.min.x<.85,`${variant} fits walking lanes`);
   const geometry=mergePersonGeometry(model),positions=geometry.attributes.position.array;
   for(const n of positions)assert.ok(Number.isFinite(n),variant);
   silhouettes.add(Array.from(positions).join(','));
   geometry.dispose();
   for(let phase=0;phase<Math.PI*2;phase+=Math.PI/6) {
     posePerson(model,'walker',phase);model.updateMatrixWorld(true);
     for(const side of ['left','right']) {
       const foot=new T.Box3().setFromObject(model.getObjectByName(`${side}-foot`));
       assert.ok(foot.min.y>=-1e-6,`${variant} planted feet`);
       assert.ok(foot.max.y-foot.min.y<.12,`${variant} level soles`);
     }
   }
   if(variant==='ao-dai') {
     const front=model.getObjectByName('tunic-front');
     posePerson(model,'walker',Math.PI/2);const a=front.rotation.x;
     posePerson(model,'walker',Math.PI*1.5);
     assert.notEqual(front.rotation.x,a,'Split tunic panels move with the stride');
   }
   model.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
 }
 assert.equal(silhouettes.size,personVariants.length,'Variants must differ in geometry, not only shirt colour');
 assert.throws(()=>createPerson('walker','unknown'));
});

test('three vendor variants have distinct grounded shop-counter poses',()=>{
  assert.equal(vendorVariants.length,3);
  const silhouettes=new Set();
  for(const variant of vendorVariants) {
    const model=createPerson('vendor',variant),bounds=new T.Box3().setFromObject(model);
    const hands=['left','right'].map(side=>new T.Box3().setFromObject(model.getObjectByName(`${side}-arm`)));
    assert.ok(Math.abs(bounds.min.y)<1e-6,`${variant} grounded`);
    assert.ok(hands.every(hand=>hand.max.z>.38),`${variant} reaches toward the counter`);
    const geometry=mergePersonGeometry(model);
    silhouettes.add(Array.from(geometry.attributes.position.array).join(','));
    geometry.dispose();
  }
  assert.equal(silhouettes.size,3);
});

function assets() {
  const material=new T.MeshLambertMaterial(), panel=new T.Group(), pot=new T.Group();
  panel.add(new T.Mesh(new T.BoxGeometry(),material));
  pot.add(new T.Mesh(new T.BoxGeometry(),material));
  return {panel,pot,thatch:material,bamboo:material,tile:material};
}

test('open thatched-house variant has a real doorway aligned with paving and collision while classic stays solid',()=>{
  const resources=assets(),classic=createBuilding('thatch',10,5,resources),open=createBuilding('thatch-open',10,5,resources);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1),0,3.55);
  for(const model of [classic,open])model.updateMatrixWorld(true);
  for(const x of [-.6,0,.6])for(const y of [.5,1.3,2.1]) {
    ray.ray.origin.set(x,y,4.5);
    assert.ok(ray.intersectObject(classic).length>0,'Classic facade remains closed');
    assert.equal(ray.intersectObject(open).length,0,'Opening must not be a painted door');
  }
  ray.ray.origin.set(1.3,1.3,4.5);
  assert.ok(ray.intersectObject(open).length>0,'Walls beside the doorway remain solid');
  for(const h of houseEntrances) {
    for(const z of [h.depth/2+.5,h.depth/2+.2,h.facade-.35]) {
      const point=housePoint(h,0,z);
      assert.ok(map.canWalk(...point),h.id);
    }
    assert.ok(!map.canWalk(...housePoint(h,h.doorWidth/2+.25,h.facade)),'Cannot enter through the wall');
    assert.ok(!map.canWalk(...h.center),'The rest of the house remains blocked');
  }
  const {floor}=thatchDoorway(10,5);
  for(const [z,y] of [[3.15,.08],[2.8,.16],[2.4,floor]]) {
    ray.ray.origin.set(0,2,z);ray.ray.direction.set(0,-1,0);ray.far=3;
    assert.ok(Math.abs(ray.intersectObject(open)[0].point.y-y)<1e-6,'Walkable height matches the physical stair');
  }
});

test('building factories can be placed independently while sharing imported model geometry',()=>{
  const resources=assets();
  const first=createBuilding('thatch',14,7,resources), second=createBuilding('thatch',14,7,resources);
  const before=new T.Box3().setFromObject(second);
  first.position.set(80,0,-40); first.rotation.y=Math.PI/3;
  assert.ok(new T.Box3().setFromObject(second).equals(before));
  assert.ok(new T.Box3().setFromObject(first).min.x>60);
  assert.equal(first.getObjectByName('bamboo-screen').children[0].geometry,resources.panel.children[0].geometry);
  assert.equal(second.getObjectByName('bamboo-screen').children[0].geometry,resources.panel.children[0].geometry);
  assert.equal(resources.panel.position.length(),0);
  const small=new T.Box3().setFromObject(createBuilding('kitchen',9,5,resources));
  assert.ok(small.max.x-small.min.x<11 && small.max.z-small.min.z<7);
  assert.throws(()=>createBuilding('unknown',14,7,resources),/không hợp lệ/);
});

test('priority OSM footprints become detailed roofed models instead of skeleton boxes',()=>{
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try{
    const resources=assets(),scene=new T.Scene();
    for(const id of ['way/428165577','way/428165576','way/428165579','way/428165592',
      'way/428165595','way/428165581','way/428165583','way/428165585','way/428165587','way/428165591']){
      const feature=map.features.find(f=>f.id===id);
      assert.ok(drawHeritage(feature,scene,resources),id);
      const model=scene.getObjectByName(id),bounds=new T.Box3().setFromObject(model);
      assert.ok(model.children.length>=3,id);
      assert.equal(model.userData.confidence,'estimated',id);
      assert.ok(bounds.max.y>(id.endsWith('576')?5:2.5),id);
      assert.ok(model.getObjectByName(`${id}/tiled-footprint-roof`),id);
      assert.equal(model.getObjectByName(`${id}/tiled-footprint-roof`).material,resources.tile,id);
      if(['581','583','585','587','591'].some(suffix=>id.endsWith(suffix))){
        assert.ok(model.getObjectByName(`${id}/awning-roof`),id);
      }
      if(id==='way/428165577'){
        assert.ok(model.getObjectByName(`${id}/entrance-canopy`),id);
        assert.ok(model.getObjectByName(`${id}/sign`),id);
      }
    }
    assert.ok(scene.getObjectByName('way/428165576/upper-tiled-footprint-roof'));
  }finally{
    if(oldDocument===undefined)delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('landscape replacement removes an unrefined box and keeps the real footprint geometry',()=>{
  const id='way/427764859',feature=map.features.find(f=>f.id===id);
  const scene=new T.Scene(),skeleton=new T.Group(),placeholder=new T.Mesh(
    new T.BoxGeometry(1,3,1),new T.MeshLambertMaterial()
  );
  placeholder.name=id;skeleton.add(placeholder);scene.add(skeleton);
  const groups=new Map();
  const roots=drawLandscapeBuilding(feature,scene,undefined,{skeleton},{
    group(color,geometry){
      if(!groups.has(color))groups.set(color,[]);
      groups.get(color).push(geometry);
    },
    roofHeight:3.4
  });
  assert.equal(roots.length,0);
  assert.equal(skeleton.getObjectByName(id),undefined);
  assert.ok([...groups.values()].flat().length>=2);
  for(const geometries of groups.values()){
    assert.ok(geometries.every(g=>g.attributes.position.count>0));
  }
});

test('footprint model factory validates supported styles and input',()=>{
  assert.deepEqual(footprintBuildingStyles,[
    'reception-hall','memorial-annex','registration-hall','service-house',
    'parking-office','service-kiosk'
  ]);
  const ring=[[0,0],[4,0],[4,3],[0,3],[0,0]];
  assert.throws(()=>createFootprintBuilding('unknown',ring,assets()),/không hợp lệ/);
  assert.throws(()=>createFootprintBuilding('exhibition-court',ring,{}),/không hợp lệ/);
});

test('western parking vehicle families have grounded distinct silhouettes and valid bays',()=>{
  assert.equal(vehicleVariants.filter(v=>v.startsWith('coach-29-')).length,3);
  assert.equal(vehicleVariants.filter(v=>v.startsWith('minibus-9-')).length,2);
  assert.equal(vehicleVariants.filter(v=>v.startsWith('car-')).length,7);
  const silhouettes=new Set();
  for(const variant of vehicleVariants){
    const model=createVehicle(variant),bounds=new T.Box3().setFromObject(model);
    assert.ok(bounds.min.y>=-1e-6,`${variant} grounded`);
    assert.ok(bounds.max.y>(['car-sports','car-racing'].includes(variant)?1.1:1.4)
      &&bounds.max.y<3.6,variant);
    assert.ok(bounds.max.z>vehicleSizes[variant][1]*.49
      &&bounds.max.z-bounds.min.z>vehicleSizes[variant][1]*.98,variant);
    const geometry=model.children.flatMap(mesh=>mesh.isMesh?[...mesh.geometry.attributes.position.array]:[]);
    assert.ok(geometry.every(Number.isFinite),variant);
    silhouettes.add(geometry.join(','));
    assert.equal(vehicleSizes[variant].length,3);
  }
  assert.equal(silhouettes.size,vehicleVariants.length);
  const bay=new T.Box3().setFromObject(createParkingBay(3.2,9.6));
  assert.ok(bay.min.y>=0&&bay.max.y<.06&&bay.max.z-bay.min.z>=9.59);
  assert.throws(()=>createVehicle('rocket'));
  assert.throws(()=>createParkingBay(0,5));
});

test('western parking uses the OSM polygon, planted margins and solid parked vehicles',()=>{
  const polygon=map.features.find(f=>f.id===westParkingSite.id).points[0];
  for(const vehicle of westParkingSite.parked){
    const feature=map.features.find(f=>f.id===vehicle.id),[width,depth,height]=vehicleSizes[vehicle.variant];
    assert.ok(feature&&feature.kind==='barrier'&&height>1,vehicle.id);
    const c=Math.cos(vehicle.yaw),s=Math.sin(vehicle.yaw);
    for(const [x,z] of [[-width/2,-depth/2],[-width/2,depth/2],[width/2,depth/2],[width/2,-depth/2]]){
      assert.ok(inside([vehicle.center[0]+x*c+z*s,vehicle.center[1]-x*s+z*c],polygon),vehicle.id);
    }
    assert.equal(map.canWalk(...vehicle.center),false);
  }
  for(const lawn of westParkingSite.lawns){
    const feature=map.features.find(f=>f.id===lawn.id);
    assert.equal(feature.kind,'garden');
    assert.ok(feature.points[0].slice(0,-1).every(p=>inside(p,polygon)),lawn.id);
  }
  const place=readPlaces(map).find(p=>p.id===westParkingSite.id);
  assert.equal(place.name,'Bãi gửi xe phía tây');
  assert.ok(map.canWalk(...place.eye));
  assert.match(place.note,/điểm khởi đầu/);
  assert.doesNotMatch(place.note,/hướng dẫn thực địa|OSM|góc cua|khoảng cách tối thiểu|29 chỗ/);
  const scene=new T.Scene(),stages=drawVillageStages(scene,map,assets());
  stages.next();
  for(const vehicle of westParkingSite.parked){
    assert.ok(scene.getObjectByName(vehicle.id));
    assert.equal(scene.getObjectByName(`${vehicle.id}/bay`),undefined);
  }
  for(const item of westParkingSite.lawns.concat(westParkingSite.trees))assert.ok(scene.getObjectByName(item.id));
});

test('Lang Sen parking follows the southern footprint, medians and reference viewpoint',()=>{
  const polygon=map.features.find(f=>f.id===langSenParkingSite.id).points[0];
  assert.equal(parkingSites.length,2);
  assert.ok(langSenParkingSite.lawns.length===3&&langSenParkingSite.trees.length>=10);
  assert.ok(map.canWalk(...langSenParkingSite.eye));
  for(const item of langSenParkingSite.lawns){
    assert.ok(map.features.find(f=>f.id===item.id).points[0].slice(0,-1)
      .every(p=>inside(p,polygon)),item.id);
  }
  for(const vehicle of langSenParkingSite.parked){
    const feature=map.features.find(f=>f.id===vehicle.id),[width,depth]=vehicleSizes[vehicle.variant];
    assert.ok(feature&&feature.kind==='barrier',vehicle.id);
    const c=Math.cos(vehicle.yaw),s=Math.sin(vehicle.yaw);
    for(const [x,z] of [[-width/2,-depth/2],[-width/2,depth/2],[width/2,depth/2],[width/2,-depth/2]])
      assert.ok(inside([vehicle.center[0]+x*c+z*s,vehicle.center[1]-x*s+z*c],polygon),vehicle.id);
  }
  const place=readPlaces(map).find(place=>place.id===langSenParkingSite.placeId);
  assert.equal(place.name,'Bãi xe Làng Sen');
  assert.match(place.note,/dải cây xanh/);
  assert.match(place.note,/phục dựng minh họa/);
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}
  })})};
  try{
    const scene=new T.Scene();drawVillage(scene,map,assets());
    for(const item of langSenParkingSite.lawns.concat(langSenParkingSite.trees,langSenParkingSite.parked))
      assert.ok(scene.getObjectByName(item.id),item.id);
  }finally{
    if(oldDocument===undefined)delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('all place notes tell visitors at least three short sentences without implementation details',()=>{
  const places=readPlaces(map);
  for(const place of places){
    assert.ok(place.note.match(/[.!?](?:\s|$)/g)?.length>=3,place.id);
    assert.doesNotMatch(place.note,/VR360|StarGlobal|OpenStreetMap|OSM|node\d+|scene_|footprint|model riêng|mặt bằng theo|nhận diện theo|một số cảnh và lối đi/i,place.id);
  }
});

test('well is a sunken bowl, and the same footprint cuts the ground and blocks walking',()=>{
  const feature=map.features.find(f=>f.id===wellSite.id);
  const ground=new T.Mesh(createGroundGeometry(map,[feature.points[0]]),new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(new T.Vector3(wellSite.center[0],10,wellSite.center[1]),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(ground).length,0);
  ray.ray.origin.x+=wellSite.radius+1;
  assert.ok(ray.intersectObject(ground).length>0);
  assert.equal(map.canWalk(...wellSite.center),false);
  assert.ok(map.canWalk(...wellSite.eye));
  const bounds=new T.Box3().setFromObject(createVillageWell(wellSite.radius));
  assert.ok(bounds.min.y< -3 && bounds.max.y<.1);
  assert.match(readPlaces(map).find(p=>p.id===wellSite.id).note,/ký ức thời niên thiếu/);
});

test('excavated ground preserves the registered north-up map UVs',()=>{
  const hole=map.features.find(f=>f.id===wellSite.id).points[0];
  const g=createGroundGeometry(map,[hole]), position=g.attributes.position, uv=g.attributes.uv;
  for (let i=0;i<position.count;i++) {
    assert.ok(Math.abs(uv.getX(i)-(position.getX(i)-map.left)/(map.right-map.left))<1e-6);
    assert.ok(Math.abs(uv.getY(i)-(map.bottom-position.getZ(i))/(map.bottom-map.top))<1e-6);
  }
});

test('fountain pond is excavated, walk-blocked and has a visible animated surface and spray',()=>{
  const feature=map.features.find(f=>f.id===fountainSite.pond);
  assert.equal(feature.excavation,true);
  const ground=new T.Mesh(createGroundGeometry(map,map.features.filter(f=>f.excavation).map(f=>f.points[0])),
    new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(new T.Vector3(...[fountainSite.center[0],10,fountainSite.center[1]]),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(ground).length,0);
  assert.equal(map.canWalk(...fountainSite.center),false);
  assert.ok(map.canWalk(...fountainSite.eye));
  const garden=createFountainGarden(17.5,18);
  assert.ok(new T.Box3().setFromObject(garden).min.y<-.9);
  const water=garden.getObjectByName('water'), jets=garden.getObjectByName('jets');
  assert.ok(water && jets.isPoints);
  assert.equal(jets.material.uniforms.uFountainTime,wind);
  assert.ok(jets.geometry.getAttribute('phase').count>300);
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',
    fragmentShader:'#include <common>\n#include <color_fragment>'};
  water.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uFountainTime,wind);
  assert.match(shader.vertexShader,/uFountainTime/);
  assert.throws(()=>createFountainGarden(0,18),/không hợp lệ/);
});

test('lush fountain planting is dense, reproducible and leaves the ornamental basins clear',()=>{
  const garden=createFountainGarden(17.5,18,{planting:'lush'});
  const leaves=garden.getObjectByName('lotus-leaves'), flowers=garden.getObjectByName('lotus-flowers');
  const leafCount=leaves.children.reduce((sum,m)=>sum+m.geometry.attributes.position.count/30,0);
  const centres=flowers.children.find(m=>m.material.color.getHexString()==='e3bd5a');
  assert.ok(leafCount>=600 && centres.geometry.attributes.position.count/60>=180);
  const same=createFountainGarden(17.5,18,{planting:'lush'});
  const different=createFountainGarden(17.5,18,{planting:'lush',seed:714});
  assert.deepEqual(leaves.children[0].geometry.attributes.position.array,
    same.getObjectByName('lotus-leaves').children[0].geometry.attributes.position.array);
  assert.notDeepEqual(leaves.children[0].geometry.attributes.position.array,
    different.getObjectByName('lotus-leaves').children[0].geometry.attributes.position.array);
  const outer=8.75*.78, inner=outer*.26;
  for (const mesh of leaves.children) {
    const p=mesh.geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      const x=Math.abs(p.getX(i)), z=Math.abs(p.getZ(i)), t=(Math.max(x,z)-inner)/(outer-inner);
      assert.ok(x<8.75-.25 && z<9-.25);
      assert.ok(Math.hypot(x,z)>inner);
      if (t>=0 && t<=1) assert.ok(Math.min(x,z)>outer*.32*Math.sin(Math.PI*t));
    }
  }
});

test('detailed lotus has curved layered petals, buds, seedpods and veined cupped leaves',()=>{
  for (const stage of ['open','bud','seedpod']) {
    const flower=createLotus(stage), bounds=new T.Box3().setFromObject(flower);
    assert.ok(bounds.min.y>=-1e-6 && bounds.max.y>.65 && bounds.max.y<1,stage);
    flower.traverse(part=>{
      if (part.isMesh) assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
    });
  }
  const petals=createLotus().getObjectByName('petals');
  assert.ok(petals.geometry.attributes.position.count>2000);
  assert.equal(petals.geometry.attributes.color.count,petals.geometry.attributes.position.count);
  const petalBounds=new T.Box3().setFromObject(petals);
  assert.ok(petalBounds.max.x-petalBounds.min.x>.45 && petalBounds.max.y-petalBounds.min.y>.1);
  const leaf=createLotusLeaf(), blade=leaf.getObjectByName('leaf');
  const bounds=new T.Box3().setFromObject(leaf);
  assert.ok(bounds.min.y>=0 && bounds.max.y-bounds.min.y>.04);
  assert.ok(leaf.children.length>1 && blade.geometry.attributes.position.count>300);
  assert.throws(()=>createLotus('unknown'),/không hợp lệ/);
});

test('detailed fountain lotus stays dense and clear of stone basins with bounded draw calls',()=>{
  const patch=createFountainGarden(17.5,18,{planting:'lotus-v2'}).getObjectByName('lotus-v2');
  const leaf=patch.getObjectByName('leaf/leaf');
  assert.ok(leaf.count>=600);
  assert.ok(patch.children.length<=14 && patch.children.every(mesh=>mesh.isInstancedMesh));
  const blooms=['open','bud','seedpod'].map(stage=>patch.children.find(mesh=>mesh.name.startsWith(`${stage}/`)));
  assert.ok(blooms.every(Boolean) && blooms.reduce((n,mesh)=>n+mesh.count,0)>=180);
  const same=createFountainGarden(17.5,18,{planting:'lotus-v2'}).getObjectByName('lotus-v2');
  const other=createFountainGarden(17.5,18,{planting:'lotus-v2',seed:714}).getObjectByName('lotus-v2');
  assert.deepEqual(leaf.instanceMatrix.array,same.getObjectByName('leaf/leaf').instanceMatrix.array);
  assert.notDeepEqual(leaf.instanceMatrix.array,other.getObjectByName('leaf/leaf').instanceMatrix.array);
  const matrix=new T.Matrix4(), vertex=new T.Vector3(), outer=8.75*.78, inner=outer*.26;
  for (const mesh of patch.children) {
    const positions=mesh.geometry.attributes.position;
    for (let instance=0;instance<mesh.count;instance++) {
      mesh.getMatrixAt(instance,matrix);
      for (let i=0;i<positions.count;i++) {
        vertex.fromBufferAttribute(positions,i).applyMatrix4(matrix);
        const x=Math.abs(vertex.x),z=Math.abs(vertex.z),t=(Math.max(x,z)-inner)/(outer-inner);
        assert.ok(x<8.75-.25 && z<9-.25 && Math.hypot(x,z)>inner);
        if (t>=0 && t<=1) assert.ok(Math.min(x,z)>outer*.32*Math.sin(Math.PI*t));
      }
    }
  }
});

test('entrance furniture renders, collides off the path and preserves a 2.8m walk to the gate',()=>{
  const oldDocument=globalThis.document, labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);},
    beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const scene=new T.Scene();
    drawVillage(scene,map,assets());
    for (const prop of entranceGarden.props) {
      const model=scene.getObjectByName(prop.id);
      assert.ok(model,prop.id);
      assert.equal(map.canWalk(...prop.center),false,prop.id);
      const local=new T.Box3().setFromObject(createEntranceProp(prop.kind,prop.label));
      const [width,depth]=entrancePropSizes[prop.kind];
      assert.ok(local.min.y>=-1e-6 && local.max.y>.8,prop.id);
      assert.ok(local.max.x-local.min.x<=width+1e-5 && local.max.z-local.min.z<=depth+1e-5,prop.id);
      if (prop.label) for (const line of prop.label.split('\n')) assert.ok(labels.includes(line),line);
    }
    assert.ok(scene.getObjectByName('walkway-paving').getObjectByName('ivory'));
    for (const tree of entranceGarden.trees) assert.ok(scene.getObjectByName(tree.id),tree.id);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
  const ids=new Set([...entranceGarden.props,...entranceGarden.trees].map(item=>item.id));
  for (const id of ids) {
    const ring=map.features.find(f=>f.id===id).points[0];
    const obstacles=map.features.filter(f=>['building','water','barrier'].includes(f.kind)&&f.id!==id);
    for (const [i,a] of ring.slice(1).entries()) {
      const b=ring[i];
      for (let t=0;t<=1;t+=.1) {
        const p=[a[0]*t+b[0]*(1-t),a[1]*t+b[1]*(1-t)];
        assert.ok(!obstacles.some(f=>inside(p,f.points[0])),id);
      }
    }
  }
  const paths=map.features.filter(f=>f.kind==='road');
  const treeMap={...map,features:paths,canWalk:(x,z)=>!map.features.some(f=>
    ['building','water'].includes(f.kind)&&inside([x,z],f.points[0]))};
  const mappedTrees=map.features.filter(f=>f.kind==='tree').map(f=>f.points)
    .concat(fountainSite.trees.map(tree=>tree.position),gardenPlants.map(plant=>plant.position));
  assert.equal(selectCanopy(treeMap,entranceGarden.trees.map(t=>[...unproject(t.position),t.height]),mappedTrees).length,
    entranceGarden.trees.length);
  const propCorners=entranceGarden.props.flatMap(prop=>map.features.find(f=>f.id===prop.id).points[0])
    .map(point=>[...unproject(point),1]);
  assert.equal(selectCanopy({...treeMap,canWalk:()=>true},propCorners,[]).length,propCorners.length);
  for (let i=1;i<entranceGarden.path.length;i++) {
    const [x,z]=entranceGarden.path[i-1], [a,b]=entranceGarden.path[i];
    const dx=a-x,dz=b-z,length=Math.hypot(dx,dz);
    for (let d=0;d<=length;d+=.2) for (let side=-1.4;side<=1.4;side+=.2) {
      assert.ok(map.canWalk(x+dx*d/length+dz*side/length,z+dz*d/length-dx*side/length),`${i}/${d}/${side}`);
    }
  }
  assert.ok(map.canWalk(...centerSite.gate.eye));
  const [x,z]=entranceGarden.path[0];
  const path=createPavedPath(entranceGarden.path.map(([a,b])=>[a-x,b-z]));
  assert.ok(new T.Box3().setFromObject(path).max.y<.06);
  assert.throws(()=>createPavedPath([[0,0],[0,0]]),/quá ngắn/);
});

test('ivory paving is brighter, closely grouted and staggered while classic paving remains available',()=>{
  const points=[[0,0],[0,6]], classic=createPavedPath(points,3.6),ivory=createPavedPath(points,3.6,{style:'ivory'});
  function surfaces(root) {
    let grout=0,tiles=0,luminance=0;
    root.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const p=mesh.geometry.attributes.position,index=mesh.geometry.index;
      for(let i=0;i<(index?.count??p.count);i+=3){
        const vertices=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,index?index.getX(i+j):i+j));
        const [a,b,c]=vertices,area=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a)).length()/2;
        if(a.y<.045)grout+=area;
        else{
          tiles+=area;const color=mesh.material.color;luminance+=area*(color.r*.2126+color.g*.7152+color.b*.0722);
        }
      }
    });
    return {coverage:tiles/grout,luminance:luminance/tiles};
  }
  const before=surfaces(classic),after=surfaces(ivory);
  assert.ok(after.luminance>.8&&after.luminance>before.luminance+.25);
  assert.ok(after.coverage>.98&&after.coverage<1);
  ivory.updateMatrixWorld(true);
  const height=(x,z)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0)).intersectObject(ivory)[0].point.y;
  assert.ok(height(-.9,.3)<.045&&height(-.9,.9)>.045);
  assert.ok(height(-1.35,.3)>.045&&height(-1.35,.9)<.045);
  const bent=[[0,0],[0,4],[2,8]];
  assert.deepEqual(new T.Box3().setFromObject(createPavedPath(bent,3.6,{style:'ivory'})),
    new T.Box3().setFromObject(createPavedPath(bent,3.6)));
  const garden=createFountainGarden(12,10,{planting:'lotus-v2',paving:'ivory'});
  assert.equal(garden.children.filter(child=>child.name==='ivory-paving').length,4);
  assert.throws(()=>createPavedPath(points,3,{style:'unknown'}),/không hợp lệ/);
  assert.throws(()=>createFountainGarden(12,10,{paving:'unknown'}),/không hợp lệ/);
});

test('species tree factories render at varied heights and their reused placements avoid paths and obstacles',()=>{
  for (const species of gardenTreeSpecies) {
    for (const height of [4,11]) {
      const tree=createGardenTree(species,height);
      const bounds=new T.Box3().setFromObject(tree);
      assert.ok(Math.abs(bounds.min.y)<1e-6 && Math.abs(bounds.max.y-height)<1e-6,species);
      assert.ok(bounds.max.x-bounds.min.x>height*.4,species);
    }
  }
  assert.throws(()=>createGardenTree('unknown'),/không hợp lệ/);
  assert.throws(()=>createGardenTree('bang',NaN),/không hợp lệ/);
  const ids=new Set(fountainSite.trees.map(t=>t.id));
  const obstacles=map.features.filter(f=>['building','water','barrier'].includes(f.kind)&&!ids.has(f.id));
  const plantingMap={...map,canWalk:(x,z)=>!obstacles.some(f=>inside([x,z],f.points[0]))};
  const candidates=fountainSite.trees.map(t=>[...unproject(t.position),t.height]);
  assert.equal(selectCanopy(plantingMap,candidates,gardenPlants.map(p=>[...p.position,p.height])).length,candidates.length);
  const radii=fountainSite.trees.map(t=>Math.hypot(t.position[0]-fountainSite.center[0],t.position[1]-fountainSite.center[1]));
  assert.ok(Math.max(...radii)-Math.min(...radii)>15);
  const heights=fountainSite.trees.map(t=>t.height);
  assert.ok(Math.max(...heights)-Math.min(...heights)>6);
  for (const tree of fountainSite.trees) {
    assert.equal(map.canWalk(...tree.position),false,tree.id);
    const footprint=map.features.find(f=>f.id===tree.id).points[0];
    for (const corner of footprint) {
      assert.ok(!obstacles.some(f=>inside(corner,f.points[0])),tree.id);
    }
  }
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const scene=new T.Scene();
    drawVillage(scene,map,assets());
    for (const tree of fountainSite.trees) {
      const model=scene.getObjectByName(tree.id);
      assert.ok(model,tree.id);
      assert.ok(Math.abs(new T.Box3().setFromObject(model).max.y-tree.height)<1e-5,tree.id);
    }
    const first=fountainSite.trees[0], reused=fountainSite.trees.find((t,i)=>i>0&&t.species===first.species&&t.seed===first.seed);
    assert.equal(scene.getObjectByName(first.id).children[0].geometry,scene.getObjectByName(reused.id).children[0].geometry);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('pond factories retain islands and keep lotus geometry inside a non-origin shoreline',()=>{
  const rings=[
    [[22,32],[38,32],[38,48],[22,48],[22,32]],
    [[28,38],[32,38],[32,42],[28,42],[28,38]]
  ];
  const pond=createPond(rings,{lotus:true});
  const ray=new T.Raycaster(new T.Vector3(30,10,40),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(pond,true).length,0);
  let vertices=0;
  pond.traverse(object=>{
    if (!object.isMesh) return;
    const p=object.geometry.attributes.position;
    vertices+=p.count;
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), z=p.getZ(i);
      assert.ok(x>=22-1e-5 && x<=38+1e-5 && z>=32-1e-5 && z<=48+1e-5);
      assert.ok(!(x>28+1e-5 && x<32-1e-5 && z>38+1e-5 && z<42-1e-5));
    }
  });
  assert.ok(vertices>100);
  const detailed=createPond(rings,{lotus:true,lotusStyle:'detailed'}), matrix=new T.Matrix4(), vertex=new T.Vector3();
  const patch=detailed.getObjectByName('lotus-v2');
  assert.ok(patch && patch.children.some(mesh=>mesh.name.startsWith('open/')));
  for (const mesh of patch.children) for (let instance=0;instance<mesh.count;instance++) {
    mesh.getMatrixAt(instance,matrix);
    const p=mesh.geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      vertex.fromBufferAttribute(p,i).applyMatrix4(matrix);
      assert.ok(vertex.x>=22 && vertex.x<=38 && vertex.z>=32 && vertex.z<=48);
      assert.ok(!(vertex.x>28 && vertex.x<32 && vertex.z>38 && vertex.z<42));
    }
  }
});

test('lotus meadow densely fills both node57 ponds with raised leaves and flowers within a bounded render budget',()=>{
  for(const id of lotusSite.ponds){
    const pond=createPond(map.features.find(f=>f.id===id).points,{lotus:true,lotusStyle:'meadow'});
    const patch=pond.getObjectByName('lotus-meadow');
    const count=name=>patch.children.find(p=>p.name===name)?.count||0;
    assert.ok(count('leaf/leaf')+count('raised-leaf/leaf')>=1000,id);
    assert.ok(count('open/petals')+count('bud/stem')+count('seedpod/stem')>=200,id);
    assert.ok(count('raised-leaf/leaf')>count('leaf/leaf'));
    let triangles=0;
    pond.traverse(p=>{if(p.isMesh)triangles+=(p.geometry.index?.count??p.geometry.attributes.position.count)/3*(p.count??1);});
    assert.ok(triangles<1_000_000&&patch.children.length<=16);
  }
  const rings=[
    [[22,32],[44,32],[44,55],[36,55],[36,46],[22,46],[22,32]],
    [[27,36],[31,36],[31,40],[27,40],[27,36]]
  ];
  const pond=createPond(rings,{lotus:true,lotusStyle:'meadow'}),patch=pond.getObjectByName('lotus-meadow');
  const matrix=new T.Matrix4(),point=new T.Vector3();
  for(const mesh of patch.children)for(let instance=0;instance<mesh.count;instance++){
    mesh.getMatrixAt(instance,matrix);
    const positions=mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(matrix);
      assert.ok(inside([point.x,point.z],rings[0])&&!inside([point.x,point.z],rings[1]));
      assert.ok(Number.isFinite(point.y)&&point.y>=0);
    }
  }
});

test('village fences and signs are grounded, reproducible and keep their collision footprints',()=>{
  const oldDocument=globalThis.document,labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(text){labels.push(text);},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}
  })})};
  try{
    for(const style of ['woven','hedge']){
      const fence=createVillageFence(9.4,style,61),same=createVillageFence(9.4,style,61);
      const bounds=new T.Box3().setFromObject(fence);
      assert.ok(bounds.min.y>=-1e-6&&bounds.max.y>1.05&&bounds.max.y<1.7,style);
      assert.ok(bounds.max.x-bounds.min.x<=9.6&&bounds.max.z-bounds.min.z<=villageFenceDepth[style],style);
      assert.deepEqual(fence.children[0].geometry.attributes.position.array,
        same.children[0].geometry.attributes.position.array);
      assert.equal(fence.userData.confidence,'estimated');
    }
    for(const sign of sacGarden.signs){
      const model=createVillageSign(sign.kind,sign.label),bounds=new T.Box3().setFromObject(model);
      const [width,depth]=villageSignSizes[sign.kind];
      assert.ok(bounds.min.y>=-1e-6&&bounds.max.y>1.2);
      assert.ok(bounds.max.x-bounds.min.x<=width+.4&&bounds.max.z-bounds.min.z<=depth+.2);
      assert.equal(model.userData.confidence,'estimated');
      for(const line of sign.label.split('\n'))assert.ok(labels.includes(line),line);
    }
    const scene=new T.Scene();
    drawVillage(scene,map,assets());
    for(const item of neighborhoodGardens.flatMap(garden=>garden.fences.concat(garden.signs,garden.trees))){
      assert.ok(scene.getObjectByName(item.id),item.id);
    }
    assert.throws(()=>createVillageFence(1,'brick'));
    assert.throws(()=>createVillageSign('unknown','Biển'));
  }finally{
    if(oldDocument===undefined)delete globalThis.document;
    else globalThis.document=oldDocument;
  }
  for(const item of neighborhoodGardens.flatMap(garden=>garden.fences.concat(garden.signs,garden.trees))){
    const feature=map.features.find(f=>f.id===item.id);
    assert.ok(feature,item.id);
    assert.equal(map.canWalk(...(item.center??item.position)),false,item.id);
  }
});

test('pond railing, litter bin and living grass render through reusable factories within their footprints',()=>{
  const oldDocument=globalThis.document,labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);}})})};
  try{
    const rail=createPondRail(13.4),bin=createLitterBin(),lawn=createPondLawn(7,9,57);
    const fenceBox=new T.Box3().setFromObject(rail),binBox=new T.Box3().setFromObject(bin);
    assert.ok(fenceBox.max.x-fenceBox.min.x<=13.58+1e-5&&fenceBox.max.z-fenceBox.min.z<=pondRailDepth);
    assert.ok(fenceBox.max.y>1&&fenceBox.min.y>=0);
    assert.ok(binBox.max.x-binBox.min.x<=litterBinSize[0]&&binBox.max.z-binBox.min.z<=litterBinSize[1]);
    assert.ok(binBox.max.y>1&&labels.includes('VỆ SINH'));
    const grass=lawn.getObjectByName('grass-blades'),same=createPondLawn(7,9,57).getObjectByName('grass-blades');
    assert.ok(grass.isInstancedMesh&&grass.count>=7*9*12);
    assert.deepEqual(grass.instanceMatrix.array,same.instanceMatrix.array);
    const bounds=new T.Box3().setFromObject(lawn);
    assert.ok(bounds.min.y>=0&&bounds.max.y<.25&&bounds.max.x<=3.5&&bounds.max.z<=4.5);
    for(const model of [rail,bin,lawn])model.traverse(p=>{
      if(p.isMesh)assert.ok(p.geometry.attributes.position.array.every(Number.isFinite));
    });
    assert.throws(()=>createPondRail(0),/không hợp lệ/);
    assert.throws(()=>createPondLawn(NaN,3),/không hợp lệ/);
  }finally{
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
});

test('node57 landscape preserves the geotagged approach, roads, pond outlines and separate photo pin',()=>{
  const capture=JSON.parse(readFileSync(new URL('../assets/panoramas.json',import.meta.url))).nodes.find(n=>n.id==='node57');
  const stop=readPlaces(map).find(p=>p.id===lotusSite.id),camera=project(capture.position);
  assert.ok(Math.hypot(...camera.map((n,i)=>n-stop.eye[i]))<.05);
  assert.ok(map.canWalk(...stop.eye)&&stop.tour360.endsWith('#node57'));
  const roads=map.features.filter(f=>f.kind==='road');
  const ids=new Set([...lotusSite.trees,...lotusSite.props].map(o=>o.id));
  for(const id of ids){
    const f=map.features.find(f=>f.id===id);
    assert.ok(f);
    for(const other of map.features.filter(o=>o.id!==id&&['water','building','barrier'].includes(o.kind))){
      assert.ok(!f.points[0].some(p=>inside(p,other.points[0]))&&!other.points[0].some(p=>inside(p,f.points[0])),`${id} / ${other.id}`);
    }
    for(const p of f.points[0])for(const road of roads)for(let i=1;i<road.points.length;i++){
      assert.ok(distanceToRing(p,[road.points[i-1],road.points[i]])>=roadWidth(road.highway)/2,`${id} / ${road.id}`);
    }
  }
  for(const lawn of lotusSite.lawns)for(let x=-lawn.width/2;x<=lawn.width/2;x+=.5)for(let z=-lawn.depth/2;z<=lawn.depth/2;z+=.5){
    const c=Math.cos(lawn.yaw),s=Math.sin(lawn.yaw),p=[lawn.center[0]+x*c+z*s,lawn.center[1]-x*s+z*c];
    assert.ok(!map.features.some(f=>['water','building'].includes(f.kind)&&inside(p,f.points[0])),lawn.id);
    for(const road of roads)for(let i=1;i<road.points.length;i++){
      assert.ok(distanceToRing(p,[road.points[i-1],road.points[i]])>=roadWidth(road.highway)/2,lawn.id);
    }
  }
  const a=[-128.0839,-16.1566],b=[-173.233,-27.6653],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  for(let t=0;t<=1;t+=.02)for(const side of [-1.4,0,1.4]){
    assert.ok(map.canWalk(a[0]+dx*t-dz/length*side,a[1]+dz*t+dx/length*side));
  }
});

test('memorial-complex modules: new variants keep old styles, gate opens in the middle', () => {
  const oldDocument=globalThis.document, labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const resources=assets();
    for (const style of ['memorial','memorial-v2','baiduong','trungbay','thatch','kitchen']) {
      assert.ok(new T.Box3().setFromObject(createBuilding(style,20,12,resources)).max.y>4,style);
    }
    const v2=new T.Box3().setFromObject(createBuilding('memorial-v2',21,14,resources));
    assert.ok(v2.max.y>new T.Box3().setFromObject(createBuilding('memorial',21,14,resources)).max.y);
    const gate=createGate(resources), box=new T.Box3().setFromObject(gate);
    assert.ok(box.max.x-box.min.x>24 && box.max.y>7);
    assert.ok(gate.getObjectByName('gate-roof') && gate.getObjectByName('side-roof'));
    assert.ok(Math.min(...gateBlocks.map(([x,,w])=>Math.abs(x)-w/2))>1.9);
    createFlowerBed(); createBonsai(resources);
    const bed=createFlowerBed(), flag=bed.getObjectByName('flag'), size=new T.Box3().setFromObject(flag).getSize(new T.Vector3());
    assert.ok(Math.abs(size.y/size.x-2/3)<1e-6 && bed.getObjectByName('sign').rotation.x===-1);
    for (const text of ['KHÔNG CÓ GÌ QUÝ HƠN','LÀNG SEN QUÊ BÁC','NHÀ TƯỞNG NIỆM','NHÀ TRƯNG BÀY']) assert.ok(labels.includes(text),text);
    assert.throws(()=>createGate({}),/Thiếu/);
    assert.throws(()=>createBonsai({}),/Thiếu/);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('refined memorial factories render detailed variants with three physically open gate passages',()=>{
  const oldDocument=globalThis.document, labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);},
    beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const factories=[
      [()=>createMemorialGate(),7,8],[()=>createMemorialFence(12),1.7,1.9],
      [()=>createGardenBorder(8),.4,.6],[()=>createCourtPlanter(),2.4,2.7],
      [()=>createCourtPlanter('lotus'),1.8,2.1],[()=>createCourtLamp(),4,4.3],
      [()=>createMemorialFlowerBed(),10.9,11.1],[()=>createBanyanV2(),14,18]
    ];
    for (const [build,minHeight,maxHeight] of factories) {
      const model=build(), bounds=new T.Box3().setFromObject(model);
      assert.ok(model.isGroup && bounds.min.y>=-1e-6);
      assert.ok(bounds.max.y>minHeight && bounds.max.y<maxHeight);
      let meshes=0;
      model.traverse(part=>{
        if (!part.isMesh) return;
        meshes++;
        assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
      });
      assert.ok(meshes<30);
    }
    const gate=createMemorialGate(); gate.updateMatrixWorld(true);
    for (const x of [-5,-4.5,-4, -.9,0,.9,4,4.5,5]) {
      const ray=new T.Raycaster(new T.Vector3(x,1.4,6),new T.Vector3(0,0,-1),0,10);
      assert.equal(ray.intersectObject(gate,true).length,0,`gate passage ${x}`);
    }
    for (const x of [-6.4,-2.6,2.6,6.4]) {
      const ray=new T.Raycaster(new T.Vector3(x,1.4,6),new T.Vector3(0,0,-1),0,10);
      assert.ok(ray.intersectObject(gate,true).length>0,`gate pillar ${x}`);
    }
    assert.ok(labels.includes('KHÔNG CÓ GÌ QUÝ HƠN ĐỘC LẬP, TỰ DO'));
    assert.ok(labels.includes('Phỏng dựng'));
    assert.equal(createMemorialFlowerBed().getObjectByName('flag').isMesh,true);
    const first=createBanyanV2(),same=createBanyanV2(),other=createBanyanV2(177);
    const trunk=model=>model.children.find(part=>part.material.color.getHexString()==='7c735e').geometry.attributes.position.array;
    assert.deepEqual(trunk(first),trunk(same));
    assert.notDeepEqual(trunk(first),trunk(other));
    assert.ok(new T.Box3().setFromObject(first).getSize(new T.Vector3()).x>16);
    assert.ok(new T.Box3().setFromObject(createBanyan()).max.y>10);
    assert.throws(()=>createMemorialFence(NaN),/không hợp lệ/);
    assert.throws(()=>createCourtPlanter('unknown'),/không hợp lệ/);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('courtyard details render hollow incense bowl, three risers, lanterns and species planters',()=>{
  for (const [kind,minHeight,maxHeight] of [['incense',2.2,2.4],['steps',1.8,2],['lamp',4.7,4.9]]) {
    const root=createCourtyardDetail(kind),bounds=new T.Box3().setFromObject(root);
    assert.ok(bounds.min.y>=-1e-6&&bounds.max.y>minHeight&&bounds.max.y<maxHeight,kind);
    let meshes=0;
    root.traverse(mesh=>{
      if(!mesh.isMesh)return;meshes++;
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    });
    assert.ok(meshes<18);
  }
  for(const species of ['dai','tung','giay']){
    const root=createCourtyardDetail('planter',{species,height:3.4,seed:71});
    const bounds=new T.Box3().setFromObject(root);
    assert.ok(Math.abs(bounds.max.y-4.23)<1e-5&&bounds.min.y>=-1e-6,species);
    assert.ok(root.getObjectByName('potted-tree'));
  }
  const steps=createCourtyardDetail('steps'),incense=createCourtyardDetail('incense');
  steps.updateMatrixWorld(true);incense.updateMatrixWorld(true);
  const top=(root,x,z)=>new T.Raycaster(new T.Vector3(x,5,z),new T.Vector3(0,-1,0)).intersectObject(root,true)[0].point.y;
  for(const [z,y] of [[-.45,.7],[0,.7*2/3],[.45,.7/3]])assert.ok(Math.abs(top(steps,0,z)-y)<1e-6);
  assert.ok(top(incense,.6,0)<top(incense,.87,0)-.2,'bowl is recessed below its rim');
  assert.ok(incense.getObjectByName('incense-sticks'));
  assert.throws(()=>createCourtyardDetail('unknown'),/không hợp lệ/);
  assert.throws(()=>createCourtyardDetail('planter',{species:'unknown'}),/không hợp lệ/);
});

test('new courtyard furnishings remain inside the enclosure and clear of all other solid footprints',()=>{
  for(const detail of memorialGarden.details){
    const f=map.features.find(f=>f.id===detail.id);
    assert.ok(f&&!map.canWalk(...detail.center),detail.id);
    const others=map.features.filter(other=>other.id!==detail.id&&['building','water','barrier'].includes(other.kind));
    for(let i=1;i<f.points[0].length;i++){
      const a=f.points[0][i-1],b=f.points[0][i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(let d=0;d<=length;d+=.15){
        const p=[a[0]+(b[0]-a[0])*d/length,a[1]+(b[1]-a[1])*d/length];
        assert.ok(!others.some(other=>inside(p,other.points[0])),detail.id);
        const x=p[0]+18.75,z=p[1]+67,t=x*-.555+z*.832,s=x*.832+z*.555;
        assert.ok(t>-46&&t<90&&Math.abs(s)<33,detail.id);
      }
    }
  }
  assert.ok(map.canWalk(...onAxis(21)),'Bái đường approach remains walkable');
  for (const s of [-1.4,0,1.4]) for(let t=10;t<=35;t+=.25)assert.ok(map.canWalk(...onAxis(t,s)));
});

test('courtyard banyan has a square decorated bed, broad branched canopy and reusable instanced leaves',()=>{
  const oldDocument=globalThis.document,labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);}})})};
  try{
    const tree=createCourtyardBanyan(),same=createCourtyardBanyan(),other=createCourtyardBanyan(18,63);
    const bed=new T.Box3().setFromObject(tree.getObjectByName('square-bed'));
    assert.ok(Math.abs(bed.max.x-bed.min.x-18)<1e-5&&Math.abs(bed.max.z-bed.min.z-18)<1e-5);
    assert.ok(bed.min.y>=-1e-6&&bed.max.y>1.5&&bed.max.y<2);
    const bounds=new T.Box3().setFromObject(tree);
    assert.ok(bounds.max.y>14&&bounds.max.y<20&&bounds.max.x-bounds.min.x>20);
    const leaves=tree.getObjectByName('banyan-leaves');
    assert.ok(leaves.isInstancedMesh&&leaves.count>3000);
    assert.deepEqual(leaves.instanceMatrix.array,same.getObjectByName('banyan-leaves').instanceMatrix.array);
    assert.notDeepEqual(leaves.instanceMatrix.array,other.getObjectByName('banyan-leaves').instanceMatrix.array);
    let meshes=0;
    tree.traverse(part=>{
      if(!part.isMesh)return;
      meshes++;assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
    });
    assert.ok(meshes<26);
    assert.ok(labels.includes('CÂY ĐA · SÂN CHÍNH'));
    assert.throws(()=>createCourtyardBanyan(0),/không hợp lệ/);
    assert.throws(()=>createCourtyardBanyan(18,NaN),/không hợp lệ/);
  }finally{
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
});

test('courtyard banyan replaces only its placeholder and blocks the square bed without blocking the approach',()=>{
  const footprint=map.features.find(f=>f.id===courtyardBanyan.id),bed=map.features.find(f=>f.id===courtyardBanyan.bedId);
  assert.ok(footprint&&footprint.points[0].every(p=>inside(p,bed.points[0])));
  assert.equal(map.canWalk(...courtyardBanyan.center),false);
  for(const point of [onAxis(55,4),onAxis(65,-6)])assert.equal(map.canWalk(...point),false);
  assert.ok(map.canWalk(...centerSite.flowerBed.eye));
  assert.equal(selectCanopy(map,[[...unproject(onAxis(56,3)),8]],[]).length,0);
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},
    beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try{
    const scene=new T.Scene();drawVillage(scene,map,assets());scene.updateMatrixWorld(true);
    const model=scene.getObjectByName(courtyardBanyan.id);
    assert.ok(model&&scene.getObjectByName('model/cay-da'));
    assert.equal(scene.getObjectByName('model/court-tree/0'),undefined);
    const vertex=new T.Vector3();
    model.getObjectByName(`${courtyardBanyan.id}/square-bed`).traverse(part=>{
      if(!part.isMesh)return;
      const positions=part.geometry.attributes.position;
      for(let i=0;i<positions.count;i++){
        vertex.fromBufferAttribute(positions,i).applyMatrix4(part.matrixWorld);
        assert.ok(inside([vertex.x,vertex.z],bed.points[0]),'square bed stays within its OSM garden');
      }
    });
  }finally{
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  }
});

test('memorial enclosure retains access, clear courtyard routes and uncovered OSM garden beds',()=>{
  const newIds=new Set([courtyardBanyan,...memorialGarden.fences,...memorialGarden.planters,...memorialGarden.props,...memorialGarden.trees,...memorialGarden.details]
    .map(item=>item.id));
  const obstacles=map.features.filter(f=>['building','water'].includes(f.kind));
  const roads=map.features.filter(f=>f.kind==='road');
  for (const id of newIds) {
    const feature=map.features.find(f=>f.id===id);
    assert.ok(feature,id);
    const ring=feature.points[0];
    for (let i=1;i<ring.length;i++) {
      const a=ring[i-1],b=ring[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for (let d=0;d<=length;d+=.3) {
        const p=[a[0]+(b[0]-a[0])*d/length,a[1]+(b[1]-a[1])*d/length];
        assert.ok(!obstacles.some(f=>inside(p,f.points[0])),id);
        assert.equal(selectCanopy({...map,features:roads,canWalk:()=>true},[[...unproject(p),1]],[]).length,1,id);
      }
    }
  }
  for (const opening of memorialGarden.openings) {
    const c=Math.cos(opening.yaw),s=Math.sin(opening.yaw);
    for (let forward=-2;forward<=2;forward+=.25) for (let sideways=-1.4;sideways<=1.4;sideways+=.2) {
      assert.ok(map.canWalk(opening.center[0]+c*forward+s*sideways,
        opening.center[1]-s*forward+c*sideways),'perimeter opening');
    }
  }
  for (const side of [-12.35,11.1]) for (let t=35.5;t<=71;t+=.25) for (let offset=-1.4;offset<=1.4;offset+=.2) {
    assert.ok(map.canWalk(...onAxis(t,side+offset)),`courtyard path ${t}/${side}/${offset}`);
  }
  for (const side of [-4.5,0,4.5]) for (let t=87;t<=94;t+=.2) {
    assert.ok(map.canWalk(...onAxis(t,side)),`gate approach ${t}/${side}`);
  }
  assert.equal(map.canWalk(...stadiumSite.banyan),false);
  assert.ok(map.canWalk(stadiumSite.banyan[0],stadiumSite.banyan[1]+6));
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},
    beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const scene=new T.Scene(); drawVillage(scene,map,assets()); scene.updateMatrixWorld(true);
    for (const id of newIds) assert.ok(scene.getObjectByName(id),id);
    const groundFeatures=map.features.filter(f=>['building','garden','water'].includes(f.kind));
    const vertex=new T.Vector3();
    scene.getObjectByName('walkway-paving').traverse(part=>{
      if (!part.isMesh) return;
      const position=part.geometry.attributes.position;
      for (let i=0;i<position.count;i+=3) {
        vertex.set(0,0,0);
        for(let j=0;j<3;j++)vertex.add(new T.Vector3().fromBufferAttribute(position,i+j));
        vertex.multiplyScalar(1/3).applyMatrix4(part.matrixWorld);
        assert.ok(!groundFeatures.some(f=>{
          const rings=f.blocking??f.points;
          return inside([vertex.x,vertex.z],rings[0])&&!rings.slice(1).some(r=>inside([vertex.x,vertex.z],r));
        }),part.name);
      }
    });
    const a=scene.getObjectByName(memorialGarden.planters[0].id),b=scene.getObjectByName(memorialGarden.planters[1].id);
    assert.equal(a.children[0].geometry,b.children[0].geometry);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('Làng Sen cluster: VR360-placed houses render on their own footprints, clear of each other and the eye points', () => {
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try {
    const resources=assets(), scene=new T.Scene();
    for (const style of ['ngoi-tre','nha-go','loren','lao','den']) {
      assert.ok(new T.Box3().setFromObject(createBuilding(style,10,5,resources)).max.y>3,style);
      assert.throws(()=>createBuilding(style,10,5),/Thiếu/);
    }
    for (const h of villageHouses) {
      const f=map.features.find(f=>f.id===h.id);
      assert.ok(drawHeritage(f,scene,resources),h.id);
      assert.ok(!map.canWalk(...h.center) && map.canWalk(...h.eye),h.id);
    }
    for(const [id,expected] of [
      [sacHouse.id,sacHouse.yaw],
      ['model/nha-ong-danh-khai',Math.atan2(3.62,7.94)],
      ['model/nha-ong-hoang-my',Math.atan2(4.37,8.17)]
    ]){
      const house=villageHouses.find(item=>item.id===id)||sacHouse;
      assert.ok(Math.abs(house.yaw-expected)<1e-9,id);
      assert.ok(house.yaw>.35&&house.yaw<1.1,`${id} follows the aerial diagonal`);
    }
    for(const [house,garden] of [
      [sacHouse,sacGarden],
      [villageHouses.find(item=>item.id==='model/nha-ong-danh-khai'),neighborhoodGardens[1]],
      [villageHouses.find(item=>item.id==='model/nha-ong-hoang-my'),neighborhoodGardens[2]]
    ]){
      assert.ok(garden.fences.filter(fence=>!fence.id.includes('approach'))
        .every(fence=>Math.abs(fence.yaw-house.yaw)<1e-9
        ||Math.abs(Math.abs(fence.yaw-house.yaw)-Math.PI/2)<.15));
    }
    assert.ok(drawHeritage(map.features.find(f=>f.id==='way/428165593'),scene,resources));
    const boxes=villageHouses.map(h=>new T.Box3().setFromObject(scene.getObjectByName(h.id)));
    boxes.forEach((a,i)=>boxes.slice(i+1).forEach((b,j)=>assert.ok(!a.intersectsBox(b),`${villageHouses[i].id} / ${villageHouses[i+j+1].id}`)));
    assert.ok(!map.canWalk(...stadiumSite.banyan) && new T.Box3().setFromObject(createBanyan()).max.y>10);
    const pitch=new T.Box3().setFromObject(createPitch(56,34)).getSize(new T.Vector3());
    assert.ok(Math.abs(pitch.x-56)<.2 && pitch.y<3);
    const jet=createFountain(5,false), basin=createFountain(5);
    assert.ok(basin.children.length>jet.children.length);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('kiosk modules render on the mapped shops, with distinct signs and a clear destination',()=>{
  const oldDocument=globalThis.document, labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);}})})};
  try {
    const resources=assets(), scene=new T.Scene();
    for (const shop of shopSites) {
      const f=map.features.find(f=>f.id===shop.id);
      const placement=shopPlacement(f);
      assert.ok(placement.width>placement.depth);
      assert.ok(Number.isFinite(placement.yaw));
      assert.ok(drawHeritage(f,scene,resources));
      assert.ok(scene.getObjectByName(`${shop.id}/kiosk-roof`));
      assert.ok(labels.includes(shop.label));
    }
    const stop=readPlaces(map).find(p=>p.id==='way/428165589');
    assert.equal(map.canWalk(...stop.anchor),false);
    assert.ok(map.canWalk(...stop.eye));
    assert.throws(()=>createKiosk(7,5,'shop',{}),/Thiếu/);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('Vietnamese flag star: centred, tip radius = 1/5 flag length, one tip straight up',()=>{
  const points=starPoints(384,256,768/5), tips=points.filter((_,i)=>i%2===0);
  for (const [x,y] of tips) assert.ok(Math.abs(Math.hypot(x-384,y-256)-153.6)<1e-9);
  assert.ok(Math.abs(points[0][0]-384)<1e-9 && points[0][1]<256);
  const inner=Math.hypot(points[1][0]-384,points[1][1]-256)/153.6;
  assert.ok(Math.abs(inner-.381966)<1e-5);
});

test('VR360 opener reuses one tab and always sends a new hash so the tour jumps',()=>{
  const tab={closed:false,location:{href:''},focus(){}}, calls=[];
  const open=tourOpener((url,name)=>{calls.push([url,name]);return tab;});
  const base='https://vr360.com.vn/projects/ditich-langkimlien-vr360/';
  open(base+'#node60'); open(base+'#node60'); open(base+'#node9');
  assert.deepEqual(calls,[[base+'#node60','vivu-vr360']]);
  assert.equal(tab.location.href,base+'#node9,vivu2');
  tab.closed=true; open(base+'#node47');
  assert.equal(calls.length,2);
});