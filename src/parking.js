import * as T from 'three';
import { makePath,onPath } from './arrival.js';
import { createVehicle, vehicleSizes } from './models/vehicles.js';
import { westParkingSite } from './village-layout.js';

export function readWestParkingPath(map) {
  const roads=westParkingSite.traffic.roadIds.map(id=>{
    const road=map.features.find(feature=>feature.id===id);
    if(!road?.points?.length)throw new Error(`Thiếu đường bãi xe ${id}.`);
    return road.points;
  });
  const [access,approach,cross,perimeter]=roads;
  const points=[
    ...access.toReversed(),
    ...approach.toReversed().slice(1,-1),
    ...cross,
    ...perimeter.slice(6),
    ...approach.slice(1),
    access.at(-1)
  ].filter((point,index,all)=>index===0||point.some((value,i)=>value!==all[index-1][i]));
  const curve=new T.CatmullRomCurve3(
    points.slice(0,-1).map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal',.45
  );
  const sampled=curve.getPoints(Math.max(160,points.length*16))
    .map(point=>[point.x,point.z]);
  return makePath(sampled);
}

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

export function createParkingTraffic(scene,map) {
  const path=readWestParkingPath(map);
  const root=new T.Group();
  root.name='west-parking-traffic';
  scene.add(root);
  const fleet=westParkingSite.traffic.vehicles.map(vehicle=>{
    const model=createVehicle(vehicle.variant);
    model.name=vehicle.id;
    root.add(model);
    return {...vehicle,model,distance:path.length*vehicle.phase};
  });
  const parked=westParkingSite.parked.map(vehicle=>({
    id:vehicle.id,variant:vehicle.variant,x:vehicle.center[0],z:vehicle.center[1],yaw:vehicle.yaw
  }));
  const scenery=westParkingSite.lawns.map(lawn=>({
    id:lawn.id,x:lawn.center[0],z:lawn.center[1],yaw:lawn.yaw,width:lawn.width,depth:lawn.depth
  })).concat(westParkingSite.trees.map(tree=>({
    id:tree.id,x:tree.position[0],z:tree.position[1],yaw:0,width:.9,depth:.9
  })));
  const state=(vehicle,distance=vehicle.distance)=>{
    const p=onPath(path,distance);
    return {
      id:vehicle.id,variant:vehicle.variant,
      x:p.x-p.dz*vehicle.lane,
      z:p.z+p.dx*vehicle.lane,
      yaw:Math.atan2(p.dx,p.dz)
    };
  };
  const canOccupy=(candidate,ignored)=>!scenery.some(other=>
    orientedFootprintsOverlap(candidate,other,westParkingSite.traffic.clearance))
    &&!parked.some(other=>
    vehicleFootprintsOverlap(candidate,other,westParkingSite.traffic.clearance))
    &&!fleet.some(other=>other!==ignored&&
      vehicleFootprintsOverlap(candidate,state(other),westParkingSite.traffic.clearance));
  const apply=(vehicle,next)=>{
    vehicle.distance=next;
    const pose=state(vehicle);
    vehicle.model.position.set(pose.x,.045,pose.z);
    vehicle.model.rotation.y=pose.yaw;
    vehicle.model.updateMatrix();
  };
  function update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian hoạt cảnh bãi xe không hợp lệ.');
    if(dt===0)return;
    for(const vehicle of fleet){
      const end=vehicle.distance+dt*vehicle.speed;
      let target=end>path.length?end-path.length:end;
      if(end>path.length&&!canOccupy(state(vehicle,target),vehicle))continue;
      if(!canOccupy(state(vehicle,target),vehicle)){
        let low=vehicle.distance,high=Math.min(end,path.length);
        for(let i=0;i<10;i++){
          const middle=(low+high)/2;
          if(canOccupy(state(vehicle,middle),vehicle))low=middle;
          else high=middle;
        }
        target=low;
      }
      apply(vehicle,target);
    }
  }
  fleet.forEach(vehicle=>{
    if(!canOccupy(state(vehicle),vehicle))throw new Error(`Vị trí khởi đầu xe ${vehicle.id} bị va chạm.`);
    apply(vehicle,vehicle.distance);
  });
  return {root,update};
}
