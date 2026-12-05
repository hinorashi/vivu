import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { onPath } from './arrival.js';
import { avoidanceTiming, createAvoidance } from './avoidance.js';
import { createVehicle, vehicleSizes } from './models/vehicles.js';

function vehicleGeometry(kind) {
  const parts=[];
  function part(g,color,x,y,z){
    if(g.index) g=g.toNonIndexed();
    g.deleteAttribute('uv'); g.translate(x,y,z);
    const c=new T.Color(color), rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
    g.setAttribute('color',new T.BufferAttribute(rgb,3)); parts.push(g);
  }
  const box=(c,x,y,z,w,h,d)=>part(new T.BoxGeometry(w,h,d),c,x,y,z);
  function bar(c,a,b,r) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
    const g=new T.CylinderGeometry(r,r,dir.length(),6);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    start.lerp(end,.5);part(g,c,start.x,start.y,start.z);
  }
  if(kind==='car'){
    box('#cc6241',0,.66,0,1.75,.68,3.8);box('#829d9b',0,1.25,-.15,1.42,.65,2.1);
    box('#f1d8ac',0,1.62,-.15,1.56,.14,2.24);
    for(const s of [-1,1]){
      box('#fff0ae',s*.57,.73,1.91,.37,.18,.05);
      for(const z of [-1.12,1.12]) part(new T.CylinderGeometry(.34,.34,.23,12).rotateZ(Math.PI/2),'#323b39',s*.84,.35,z);
    }
  }else{
    const moto=kind==='motorbike', wheel=moto ? .31 : .34;
    for(const z of [-.68,.68]){
      part(new T.TorusGeometry(wheel,moto ? .092 : .043,5,14).rotateY(Math.PI/2),'#283834',0,wheel+.06,z);
      bar('#858d81',[0,.38,z],[0,.78,z-.15],.045);
      if(!moto) for(let j=0;j<3;j++){
        const a=j*Math.PI/3,dy=Math.cos(a)*wheel,dz=Math.sin(a)*wheel;
        bar('#a2aca2',[0,.40-dy,z-dz],[0,.40+dy,z+dz],.014);
      }
    }
    if(moto) box('#476f83',0,.64,-.10,.48,.42,1.32);
    else {
      bar('#bb783a',[0,.39,-.68],[0,.88,-.15],.046);
      bar('#bb783a',[0,.88,-.15],[0,.4,.06],.046);
      bar('#bb783a',[0,.4,.06],[0,.89,.53],.046);
      bar('#bb783a',[0,.89,.53],[0,.88,-.15],.046);
    }
    box('#443c34',0,.92,-.23,.32,.11,.44);
    bar('#46534d',[0,.7,.56],[0,1.12,.48],.035);
    bar('#46534d',[-.27,1.12,.48],[.27,1.12,.48],.033);
    for(const s of [-1,1]){
      bar('#4e5761',[s*.13,.92,-.20],[s*.21,.48,.04],.085);
      bar('#bc9070',[s*.14,1.38,-.1],[s*.24,1.12,.46],.055);
    }
    part(new T.CylinderGeometry(.18,.15,.46,7),moto?'#b45746':'#d5a841',0,1.2,-.13);
    part(new T.SphereGeometry(.145,8,6),'#c99671',0,1.56,-.1);
    part(new T.SphereGeometry(.17,8,5,0,2*Math.PI,0,Math.PI*.56),moto?'#ede7d6':'#769681',0,1.59,-.1);
  }
  const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());return geometry;
}

const visitorKinds=['car','motorbike','bicycle'];
const visitorFootprints={car:[1.9,3.9],motorbike:[.6,2.1],bicycle:[.6,2]};
// Route trips fade in/out at both ends; there they pass through others like a spawn point.
const visitorFade=6;

export function createVisitors(scene,{route,loop},assets={}) {
  const matrix=new T.Object3D(), material=new T.MeshLambertMaterial({vertexColors:true});
  const featured=assets.vehicles?.['car-racing']
    ?createVehicle('car-racing',assets)
    :undefined;
  let featuredTrip;
  if(featured){
    featured.name='model/road/car-racing';
    featured.traverse(object=>{
      if(!object.isMesh)return;
      object.castShadow=false;
      object.receiveShadow=true;
    });
    scene.add(featured);
  }
  const fleets=visitorKinds.map((kind,k)=>{
    const mesh=new T.InstancedMesh(vehicleGeometry(kind),material,6);
    mesh.name=`visitors-${kind}`; mesh.frustumCulled=false;scene.add(mesh);
    const [width,depth]=visitorFootprints[kind];
    const trips=Array.from({length:6},(_,i)=>{
      const featuredCar=kind==='car'&&i===0&&featured;
      const [carWidth,carDepth]=featuredCar
        ?vehicleSizes['car-racing']
        :[width,depth];
      const path=i<4?loop:route,offset=[.85,.94,1.25][k];
      const forward=(distance,meters)=>((distance+meters)%path.length+path.length)%path.length;
      const along=(distance,meters)=>path===loop?forward(distance,meters):Math.min(path.length,Math.max(0,distance+meters));
      return {
        id:`${kind}-${i}`,kind,path,progress:path.length*(([.21,.38,.48,.68,.45,.87][i]+k*.056)%1),
        speed:[6.5,5.4,2.8][k],rank:carWidth*carDepth,forward,
        // A chord tangent keeps the side offset continuous around sharp polyline corners.
        pose(distance,lane){
          const p=onPath(path,distance),a=onPath(path,along(distance,-2)),b=onPath(path,along(distance,2));
          let dx=b.x-a.x,dz=b.z-a.z;
          const length=Math.hypot(dx,dz);
          if(length<1e-6)({dx,dz}=p);else{dx/=length;dz/=length;}
          return {x:p.x-dz*(offset+lane),y:.05,z:p.z+dx*(offset+lane),yaw:Math.atan2(dx,dz),
            width:carWidth,depth:carDepth,bottom:.05,top:2.05};
        },
        ghost:path===route?distance=>distance<visitorFade||distance>path.length-visitorFade:undefined
      };
    });
    if(kind==='car'&&featured)featuredTrip=trips[0];
    return {mesh,trips};
  });
  const avoidance=createAvoidance(fleets.flatMap(fleet=>fleet.trips),{
    clearance:.3,passLanes:[-1.2,-1.8,-2.4],
    evadeOptions:[[avoidanceTiming.evade,0],[3,-1.8],[2,0],[0,-1.8]],
    sweep:12,accel:1.6,brake:3.5,margin:.8,evadeSpeed:1.5,laneSpeed:.9
  });
  function draw(){
    for(const {mesh,trips} of fleets){
      trips.forEach((v,i)=>{
        const pose=v.current;
        matrix.position.set(pose.x,.05,pose.z);
        matrix.rotation.y=pose.yaw;
        const scale=v.path===route?Math.max(.001,Math.min(1,v.progress/visitorFade,(route.length-v.progress)/visitorFade)):1;
        if(v===featuredTrip){
          featured.position.copy(matrix.position);
          featured.rotation.y=pose.yaw;
          featured.updateMatrix();
          matrix.scale.setScalar(0);
        }else matrix.scale.setScalar(scale);
        matrix.updateMatrix();mesh.setMatrixAt(i,matrix.matrix);
      });
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function update(dt){
    if(!(dt>0))return;
    avoidance.step(dt);
    draw();
  }
  draw();
  return {update,trips:avoidance.agents,avoidance,
    collisionActors:()=>avoidance.agents.map(actor=>actor.current)};
}
