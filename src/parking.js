import * as T from 'three';
import { makePath,onPath } from './arrival.js';
import { createVehicle } from './models/vehicles.js';
import { westParkingSite } from './village-layout.js';

export const westParkingPath=makePath(westParkingSite.traffic.path);

export function createParkingTraffic(scene) {
  const root=new T.Group();
  root.name='west-parking-traffic';
  scene.add(root);
  const fleet=westParkingSite.traffic.vehicles.map(vehicle=>{
    const model=createVehicle(vehicle.variant);
    model.name=vehicle.id;
    root.add(model);
    return {...vehicle,model,distance:westParkingPath.length*vehicle.phase};
  });
  function update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian hoạt cảnh bãi xe không hợp lệ.');
    if(dt===0)return;
    for(const vehicle of fleet){
      vehicle.distance=(vehicle.distance+dt*vehicle.speed)%westParkingPath.length;
      const p=onPath(westParkingPath,vehicle.distance);
      vehicle.model.position.set(p.x,.045,p.z);
      vehicle.model.rotation.y=Math.atan2(p.dx,p.dz);
      vehicle.model.updateMatrix();
    }
  }
  for(const vehicle of fleet){
    const p=onPath(westParkingPath,vehicle.distance);
    vehicle.model.position.set(p.x,.045,p.z);
    vehicle.model.rotation.y=Math.atan2(p.dx,p.dz);
    vehicle.model.updateMatrix();
  }
  return {root,update};
}
