import { villageHouses } from './village-layout.js';
import { transformPoint } from './scene-edits-domain.js';

export function thatchDoorway(width,depth) {
  const doorWidth=Math.min(1.6,(width-.6)/5-.32);
  if(doorWidth<1.2)throw new Error('Nhà cửa mở cần gian giữa rộng ít nhất 1,2 m.');
  return {doorWidth,facade:depth*.22,back:depth*.22-1,floor:.24};
}

export const houseEntrances=villageHouses.filter(h=>h.style==='thatch-open')
  .map(h=>({...h,...thatchDoorway(h.width,h.depth)}));

const owns=(owner,id)=>id===owner||id.startsWith(`${owner}/`);

// Lối vào theo chỉnh sửa Live Editor: nhà ẩn thì bỏ, nhà dời/xoay/co giãn thì cửa, sàn và điểm đứng đi theo.
export function editHouseEntrances(entrances,edits) {
  if(!edits)return entrances;
  const transforms=Object.entries(edits.transforms??{});
  return entrances.filter(h=>!(edits.hidden??[]).some(id=>owns(id,h.id))).map(h=>{
    const t=transforms.find(([id])=>owns(id,h.id))?.[1];
    if(!t)return h;
    const k=t.scale;
    return {...h,center:transformPoint(h.center,t),eye:transformPoint(h.eye,t),yaw:h.yaw+t.yaw*Math.PI/180,
      width:h.width*k,depth:h.depth*k,doorWidth:h.doorWidth*k,facade:h.facade*k,back:h.back*k,floor:h.floor*k};
  });
}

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
