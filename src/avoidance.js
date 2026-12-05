// Timed avoidance for actors that follow pre-built routes. An actor only ever
// moves into a pose that is clear of every other actor's current pose, so the
// clearance invariant holds frame by frame. Timers (wait/hold) keep decisions
// stable instead of re-deciding every frame, which is what caused stutter.
export const avoidanceTiming=Object.freeze({wait:3,hold:3,evade:5});

export const footprintReach=p=>p.radius??Math.hypot(p.width,p.depth)/2;

const halfSize=p=>p.radius!=null?[p.radius,p.radius]:[p.width/2,p.depth/2];
const axes=p=>{
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return [[c,-s],[s,c]];
};

export function footprintsOverlap(a,b,clearance=0) {
  if (
    Number.isFinite(a?.top) && Number.isFinite(b?.bottom) && a.top <= b.bottom
    || Number.isFinite(b?.top) && Number.isFinite(a?.bottom) && b.top <= a.bottom
  ) return false;
  // Per-axis clearance grows the separating box up to √2·clearance at its corners.
  const dx=b.x-a.x,dz=b.z-a.z,reach=footprintReach(a)+footprintReach(b)+clearance*Math.SQRT2;
  if(dx*dx+dz*dz>=reach*reach)return false;
  if(a.radius!=null&&b.radius!=null)return dx*dx+dz*dz<(a.radius+b.radius+clearance)**2;
  const [aw,ad]=halfSize(a),[bw,bd]=halfSize(b),[ax,az]=axes(a),[bx,bz]=axes(b);
  return [ax,az,bx,bz].every(n=>{
    const ar=aw*Math.abs(n[0]*ax[0]+n[1]*ax[1])+ad*Math.abs(n[0]*az[0]+n[1]*az[1]);
    const br=bw*Math.abs(n[0]*bx[0]+n[1]*bx[1])+bd*Math.abs(n[0]*bz[0]+n[1]*bz[1]);
    return Math.abs(dx*n[0]+dz*n[1])<ar+br+clearance;
  });
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

/**
 * agents: {id, rank, speed, progress, pose(progress,lane), forward(progress,meters), ghost?(progress)}
 * obstacles: fixed footprints that actors treat as standing people/objects.
 */
export function createAvoidance(agents,{
  obstacles=[],clearance=0,canStand=()=>true,evadeOptions=[[avoidanceTiming.evade,0]],passLanes=[],
  sections=[],sweep=12,accel=1.5,brake=3,margin=.5,evadeSpeed=1.5,laneSpeed=.8,overtakeLook=6,
  wait=avoidanceTiming.wait,hold=avoidanceTiming.hold
}={}) {
  const gap=typeof clearance==='function'?clearance:()=>clearance;
  const system={};
  agents.forEach((agent,order)=>Object.assign(agent,{
    order,system,lane:agent.lane??0,laneTarget:0,v:agent.speed,mode:'go',timer:0,lastBlocker:null,stuck:0,
    follow:0,blocked:0,moved:0,evade:null,current:agent.pose(agent.progress,agent.lane??0)
  }));
  const fixed=obstacles.map(pose=>({fixed:true,current:pose}));
  let externalObstacles=()=>[];
  let externalFixed=[];
  const ordered=[...agents].sort((a,b)=>b.rank-a.rank||a.order-b.order);
  // Linked systems (e.g. vehicles and pedestrians) see each other's actors as moving actors.
  const neighbors=new Map();
  const outranks=(a,b)=>!b.fixed&&(b.system!==system?!neighbors.get(b.system).yields
    :a.rank>b.rank||(a.rank===b.rank&&a.order<b.order));
  const pairGap=(agent,other)=>other.fixed?gap(agent,agent)
    :other.system!==system?neighbors.get(other.system).clearance:gap(agent,other);
  const ghost=agent=>agent.ghost?.(agent.progress)??false;
  const everyone=[...agents,...fixed];

  // Actors that already overlap (e.g. after a large dt) may only separate.
  function blocks(agent,pose,other) {
    if(other===agent||(!other.fixed&&ghost(other)))return false;
    const c=pairGap(agent,other);
    if(!footprintsOverlap(pose,other.current,c))return false;
    return !(footprintsOverlap(agent.current,other.current,c)
      &&distance(pose,other.current)>distance(agent.current,other.current)+1e-9);
  }
  function blocker(agent,pose) {
    for(const other of everyone)if(blocks(agent,pose,other))return other;
    for(const other of externalFixed)if(blocks(agent,pose,other))return other;
    if(!grid) {
      for(const neighbor of neighbors.values())
        for(const other of neighbor.agents)if(blocks(agent,pose,other))return other;
      return null;
    }
    const r=footprintReach(pose)+grid.reach;
    for(let i=Math.floor((pose.x-r)/cell);i<=Math.floor((pose.x+r)/cell);i++)
      for(let j=Math.floor((pose.z-r)/cell);j<=Math.floor((pose.z+r)/cell);j++)
        for(const other of grid.cells.get(`${i},${j}`)??[])if(blocks(agent,pose,other))return other;
    return null;
  }
  // Linked actors stand still while this system steps, so they are bucketed once per step.
  const cell=8;
  let grid=null;
  function indexNeighbors() {
    if(!neighbors.size)return null;
    const cells=new Map();
    let reach=0;
    for(const {agents:others,clearance:between} of neighbors.values())
      for(const other of others) {
        reach=Math.max(reach,footprintReach(other.current)+between*Math.SQRT2);
        const key=`${Math.floor(other.current.x/cell)},${Math.floor(other.current.z/cell)}`;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(other);
      }
    return {cells,reach};
  }
  function meet(other,{clearance:between=0,yields=false}={}) {
    if(other.system===system)return;
    neighbors.set(other.system,{agents:other.agents,clearance:between,yields});
  }
  const standable=(agent,pose,lane)=>lane===0||canStand(agent,pose);
  // Single-lane sections ({from,to} progress, may wrap) hold one actor at a time.
  const within=(section,progress)=>section.from<=section.to
    ?progress>=section.from&&progress<section.to
    :progress>=section.from||progress<section.to;
  const gateClosed=(agent,progress)=>sections.some(section=>within(section,progress)
    &&!within(section,agent.progress)
    &&agents.some(other=>other!==agent&&!ghost(other)&&within(section,other.progress)));
  let frame=0;
  function tryMove(agent,progress,lane) {
    const pose=agent.pose(progress,lane),step=distance(pose,agent.current);
    // A lane offset swings far around sharp route vertices; slide back towards the lane instead.
    if(lane!==0&&step>(Math.max(agent.speed,evadeSpeed)+laneSpeed)*frame*1.25+.01)return false;
    if(gateClosed(agent,progress)||!standable(agent,pose,lane)||blocker(agent,pose))return false;
    const samples=Math.max(1,Math.ceil(step/.2));
    for(let sample=1;sample<samples;sample++){
      const ratio=sample/samples;
      const intermediate={
        ...pose,
        x:agent.current.x+(pose.x-agent.current.x)*ratio,
        y:(agent.current.y??0)+((pose.y??0)-(agent.current.y??0))*ratio,
        z:agent.current.z+(pose.z-agent.current.z)*ratio
      };
      if(Number.isFinite(agent.current.bottom)&&Number.isFinite(pose.bottom))
        intermediate.bottom=agent.current.bottom+(pose.bottom-agent.current.bottom)*ratio;
      if(Number.isFinite(agent.current.top)&&Number.isFinite(pose.top))
        intermediate.top=agent.current.top+(pose.top-agent.current.top)*ratio;
      if(blocker(agent,intermediate))return false;
    }
    agent.moved+=step;
    Object.assign(agent,{progress,lane,current:pose});
    return true;
  }
  function relation(agent,other) {
    if(other.fixed)return 'fixed';
    const a=agent.current.yaw,b=other.current.yaw;
    return Math.cos(a-b)>.5?'same':'cross';
  }
  // The yielding actor needs a spot off the path the other actor is about to use.
  function inSweep(pose,other) {
    if(other.fixed)return footprintsOverlap(pose,other.current,0);
    for(let d=0;d<=sweep;d+=1) {
      const ahead=other.pose(other.forward(other.progress,d),other.laneTarget);
      if(footprintsOverlap(pose,ahead,pairGap(other,other)))return true;
    }
    return false;
  }
  // Accept an evasion only if the whole track to it is free and has no sharp swing.
  function evasionTrack(agent,retreat,lane) {
    const count=Math.max(4,Math.ceil(Math.hypot(retreat,lane-agent.lane)/.4));
    const at=s=>({s,l:agent.lane+(lane-agent.lane)*s,progress:agent.forward(agent.progress,-retreat*s)});
    // The real first step is tiny; it must be allowed too, not just the coarse samples.
    const first=at(Math.min(1/count,evadeSpeed*frame/Math.max(.5,Math.hypot(retreat,lane-agent.lane))));
    if(first.s>0&&(gateClosed(agent,first.progress)||blocker(agent,agent.pose(first.progress,first.l))))return null;
    let previous=agent.current,length=0;
    for(let k=1;k<=count;k++) {
      const {l,progress}=at(k/count);
      const pose=agent.pose(progress,l),step=distance(pose,previous);
      if(step>.4*2.5+.1||gateClosed(agent,progress)||!standable(agent,pose,l)||blocker(agent,pose))return null;
      length+=step;previous=pose;
    }
    return {pose:previous,length};
  }
  function startEvade(agent,other,replanned=false) {
    // After a long standoff any clear retreat beats waiting, even inside the other's sweep.
    const strict=agent.blocked<=2*wait;
    for(const [retreat,lane] of evadeOptions) {
      const track=evasionTrack(agent,retreat,lane);
      if(!track||(strict&&inSweep(track.pose,other)))continue;
      agent.evade={from:agent.progress,retreat,lane0:agent.lane,lane1:lane,s:0,
        length:Math.max(.5,track.length),other,replanned};
      Object.assign(agent,{mode:'evade',v:0,laneTarget:0,blocked:0,follow:0});
      return true;
    }
    return false;
  }
  // First actor met (or true for unstandable ground) along the route between two distances.
  function scan(agent,from,to,lane,ground=false) {
    for(let d=from;;d=Math.min(to,d+1)) {
      const pose=agent.pose(agent.forward(agent.progress,d),lane);
      if(ground&&!standable(agent,pose,lane))return true;
      const other=blocker(agent,pose);
      if(other||d>=to)return other;
    }
  }
  function tryPass(agent) {
    for(const lane of passLanes) {
      if(lane===agent.lane)continue;
      const look=agent.v*agent.v/(2*brake)+margin+overtakeLook+2*footprintReach(agent.current);
      if(!scan(agent,0,look,lane,true)) {
        agent.laneTarget=lane;agent.follow=0;
        return true;
      }
    }
    return false;
  }
  function conflict(agent,other,dt) {
    agent.v=0;
    const kind=relation(agent,other);
    if(kind==='fixed'){
      if(agent.laneTarget===0&&tryPass(agent))return;
      Object.assign(agent,{mode:'wait',timer:wait,laneTarget:0});
      return;
    }
    if(kind==='same'){
      const repeat=agent.lastBlocker===other,mutual=other.lastBlocker===agent;
      agent.lastBlocker=other;
      agent.stuck=repeat?agent.stuck+1:0;
      if(agent.follow>=wait&&tryPass(agent))return;
      const along=(other.current.x-agent.current.x)*Math.sin(agent.current.yaw)
        +(other.current.z-agent.current.z)*Math.cos(agent.current.yaw);
      const behind=along>1e-6||(Math.abs(along)<=1e-6&&!outranks(agent,other));
      // The actor behind backs off first; if it cannot, the other one does on a later strike.
      if(repeat&&mutual&&(behind||agent.stuck>=2)&&startEvade(agent,other))return;
      Object.assign(agent,{mode:'wait',timer:wait,follow:wait});
      return;
    }
    agent.blocked+=dt;
    agent.lastBlocker=other;
    // While the other actor is already yielding, waiting is enough; escalating makes both back off.
    const yielding=['evade','hold','merge'].includes(other.mode);
    if(!yielding&&(!outranks(agent,other)||agent.blocked>2*wait)&&startEvade(agent,other))return;
    // The standoff clock includes the wait itself, so priority eventually yields too.
    agent.blocked+=wait;
    Object.assign(agent,{mode:'wait',timer:wait});
  }
  function go(agent,dt) {
    if(agent.laneTarget!==0&&!scan(agent,0,agent.v*agent.v/(2*brake)+margin+overtakeLook
      +footprintReach(agent.current),0))agent.laneTarget=0;
    const delta=agent.laneTarget-agent.lane;
    const lane=agent.lane+Math.sign(delta)*Math.min(Math.abs(delta),laneSpeed*dt);
    const brakeDistance=agent.v*agent.v/(2*brake)+margin;
    const probeProgress=agent.forward(agent.progress,agent.v*dt+brakeDistance);
    const probe=agent.pose(probeProgress,lane);
    const ahead=standable(agent,probe,lane)?blocker(agent,probe):null;
    if(!ahead&&gateClosed(agent,probeProgress)) {
      agent.v=Math.max(0,agent.v-brake*dt);
      if(agent.v===0){Object.assign(agent,{mode:'wait',timer:wait});return;}
    } else if(ahead) {
      const kind=relation(agent,ahead);
      if(kind==='cross'&&!outranks(agent,ahead)&&startEvade(agent,ahead))return;
      if(kind==='fixed'&&agent.laneTarget===0)tryPass(agent);
      agent.v=Math.max(0,agent.v-brake*dt);
      if(kind==='same'){
        agent.follow+=dt;
        if(agent.follow>=wait&&passLanes.length&&agent.laneTarget===0)tryPass(agent);
      }
      if(agent.v===0){
        // Stopped actors may still side-step into the chosen passing lane.
        if(lane!==agent.lane&&tryMove(agent,agent.progress,lane))return;
        conflict(agent,ahead,dt);return;
      }
    } else {
      agent.v=Math.min(agent.speed,agent.v+accel*dt);
      // Trailing a slower actor at a distance also counts towards the overtaking wait.
      const leader=passLanes.length&&agent.laneTarget===0
        ?scan(agent,brakeDistance,brakeDistance+overtakeLook,lane):null;
      if(leader&&!leader.fixed&&relation(agent,leader)==='same'&&leader.v<agent.speed*.8) {
        agent.follow+=dt;
        agent.v=Math.min(agent.v,Math.max(leader.v,.5));
        if(agent.follow>=wait)tryPass(agent);
      } else agent.follow=0;
    }
    const next=agent.forward(agent.progress,agent.v*dt);
    if(tryMove(agent,next,lane)||(lane!==agent.lane&&tryMove(agent,next,agent.lane))
      ||(lane!==agent.lane&&tryMove(agent,agent.progress,lane))) {
      agent.blocked=0;
      if(agent.moved>1e-6)Object.assign(agent,{lastBlocker:null,stuck:0});
      return;
    }
    const other=blocker(agent,agent.pose(next,lane))??blocker(agent,agent.pose(next,agent.lane))
      ??blocker(agent,agent.pose(agent.progress,lane));
    if(other)conflict(agent,other,dt);
    else Object.assign(agent,{v:0,mode:'wait',timer:wait,laneTarget:0});
  }
  function evade(agent,dt) {
    const e=agent.evade,s=Math.min(1,e.s+evadeSpeed*dt/e.length);
    const moved=tryMove(agent,agent.forward(e.from,-e.retreat*s),e.lane0+(e.lane1-e.lane0)*s);
    if(moved)e.s=s;
    if(!moved||s>=1) {
      e.back=e.retreat*e.s;
      // Someone stepped into the retreat right away: re-plan once, otherwise stop yielding and
      // just wait, so the other side does not keep waiting for a retreat that never happens.
      if(!moved&&Math.hypot(e.back,agent.lane-e.lane0)<.5) {
        agent.evade=null;
        if(!e.replanned&&startEvade(agent,e.other,true))return;
        Object.assign(agent,{mode:'wait',timer:wait,v:0,blocked:2*wait});
        return;
      }
      Object.assign(agent,{mode:'hold',timer:hold});
    }
  }
  // Rejoin along the cleared evasion track instead of cutting across obstacles.
  function merge(agent,dt) {
    const e=agent.evade,dl=e.lane0-agent.lane,total=Math.hypot(e.back,dl);
    if(total<1e-6) {
      Object.assign(agent,{mode:'go',evade:null,blocked:0});
      return;
    }
    const f=Math.min(1,evadeSpeed*dt/total),reach=evadeSpeed*dt;
    const options=[
      [e.back*(1-f),agent.lane+dl*f],
      [e.back,agent.lane+Math.sign(dl)*Math.min(Math.abs(dl),reach)],
      [Math.max(0,e.back-reach),agent.lane]
    ];
    for(const [back,lane] of options) {
      if(back===e.back&&lane===agent.lane)continue;
      if(tryMove(agent,agent.forward(e.from,-back),lane)) {
        e.back=back;agent.blocked=0;
        return;
      }
    }
    agent.blocked+=dt;
    if(agent.blocked>2*wait)Object.assign(agent,{mode:'go',evade:null,blocked:0,laneTarget:0});
  }
  function step(dt) {
    frame=dt;
    externalFixed=externalObstacles().filter(Boolean).map(current=>({fixed:true,current}));
    grid=indexNeighbors();
    for(const agent of ordered) {
      agent.moved=0;
      if(ghost(agent)) {
        const progress=agent.forward(agent.progress,agent.speed*dt),pose=agent.pose(progress,0);
        // Leave the spawn/fade zone only into a clear spot.
        if(!agent.ghost(progress)&&blocker(agent,pose)){agent.v=0;continue;}
        Object.assign(agent,{progress,lane:0,laneTarget:0,mode:'go',v:agent.speed,evade:null});
        agent.moved=distance(pose,agent.current);
        agent.current=pose;
        continue;
      }
      if(agent.mode==='wait'||agent.mode==='hold') {
        agent.timer-=dt;
        if(agent.timer>0)continue;
        Object.assign(agent,{mode:agent.mode==='hold'&&agent.evade?'merge':'go',v:0,timer:0});
        continue;
      }
      if(agent.mode==='evade')evade(agent,dt);
      else if(agent.mode==='merge')merge(agent,dt);
      else go(agent,dt);
    }
    grid=null;
  }
  function setExternalObstacles(read) {
    if(typeof read!=='function')throw new TypeError('Nguồn vật cản collision phải là hàm.');
    externalObstacles=read;
  }
  return {agents,system,step,blocker,meet,setExternalObstacles,overlaps:footprintsOverlap};
}

// Both systems check the same clearance; the yielding side backs off or waits in a standoff.
export function linkAvoidance(yielding,priority,clearance=0) {
  yielding.meet(priority,{clearance,yields:true});
  priority.meet(yielding,{clearance,yields:false});
}
