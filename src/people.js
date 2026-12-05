import * as T from 'three';
import { avoidanceTiming, createAvoidance, linkAvoidance } from './avoidance.js';
import { houseHeightAt } from './house-access.js';
import { createImportedPerson, createImportedStaticPerson } from './models/imported-assets.js';
import { createPerson, mergePersonGeometry, posePerson } from './models/people.js';
import { readPeople, personCycle, personPosition } from './people-layout.js';
import { readWalkways } from './walkways.js';

// Bigger steps only come from tests or long pauses: follow the script instead of simulating.
const timeJump=1;
const turnRate=6;
// Gap kept between pedestrians and vehicles (cars, motorbikes, bicycles) where paths cross.
export const pedestrianVehicleClearance=.4;

export function createPeople(scene,map,{traffic=[],assets={}}={}) {
  const people=readPeople(map),walkways=readWalkways(map);
  const clear=(x,z,r)=>[0,1,2,3,4,5,6,7].every(i=>
    walkways.contains(x+r*Math.cos(i*Math.PI/4),z+r*Math.sin(i*Math.PI/4)));
  for(const person of people) {
    if(['seated','vendor'].includes(person.role))continue;
    const duration=personCycle(person);
    for(let t=0;t<=duration;t+=.2) {
      const p=personPosition(person,t);
      if(!clear(p.x,p.z,.36*person.scale))throw new Error(`Lối đứng/đi của ${person.id} vướng vật cản hoặc ra khỏi mặt lát.`);
    }
  }
  const actors=people.filter(person=>person.route).map(person=>{
    const cycle=personCycle(person),radius=.22*person.scale;
    return {
      id:person.id,person,speed:person.speed,rank:person.scale,progress:0,gait:(person.phase??0)*20,
      yaw:personPosition(person,0).yaw,
      pose(time,lane){
        const p=personPosition(person,time);
        const vertical={bottom:p.y,top:p.y+1.85*person.scale};
        if(!lane)return {...p,...vertical,radius};
        const x=p.x-Math.cos(p.yaw)*lane,z=p.z+Math.sin(p.yaw)*lane;
        const y=person.entrance?houseHeightAt(person.entrance,x,z):p.y;
        return {...p,x,z,y,bottom:y,top:y+1.85*person.scale,radius};
      },
      forward:(time,meters)=>((time+meters/person.speed)%cycle+cycle)%cycle
    };
  });
  const standing=people.filter(person=>!person.route).map(person=>{
    const p=personPosition(person,0);
    return {x:p.x,y:p.y,z:p.z,yaw:p.yaw,bottom:p.y,top:p.y+1.85*person.scale,
      radius:.3*person.scale};
  });
  const avoidance=createAvoidance(actors,{
    obstacles:standing,clearance:.04,
    canStand:(actor,pose)=>clear(pose.x,pose.z,.36*actor.person.scale),
    passLanes:[.75,-.75],
    evadeOptions:[[avoidanceTiming.evade,0],[4.5,.9],[4.5,-.9],[3,1.2],[3,-1.2],[0,1.2],[0,-1.2],[2,0],[1,0]],
    sweep:6,accel:1.2,brake:2.5,margin:.3,evadeSpeed:.6,laneSpeed:.5,overtakeLook:2
  });
  // Vehicles give way to pedestrians with the same wait/back-off rules.
  traffic.forEach(vehicles=>linkAvoidance(vehicles,avoidance,pedestrianVehicleClearance));
  const motion=new Map(actors.map(actor=>[actor.person,actor]));
  const root=new T.Group();root.name='people';scene.add(root);
  const imported= (assets.people??[]).flatMap(asset=>{
    const person=people.find(candidate=>candidate.id===asset.id);
    if(!person)return [];
    const actor=asset.static
      ? createImportedStaticPerson(asset.scene,asset.height)
      : createImportedPerson(asset.scene,asset.animations,asset.height);
    actor.root.name=`${person.id}/imported`;
    root.add(actor.root);
    return [{asset,person,actor}];
  });
  for(const {actor} of imported)actor.setLocomotion('idle');
  const importedSpecs=new Set(imported.map(entry=>entry.person));
  const transform=new T.Object3D(),world=new T.Matrix4(),color=new T.Color();
  const groups=new Map();
  for(const person of people) {
    if(importedSpecs.has(person))continue;
    const key=`${person.role}/${person.variant??'classic'}`;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(person);
  }
  const batches=Array.from(groups.values(),actors=>{
    const {role,variant='classic'}=actors[0],template=createPerson(role,variant),parts=[];
    if(['seated','photographer','vendor'].includes(role)) {
      parts.push({geometry:mergePersonGeometry(template),bone:null});
      template.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
    } else template.traverse(o=>{if(o.isMesh)parts.push({geometry:o.geometry,bone:o});});
    for(const [i,part] of parts.entries()) {
      part.mesh=new T.InstancedMesh(part.geometry,template.getObjectByName('body-mesh').material,actors.length);
      part.mesh.name=`people-${role}${variant==='classic'?'':`-${variant}`}-${i}`;part.mesh.receiveShadow=true;
      part.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      // The static world shadow map must not retain silhouettes at old positions.
      part.mesh.castShadow=false;part.mesh.frustumCulled=false;root.add(part.mesh);
      actors.forEach((p,j)=>part.mesh.setColorAt(j,color.setRGB(p.tint,p.tint,p.tint)));
    }
    return {role,template,actors,parts};
  });
  let clock=0;
  function draw() {
    for(const {role,template,actors,parts} of batches) {
      for(const [i,person] of actors.entries()) {
        const actor=motion.get(person),p=actor?actor.current:personPosition(person,0);
        const walking=actor?actor.moved>1e-4:false;
        const gait=actor?actor.gait:clock*(person.speed??.9)*7+(person.phase??0)*20;
        transform.position.set(p.x,p.y+(role==='seated'?0:.032+(walking?.012*(1-Math.cos(gait*2)):0)),p.z);
        transform.rotation.set(0,actor?actor.yaw:p.yaw,0);transform.scale.setScalar(person.scale);transform.updateMatrix();
        if(parts[0].bone) {
          posePerson(template,role,role==='walker'&&!walking?0:gait);
          template.updateMatrixWorld(true);
        }
        for(const part of parts) {
          if(part.bone)world.multiplyMatrices(transform.matrix,part.bone.matrixWorld);
          else world.copy(transform.matrix);
          part.mesh.setMatrixAt(i,world);
        }
      }
      for(const part of parts)part.mesh.instanceMatrix.needsUpdate=true;
    }
    for(const entry of imported){
      const {actor,person}=entry,moving=motion.get(person),p=moving?.current??personPosition(person,0);
      actor.root.position.set(p.x,p.y,p.z);
      actor.root.rotation.y=moving?.yaw??p.yaw;
    }
  }
  draw();
  const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
  return {update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian chuyển động người không hợp lệ.');
    if(dt===0)return;
    clock+=dt;
    if(dt>timeJump) {
      for(const actor of actors) {
        const progress=actor.forward(actor.progress,actor.speed*dt),current=actor.pose(progress,0);
        Object.assign(actor,{progress,current,lane:0,laneTarget:0,mode:'go',v:actor.speed,evade:null,moved:0,
          yaw:current.yaw,gait:actor.gait+dt*actor.speed*7});
      }
    } else {
      const before=actors.map(actor=>actor.current);
      avoidance.step(dt);
      actors.forEach((actor,i)=>{
        const p=actor.current,dx=p.x-before[i].x,dz=p.z-before[i].z;
        actor.gait+=(actor.moved>1e-4?actor.moved:dt*actor.speed)*7;
        // Side steps and retreats face where the body goes; scripted walking faces the route.
        const target=['evade','merge'].includes(actor.mode)&&actor.moved>1e-3?Math.atan2(dx,dz):p.yaw;
        const turn=angle(target-actor.yaw);
        actor.yaw=angle(actor.yaw+Math.sign(turn)*Math.min(Math.abs(turn),turnRate*dt));
      });
    }
    for(const {actor,person} of imported){
      const moving=motion.get(person);
      actor.update(dt,(moving?.moved??0)>1e-4?'walk':'idle');
    }
    draw();
  },walkers:actors,avoidance,
    collisionActors:()=>[...actors.map(actor=>actor.current),...standing]};
}
