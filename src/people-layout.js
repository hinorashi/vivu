import { makePath, onPath } from './arrival.js';
import { entranceGarden, lotusSite, memorialGarden, onAxis } from './village-layout.js';
import { personVariants } from './models/people.js';

// Original illustrative characters, anchored to mapped paving and existing benches;
// not a record of actual visitors, staffing or crowd density.
export function readPeople(map) {
  const lake=map.features.find(f=>f.id==='way/843368942');
  if(!lake)throw new Error('Thiếu lối đi giữa hai hồ để bố trí khách tham quan.');
  const routes=[
    {id:'entrance',points:entranceGarden.path,count:8},
    {id:'forecourt',points:[onAxis(12),onAxis(34)],count:5},
    {id:'banyan-west',points:[onAxis(37,-12.35),onAxis(69,-12.35)],count:5},
    {id:'banyan-east',points:[onAxis(37,11.1),onAxis(69,11.1)],count:5},
    {id:'lotus',points:lake.points.slice(3,8),count:8}
  ].map(route=>({...route,path:makePath(route.points)}));
  const visitors=personVariants.filter(v=>v!=='security');
  let visitor=0;
  const people=routes.flatMap((route,k)=>Array.from({length:route.count},(_,i)=>({
    id:`people/${route.id}/${i}`,role:'walker',route:route.path,speed:.82+k*.045,
    variant:visitors[visitor++%visitors.length],
    phase:(i+.3)/route.count,scale:.92+(i%4)*.045,tint:.87+(i%3)*.06
  })));
  for(const [i,[t,s]] of [[25,3],[77,0]].entries()) {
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
    [[-157,-23.5],lotusSite.center],[[-125,88],[-112,72]]
  ].entries())people.push({
    id:`people/photo/${i}`,role:'photographer',center,
    yaw:Math.atan2(target[0]-center[0],target[1]-center[1]),scale:1,tint:.93+i*.02
  });
  for(const [i,route] of [routes[1],routes[3]].entries())people.push({
    id:`people/patrol/${i}`,role:'walker',variant:'security',route:route.path,
    speed:.72,phase:.18+i*.45,scale:1,tint:.96
  });
  return people;
}

export function personPosition(person,time) {
  if(!person.route)return {x:person.center[0],z:person.center[1],yaw:person.yaw,walking:false};
  const path=person.route,travel=path.length/person.speed,turn=1.4,cycle=2*(travel+turn);
  const t=(time+person.phase*cycle)%cycle;
  let distance,offset,arc=0,rotation=0;
  if(t<travel) {distance=t*person.speed;offset=.38;}
  else if(t<travel+turn) {
    const a=(t-travel)/turn*Math.PI;
    distance=path.length;offset=.38*Math.cos(a);arc=.38*Math.sin(a);rotation=a;
  } else if(t<2*travel+turn) {
    distance=path.length-(t-travel-turn)*person.speed;offset=-.38;rotation=Math.PI;
  } else {
    const a=(t-2*travel-turn)/turn*Math.PI;
    distance=0;offset=-.38*Math.cos(a);arc=-.38*Math.sin(a);rotation=Math.PI+a;
  }
  const p=onPath(path,distance);
  const before=onPath(path,Math.max(0,distance-.6)),after=onPath(path,Math.min(path.length,distance+.6));
  const length=Math.hypot(after.x-before.x,after.z-before.z);
  const dx=(after.x-before.x)/length,dz=(after.z-before.z)/length;
  return {x:p.x-dz*offset+dx*arc,z:p.z+dx*offset+dz*arc,
    yaw:Math.atan2(dx,dz)+rotation,walking:true};
}
