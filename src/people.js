import * as T from 'three';
import { createPerson, mergePersonGeometry, posePerson } from './models/people.js';
import { readPeople, personCycle, personPosition } from './people-layout.js';
import { readWalkways } from './walkways.js';

export function createPeople(scene,map) {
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
  const root=new T.Group();root.name='people';scene.add(root);
  const transform=new T.Object3D(),world=new T.Matrix4(),color=new T.Color();
  const groups=new Map();
  for(const person of people) {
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
        const p=personPosition(person,clock),gait=clock*(person.speed??.9)*7+(person.phase??0)*20;
        transform.position.set(p.x,p.y+(role==='seated'?0:.032+(p.walking?.012*(1-Math.cos(gait*2)):0)),p.z);
        transform.rotation.set(0,p.yaw,0);transform.scale.setScalar(person.scale);transform.updateMatrix();
        if(parts[0].bone) {
          posePerson(template,role,role==='walker'&&!p.walking?0:gait);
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
  }
  draw();
  return {update(dt) {
    if(!Number.isFinite(dt)||dt<0)throw new Error('Bước thời gian chuyển động người không hợp lệ.');
    if(dt===0)return;
    clock+=dt;draw();
  }};
}
