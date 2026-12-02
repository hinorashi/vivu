import * as T from 'three';
import { makePath,onPath } from './arrival.js';
import { createVehicle } from './models/vehicles.js';
import { westParkingSite } from './village-layout.js';

export function readWestParkingPath(map) {
  const road=map.features.find(feature=>feature.id===westParkingSite.traffic.roadId);
  if(!road?.points?.length)throw new Error(`Thiếu đường bãi xe ${westParkingSite.traffic.roadId}.`);
  return makePath(road.points);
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
    return {...vehicle,model,distance:path.length*2*vehicle.phase};
  });
  const move=vehicle=>{
    const reverse=vehicle.distance>path.length;
    const distance=reverse?path.length*2-vehicle.distance:vehicle.distance;
    const p=onPath(path,distance);
    const direction=reverse?-1:1;
    vehicle.model.position.set(
      p.x-p.dz*vehicle.lane*direction,.045,
      p.z+p.dx*vehicle.lane*direction
    );
    vehicle.model.rotation.y=Math.atan2(p.dx*direction,p.dz*direction);
    vehicle.model.updateMatrix();
  };
  function update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian hoạt cảnh bãi xe không hợp lệ.');
    if(dt===0)return;
    for(const vehicle of fleet){
      vehicle.distance=(vehicle.distance+dt*vehicle.speed)%(path.length*2);
      move(vehicle);
    }
  }
  fleet.forEach(move);
  return {root,update};
}
