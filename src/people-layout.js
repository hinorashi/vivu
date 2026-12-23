import { makePath, onPath } from './arrival.js';
import { entranceGarden, lotusSite, memorialGarden, onAxis, shopPlacement, shopSites } from './village-layout.js';
import { personVariants, vendorVariants } from './models/people.js';
import { walkwayApproaches } from './walkways.js';
import { houseEntrances, houseHeightAt, housePoint } from './house-access.js';

// Axis stations [t, side] where illustrative tour guides stand with their listeners.
export const guideStations=Object.freeze([[25,3],[77,0]]);

// Original illustrative characters, anchored to mapped paving and existing benches;
// not a record of actual visitors, staffing or crowd density.
export function readPeople(map) {
  const lake=map.features.find(f=>f.id==='way/843368942');
  if(!lake)throw new Error('Thiếu lối đi giữa hai hồ để bố trí khách tham quan.');
  // These four approaches have clipped/blocked sections, not a clear end-to-end centreline.
  const clipped=['pond-junction','memorial-west','memorial-east','memorial-rear'];
  const surrounding=walkwayApproaches.filter(r=>!clipped.includes(r.id.slice('approach/'.length)))
    .map(r=>({id:r.id,points:r.points,count:Math.max(2,Math.min(4,Math.round(makePath(r.points).length/24)))}));
  const routes=[
    {id:'entrance',points:entranceGarden.path,count:8},
    {id:'forecourt',points:[onAxis(12),onAxis(34)],count:5},
    {id:'banyan-west',points:[onAxis(37,-12.35),onAxis(69,-12.35)],count:5},
    {id:'banyan-east',points:[onAxis(37,11.1),onAxis(69,11.1)],count:5},
    {id:'lotus',points:lake.points.slice(3,8),count:8},
    ...surrounding
  ].map(route=>({...route,path:makePath(route.points)}));
  const visitors=personVariants.filter(v=>v!=='security'&&!vendorVariants.includes(v));
  let visitor=0;
  const people=routes.flatMap((route,k)=>Array.from({length:route.count},(_,i)=>({
    id:`people/${route.id}/${i}`,role:'walker',route:route.path,speed:.82+(k%5)*.045,
    variant:visitors[visitor++%visitors.length],
    phase:(i+.3)/route.count,scale:.92+(i%4)*.045,tint:.87+(i%3)*.06
  })));
  for(const [i,[t,s]] of guideStations.entries()) {
    people.push({id:`people/guide/${i}`,role:'guide',center:onAxis(t,s),yaw:Math.atan2(-.555,.832),scale:1,tint:1});
    for(let j=0;j<4;j++)people.push({
      id:`people/listener/${i}/${j}`,role:'walker',variant:visitors[7+i*4+j],center:onAxis(t+3+j%2*1.5,s+(j<2?-1.5:1.5)),
      yaw:Math.atan2(.555,-.832),scale:.94+j*.025,tint:.85+j*.045
    });
  }
  const benches=lotusSite.props.concat(memorialGarden.props,entranceGarden.props).filter(p=>p.kind==='bench');
  for(const [i,bench] of benches.entries()) {
    const slots=i%3===0?[-.43,.43]:[0];
    for(const [j,side] of slots.entries())people.push({
      id:`people/rest/${i}/${j}`,role:'seated',benchId:bench.id,
      variant:['classic','elder-man','elder-woman'][(i+j)%3],
      center:[bench.center[0]+Math.cos(bench.yaw)*side,bench.center[1]-Math.sin(bench.yaw)*side],
      yaw:bench.yaw,scale:1,tint:.87+(i%3)*.06
    });
  }
  for(const [i,[center,target]] of [
    [onAxis(101,3),onAxis(80)],[onAxis(32,-3),onAxis(5)],
    [[-146.5,-26],lotusSite.center],[[-125,88],[-112,72]]
  ].entries())people.push({
    id:`people/photo/${i}`,role:'photographer',center,
    yaw:Math.atan2(target[0]-center[0],target[1]-center[1]),scale:1,tint:.93+i*.02
  });
  for(const [i,route] of [routes[1],routes[3]].entries())people.push({
    id:`people/patrol/${i}`,role:'walker',variant:'security',route:route.path,
    speed:.72,phase:.18+i*.45,scale:1,tint:.96
  });
  for(const [i,entrance] of (map.houseEntrances??houseEntrances).entries()) {
    const route=makePath([entrance.eye,housePoint(entrance,0,entrance.depth/2+1.5),
      housePoint(entrance,0,entrance.facade-.35)]);
    for(let j=0;j<2;j++)people.push({
      id:`people/visit/${entrance.id}/${j}`,role:'walker',variant:visitors[4+i*3+j],
      entrance,route,lane:.25,dwell:8+i*2,speed:.68,phase:.1+j*.5,scale:.98,tint:.94+j*.04
    });
  }
  for(const [i,shop] of shopSites.entries()) {
    const feature=map.features.find(f=>f.id===shop.id);
    if(!feature)throw new Error(`Thiếu quầy hàng ${shop.id} để bố trí nhân viên.`);
    const {center,width,depth,yaw}=shopPlacement(feature);
    const side=(i%2?1:-1)*Math.min(.55,width*.12),forward=depth/2-1.35;
    people.push({
      id:`people/vendor/${i}`,role:'vendor',variant:vendorVariants[i%vendorVariants.length],
      center:[
        center[0]+side*Math.cos(yaw)+forward*Math.sin(yaw),
        center[1]-side*Math.sin(yaw)+forward*Math.cos(yaw)
      ],
      y:.2,yaw,scale:.94+(i%3)*.025,tint:.96
    });
  }
  return people;
}

export function personCycle(person) {
  return person.route?2*(person.route.length/person.speed+1.4)+(person.dwell??0):0;
}

export function personPosition(person,time) {
  if(!person.route)return {x:person.center[0],y:person.y??0,z:person.center[1],yaw:person.yaw,walking:false};
  const path=person.route,travel=path.length/person.speed,turn=1.4,cycle=personCycle(person),lane=person.lane??.38,dwell=person.dwell??0;
  const t=(time+person.phase*cycle)%cycle;
  let distance,offset,arc=0,rotation=0,walking=true;
  if(t<travel) {distance=t*person.speed;offset=lane;}
  else if(t<travel+turn) {
    const a=(t-travel)/turn*Math.PI;
    distance=path.length;offset=lane*Math.cos(a);arc=lane*Math.sin(a);rotation=a;
  } else if(t<travel+turn+dwell) {
    distance=path.length;offset=-lane;rotation=Math.PI;walking=false;
  } else if(t<2*travel+turn+dwell) {
    distance=path.length-(t-travel-turn-dwell)*person.speed;offset=-lane;rotation=Math.PI;
  } else {
    const a=(t-2*travel-turn-dwell)/turn*Math.PI;
    distance=0;offset=-lane*Math.cos(a);arc=-lane*Math.sin(a);rotation=Math.PI+a;
  }
  const p=onPath(path,distance);
  const before=onPath(path,Math.max(0,distance-.6)),after=onPath(path,Math.min(path.length,distance+.6));
  const length=Math.hypot(after.x-before.x,after.z-before.z);
  const dx=(after.x-before.x)/length,dz=(after.z-before.z)/length;
  const x=p.x-dz*offset+dx*arc,z=p.z+dx*offset+dz*arc;
  return {x,y:person.entrance?houseHeightAt(person.entrance,x,z):0,z,
    yaw:Math.atan2(dx,dz)+rotation,walking};
}
