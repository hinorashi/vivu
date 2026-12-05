import assert from 'node:assert/strict';
import test from 'node:test';
import { avoidanceTiming, createAvoidance, footprintsOverlap, linkAvoidance } from '../src/avoidance.js';

// Straight north-south track; heading south mirrors the progress.
const walker=(id,{rank=1,speed=1,progress=0,south=false}={})=>({
  id,rank,speed,progress,
  pose:(p,lane)=>({x:south?-lane:lane,z:south?40-p:p,yaw:south?Math.PI:0,radius:.3}),
  forward:(p,m)=>p+m
});

function run(avoidance,seconds,dt,watch) {
  for(let t=0;t<seconds;t+=dt) {
    avoidance.step(dt);
    const [a,b]=avoidance.agents;
    assert.ok(!footprintsOverlap(a.current,b.current),`overlap at ${t.toFixed(2)}s`);
    watch?.(t);
  }
}

test('a follower brakes behind a stalled leader and stays put in 3s waits instead of creeping', () => {
  const leader=walker('leader',{rank:2,speed:0,progress:10}),follower=walker('follower',{progress:0});
  const avoidance=createAvoidance([leader,follower],{clearance:.1});
  let stoppedAt=null,resumedAt=null,last=follower.progress;
  run(avoidance,14,.04,t=>{
    if(stoppedAt==null&&follower.mode==='wait')stoppedAt=t;
    if(stoppedAt!=null&&resumedAt==null&&follower.progress!==last)resumedAt=t;
    last=follower.progress;
  });
  assert.ok(stoppedAt!=null,'follower never waited');
  assert.equal(resumedAt,null,'follower crept towards a stalled leader');
  assert.ok(leader.current.z-follower.current.z<1.5,'follower stopped far behind');
});

test('head-on actors: the lower rank backs off 5m, holds 3s, then both get past', () => {
  const north=walker('north',{rank:2,progress:0}),south=walker('south',{progress:0,south:true});
  const avoidance=createAvoidance([north,south],{clearance:.1,evadeOptions:[[avoidanceTiming.evade,1.2]]});
  let backed=0,from=null,hold=0,longestHold=0;
  run(avoidance,40,.04,()=>{
    if(south.mode==='evade'&&from==null)from=south.evade.from;
    if(from!=null)backed=Math.max(backed,from-south.progress);
    hold=south.mode==='hold'?hold+.04:0;
    longestHold=Math.max(longestHold,hold);
  });
  assert.ok(backed>=avoidanceTiming.evade-1e-6,`backed off only ${backed.toFixed(2)}m`);
  assert.ok(longestHold>=avoidanceTiming.hold-.05,`held only ${longestHold.toFixed(2)}s`);
  assert.equal(north.mode,'go');
  assert.ok(north.current.z>south.current.z+2,'actors did not pass each other');
});

test('a bicycle in another linked system gives way to a pedestrian crossing its road', () => {
  const pedestrian={id:'walker',rank:1,speed:1,progress:-4,
    pose:(p,lane)=>({x:-lane,z:p,yaw:0,radius:.3}),forward:(p,m)=>p+m};
  const bicycle={id:'bicycle',rank:1.2,speed:3,progress:-12,
    pose:(p,lane)=>({x:p,z:lane,yaw:Math.PI/2,width:.6,depth:2}),forward:(p,m)=>p+m};
  const people=createAvoidance([pedestrian],{clearance:.1,evadeOptions:[[avoidanceTiming.evade,0]]});
  const road=createAvoidance([bicycle],{clearance:.3,evadeOptions:[[avoidanceTiming.evade,0]]});
  linkAvoidance(road,people,.4);
  let yielded=false,bicycleAtCrossing=null;
  for(let t=0;t<30;t+=.04) {
    road.step(.04);people.step(.04);
    assert.ok(!footprintsOverlap(pedestrian.current,bicycle.current,.39),`collision at ${t.toFixed(2)}s`);
    yielded||=['wait','evade','hold'].includes(bicycle.mode);
    if(bicycleAtCrossing==null&&pedestrian.current.z>0)bicycleAtCrossing=bicycle.current.x;
  }
  assert.ok(yielded,'bicycle never gave way');
  assert.ok(bicycleAtCrossing<-1,'bicycle took the crossing before the pedestrian');
  assert.ok(pedestrian.current.z>10&&bicycle.current.x>10,'traffic did not clear the crossing');
});

test('route actors treat the external traveler as a collision obstacle', () => {
  const walker = { id:'walker', rank:1, speed:2, progress:0,
    pose:(progress)=>({x:0,y:0,z:progress,yaw:0,radius:.3,bottom:0,top:1.85}),
    forward:(progress,meters)=>progress+meters };
  const avoidance = createAvoidance([walker]);
  avoidance.setExternalObstacles(() => [{
    x:0,y:0,z:3,radius:.3,bottom:0,top:1.85
  }]);
  for(let time=0;time<4;time+=.04) {
    avoidance.step(.04);
    assert.ok(walker.current.z < 2.4, `walker reached traveler at ${time.toFixed(2)}s`);
  }
});