import { villageHouses } from './village-layout.js';

export function thatchDoorway(width,depth) {
  const doorWidth=Math.min(1.6,(width-.6)/5-.32);
  if(doorWidth<1.2)throw new Error('Nhà cửa mở cần gian giữa rộng ít nhất 1,2 m.');
  return {doorWidth,facade:depth*.22,back:depth*.22-1,floor:.24};
}

export const houseEntrances=villageHouses.filter(h=>h.style==='thatch-open')
  .map(h=>({...h,...thatchDoorway(h.width,h.depth)}));

export function housePoint(h,x,z) {
  const c=Math.cos(h.yaw),s=Math.sin(h.yaw);
  return [h.center[0]+x*c+z*s,h.center[1]-x*s+z*c];
}

export function houseHeightAt(h,x,z) {
  const dx=x-h.center[0],dz=z-h.center[1],c=Math.cos(h.yaw),s=Math.sin(h.yaw);
  const lx=dx*c-dz*s,lz=dx*s+dz*c,edge=h.depth/2+.15;
  if(Math.abs(lx)>h.doorWidth/2||lz<h.back||lz>edge+.64)return 0;
  return lz<=edge?h.floor:lz<=edge+.32?.16:.08;
}
