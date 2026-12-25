import * as T from 'three';
import { makePath,onPath } from './arrival.js';
import { avoidanceTiming, createAvoidance } from './avoidance.js';
import { createVehicle, vehicleSizes } from './models/vehicles.js';
import { parkingSites, westParkingSite } from './village-layout.js';
import { readRingRectangle } from './scene-edits-domain.js';

export function readParkingPath(map,site=westParkingSite) {
  let points=site.traffic.path;
  if(!points){
    const roads=site.traffic.roadIds.map(id=>{
      const road=map.features.find(feature=>feature.id===id);
      if(!road?.points?.length)throw new Error(`Thiếu đường bãi xe ${id}.`);
      return road.points;
    });
    const [access,approach,cross,perimeter]=roads;
    points=[
      ...access.toReversed(),
      ...approach.toReversed().slice(1,-1),
      ...cross,
      ...perimeter.slice(6),
      ...approach.slice(1),
      access.at(-1)
    ].filter((point,index,all)=>index===0||point.some((value,i)=>value!==all[index-1][i]));
  }
  const curve=new T.CatmullRomCurve3(
    points.slice(0,-1).map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal',.45
  );
  const sampled=curve.getPoints(Math.max(160,points.length*16))
    .map(point=>[point.x,point.z]);
  return makePath(sampled);
}

export const readWestParkingPath=map=>readParkingPath(map,westParkingSite);

export function orientedFootprintsOverlap(a,b,clearance=.35) {
  const [aw,ad]=a.variant?vehicleSizes[a.variant]:[a.width,a.depth];
  const [bw,bd]=b.variant?vehicleSizes[b.variant]:[b.width,b.depth];
  const axes=pose=>{
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
    return [[c,-s],[s,c]];
  };
  const [ax,az]=axes(a),[bx,bz]=axes(b),dx=b.x-a.x,dz=b.z-a.z;
  return [ax,az,bx,bz].every(normal=>{
    const ar=aw/2*Math.abs(normal[0]*ax[0]+normal[1]*ax[1])
      +ad/2*Math.abs(normal[0]*az[0]+normal[1]*az[1]);
    const br=bw/2*Math.abs(normal[0]*bx[0]+normal[1]*bx[1])
      +bd/2*Math.abs(normal[0]*bz[0]+normal[1]*bz[1]);
    return Math.abs(dx*normal[0]+dz*normal[1])<ar+br+clearance;
  });
}

export function vehicleFootprintsOverlap(a,b,clearance=.35) {
  return orientedFootprintsOverlap(a,b,clearance);
}

export function createParkingTraffic(scene,map,site=westParkingSite,assets) {
  const path=readParkingPath(map,site);
  const root=new T.Group();
  root.name=site.traffic.rootName??'west-parking-traffic';
  scene.add(root);
  const fleet=site.traffic.vehicles.map(vehicle=>{
    const model=createVehicle(vehicle.variant,assets);
    model.name=vehicle.id;
    root.add(model);
    const [width,depth]=vehicleSizes[vehicle.variant];
    return {
      ...vehicle,model,distance:path.length*vehicle.phase,laneOffset:0,
      priority:width*depth,yielding:false
    };
  });
  const parked=site.parked.map(vehicle=>{
    const feature=map.features.find(item=>item.id===vehicle.id),rect=feature&&readRingRectangle(feature.points[0]);
    return {
      id:vehicle.id,variant:vehicle.variant,
      x:rect?.center[0]??vehicle.center[0],z:rect?.center[1]??vehicle.center[1],yaw:rect?.yaw??vehicle.yaw
    };
  });
  const scenery=site.lawns.map(lawn=>{
    const feature=map.features.find(item=>item.id===lawn.id),rect=feature&&readRingRectangle(feature.points[0]);
    return {id:lawn.id,x:rect?.center[0]??lawn.center[0],z:rect?.center[1]??lawn.center[1],
      yaw:rect?.yaw??lawn.yaw,width:rect?.width??lawn.width,depth:rect?.depth??lawn.depth};
  }).concat(site.trees.map(tree=>{
    const feature=map.features.find(item=>item.id===tree.id),rect=feature&&readRingRectangle(feature.points[0]);
    return {id:tree.id,x:rect?.center[0]??tree.position[0],z:rect?.center[1]??tree.position[1],
      yaw:0,width:rect?.width??.9,depth:rect?.depth??.9};
  }));
  const wrap=distance=>(distance%path.length+path.length)%path.length;
  const state=(vehicle,distance,laneOffset=0)=>{
    const p=onPath(path,wrap(distance)),[width,depth]=vehicleSizes[vehicle.variant];
    return {
      id:vehicle.id,variant:vehicle.variant,width,depth,
      x:p.x-p.dz*(vehicle.lane+laneOffset),y:.045,
      z:p.z+p.dx*(vehicle.lane+laneOffset),
      yaw:Math.atan2(p.dx,p.dz),bottom:.045,top:2.75
    };
  };
  const clearOfScenery=candidate=>!scenery.some(other=>
    orientedFootprintsOverlap(candidate,other,site.traffic.obstacleClearance))
    &&!parked.some(other=>
    vehicleFootprintsOverlap(candidate,other,site.traffic.obstacleClearance));
  for(const vehicle of fleet){
    vehicle.progress=vehicle.distance;
    vehicle.rank=vehicle.priority;
    vehicle.pose=(distance,lane)=>state(vehicle,distance,lane);
    vehicle.forward=(distance,meters)=>wrap(distance+meters);
  }
  // Prefer yielding spots a full 5 m away; nearer ones are only a fallback.
  const evadeOptions=[0,1.6,3.2,5,8,12,16].flatMap(retreat=>
    [0,2,-2,3.25,-3.25,4.5,-4.5,5.5,-5.5,6.5,-6.5].map(lane=>[retreat,lane]))
    .filter(([retreat,lane])=>retreat||lane)
    .sort((a,b)=>(Math.hypot(...a)<avoidanceTiming.evade)-(Math.hypot(...b)<avoidanceTiming.evade)
      ||Math.hypot(...a)-Math.hypot(...b));
  const avoidance=createAvoidance(fleet,{
    clearance:site.traffic.clearance,
    sections:(site.traffic.singleLane??[]).map(({from,to})=>({from:from*path.length,to:to*path.length})),
    canStand:(vehicle,pose)=>clearOfScenery(pose),
    evadeOptions,sweep:24,accel:1.2,brake:2.5,margin:1,evadeSpeed:2,laneSpeed:.8
  });
  const apply=vehicle=>{
    vehicle.distance=vehicle.progress;
    vehicle.laneOffset=vehicle.lane;
    vehicle.yielding=vehicle.mode==='evade'||vehicle.mode==='hold';
    const pose=vehicle.current;
    vehicle.model.position.set(pose.x,.045,pose.z);
    vehicle.model.rotation.y=pose.yaw;
    vehicle.model.updateMatrix();
    vehicle.model.userData.yielding=vehicle.yielding;
    vehicle.model.userData.trafficMode=vehicle.mode;
  };
  function update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian hoạt cảnh bãi xe không hợp lệ.');
    if(dt===0)return;
    avoidance.step(dt);
    fleet.forEach(apply);
  }
  fleet.forEach(vehicle=>{
    if(!clearOfScenery(vehicle.current)||avoidance.blocker(vehicle,vehicle.current))
      throw new Error(`Vị trí khởi đầu xe ${vehicle.id} bị va chạm.`);
    apply(vehicle);
  });
  return {root,update,fleet,avoidance};
}

export function createAllParkingTraffic(scene,map,assets) {
  const controllers=parkingSites.map(site=>createParkingTraffic(scene,map,site,assets));
  return {
    update(dt){controllers.forEach(controller=>controller.update(dt));},
    avoidances:controllers.map(controller=>controller.avoidance),
    collisionActors:()=>controllers.flatMap(controller=>
      controller.fleet.map(vehicle=>vehicle.current))
  };
}
