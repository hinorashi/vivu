import * as T from 'three';
import { makePath,onPath } from './arrival.js';
import { createVehicle, vehicleSizes } from './models/vehicles.js';
import { parkingSites, westParkingSite } from './village-layout.js';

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

export function createParkingTraffic(scene,map,site=westParkingSite) {
  const path=readParkingPath(map,site);
  const root=new T.Group();
  root.name=site.traffic.rootName??'west-parking-traffic';
  scene.add(root);
  const fleet=site.traffic.vehicles.map(vehicle=>{
    const model=createVehicle(vehicle.variant);
    model.name=vehicle.id;
    root.add(model);
    const [width,depth]=vehicleSizes[vehicle.variant];
    return {
      ...vehicle,model,distance:path.length*vehicle.phase,laneOffset:0,
      priority:width*depth,yielding:false
    };
  });
  const parked=site.parked.map(vehicle=>({
    id:vehicle.id,variant:vehicle.variant,x:vehicle.center[0],z:vehicle.center[1],yaw:vehicle.yaw
  }));
  const scenery=site.lawns.map(lawn=>({
    id:lawn.id,x:lawn.center[0],z:lawn.center[1],yaw:lawn.yaw,width:lawn.width,depth:lawn.depth
  })).concat(site.trees.map(tree=>({
    id:tree.id,x:tree.position[0],z:tree.position[1],yaw:0,width:.9,depth:.9
  })));
  const state=(vehicle,distance=vehicle.distance,laneOffset=vehicle.laneOffset)=>{
    const p=onPath(path,distance);
    return {
      id:vehicle.id,variant:vehicle.variant,
      x:p.x-p.dz*(vehicle.lane+laneOffset),
      z:p.z+p.dx*(vehicle.lane+laneOffset),
      yaw:Math.atan2(p.dx,p.dz)
    };
  };
  const canOccupy=(candidate,ignored)=>!scenery.some(other=>
    orientedFootprintsOverlap(candidate,other,site.traffic.obstacleClearance))
    &&!parked.some(other=>
    vehicleFootprintsOverlap(candidate,other,site.traffic.obstacleClearance))
    &&!fleet.some(other=>other!==ignored&&
      vehicleFootprintsOverlap(candidate,state(other),site.traffic.clearance));
  const apply=(vehicle,next,laneOffset=vehicle.laneOffset,yielding=false)=>{
    vehicle.distance=next;
    vehicle.laneOffset=laneOffset;
    vehicle.yielding=yielding;
    const pose=state(vehicle);
    vehicle.model.position.set(pose.x,.045,pose.z);
    vehicle.model.rotation.y=pose.yaw;
    vehicle.model.updateMatrix();
    vehicle.model.userData.yielding=yielding;
  };
  const blockers=(candidate,ignored)=>fleet.filter(other=>other!==ignored
    &&vehicleFootprintsOverlap(candidate,state(other),site.traffic.clearance));
  const yieldVehicle=(vehicle,priorityVehicle)=>{
    for(const offset of [0,2,-2,3.25,-3.25,4.5,-4.5,5.5,-5.5,6.5,-6.5])
      for(const retreat of [.8,.4,1.6,3.2,5,8]){
      const distance=(vehicle.distance-retreat+path.length)%path.length;
      const laneOffset=Math.sign(offset)*Math.max(Math.abs(vehicle.laneOffset),Math.abs(offset));
      const candidate=state(vehicle,distance,laneOffset);
      if(canOccupy(candidate,vehicle)
        &&!vehicleFootprintsOverlap(candidate,state(priorityVehicle),site.traffic.clearance)){
        apply(vehicle,distance,laneOffset,true);
        return true;
      }
    }
    return false;
  };
  const safeTarget=(vehicle,target)=>{
    if(canOccupy(state(vehicle,target),vehicle))return target;
    let low=vehicle.distance,high=Math.min(target,path.length);
    for(let i=0;i<10;i++){
      const middle=(low+high)/2;
      if(canOccupy(state(vehicle,middle),vehicle))low=middle;
      else high=middle;
    }
    return low;
  };
  function update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian hoạt cảnh bãi xe không hợp lệ.');
    if(dt===0)return;
    for(const vehicle of [...fleet].sort((a,b)=>b.priority-a.priority)){
      const end=vehicle.distance+dt*vehicle.speed;
      const target=end>path.length?end-path.length:end;
      const desired=state(vehicle,target);
      const largerBlockers=blockers(desired,vehicle).filter(other=>other.priority>vehicle.priority);
      if(largerBlockers.length){
        if(yieldVehicle(vehicle,largerBlockers[0]))continue;
        vehicle.yielding=true;
        continue;
      }
      for(const smaller of blockers(desired,vehicle).filter(other=>other.priority<vehicle.priority))
        yieldVehicle(smaller,vehicle);
      const safe=safeTarget(vehicle,target);
      const returnOffset=Math.sign(vehicle.laneOffset)*Math.max(0,
        Math.abs(vehicle.laneOffset)-Math.min(.7,dt*.8));
      const appliedOffset=canOccupy(state(vehicle,safe,returnOffset),vehicle)
        ?returnOffset:vehicle.laneOffset;
      if(safe!==vehicle.distance||appliedOffset!==vehicle.laneOffset)
        apply(vehicle,safe,appliedOffset,false);
    }
  }
  fleet.forEach(vehicle=>{
    if(!canOccupy(state(vehicle),vehicle))throw new Error(`Vị trí khởi đầu xe ${vehicle.id} bị va chạm.`);
    apply(vehicle,vehicle.distance);
  });
  return {root,update};
}

export function createAllParkingTraffic(scene,map) {
  const controllers=parkingSites.map(site=>createParkingTraffic(scene,map,site));
  return {update(dt){controllers.forEach(controller=>controller.update(dt));}};
}
