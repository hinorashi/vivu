import * as T from 'three';
import { modelBuilder } from './builder.js';
import { createImportedVehicle } from './imported-assets.js';

export const vehicleSizes={
  'coach-29-a':[2.5,8.6,3.05],
  'coach-29-b':[2.55,9,3.25],
  'coach-29-c':[2.45,8.8,2.9],
  'minibus-9-a':[2.05,5.1,2.45],
  'minibus-9-b':[2.15,4.8,2.55],
  'car-sedan':[1.8,4.5,1.55],
  'car-hatchback':[1.72,4,1.55],
  'car-suv':[1.88,4.65,1.85],
  'car-pickup':[1.9,5.05,1.75],
  'car-sports':[1.84,4.45,1.3],
  'car-racing':[1.78,4.5,1.2],
  'car-taxi':[1.8,4.35,1.55]
};

const styles={
  'coach-29-a':{body:'#2f7181',accent:'#e8d8b0',glass:'#355d66',kind:'coach'},
  'coach-29-b':{body:'#385e8f',accent:'#f2e8cc',glass:'#263f57',kind:'coach-high'},
  'coach-29-c':{body:'#a64f3f',accent:'#e9d2a3',glass:'#3f5558',kind:'coach'},
  'minibus-9-a':{body:'#e7e1d2',accent:'#477e83',glass:'#425d62',kind:'minibus'},
  'minibus-9-b':{body:'#d7d5cf',accent:'#8d5946',glass:'#3e555a',kind:'minibus'},
  'car-sedan':{body:'#b34d3d',accent:'#ded8c8',glass:'#48666b',kind:'sedan'},
  'car-hatchback':{body:'#3e7792',accent:'#d9d4c6',glass:'#3f5e66',kind:'hatchback'},
  'car-suv':{body:'#d2c5a3',accent:'#5d665d',glass:'#3e5960',kind:'suv'},
  'car-pickup':{body:'#5f7669',accent:'#d5cbb5',glass:'#405c61',kind:'pickup'},
  'car-sports':{body:'#d2aa3e',accent:'#d9d4c6',glass:'#3f5e66',kind:'sports'},
  'car-racing':{body:'#bd5b3f',accent:'#d9d4c6',glass:'#3f5e66',kind:'sports'},
  'car-taxi':{body:'#d8b83d',accent:'#eee6d3',glass:'#405c61',kind:'sedan'}
};

export const vehicleVariants=Object.freeze(Object.keys(styles));

export function createVehicle(variant, assets) {
  const style=styles[variant],size=vehicleSizes[variant];
  if(!style||!size)throw new Error('Mẫu xe không hợp lệ.');
  const imported=assets?.vehicles?.[variant]??(variant==='car-sedan'?assets?.car:undefined);
  if(imported){
    const root=createImportedVehicle(imported,{width:size[0],depth:size[1],height:size[2]});
    root.name=variant;
    root.userData={vehicleVariant:variant,vehicleKind:style.kind,width:size[0],depth:size[1],height:size[2],confidence:'illustrative'};
    return root;
  }
  const [width,depth,height]=size,{part,box,beam,finish}=modelBuilder();
  const wheel=(x,z,radius)=>part('#303735',
    new T.CylinderGeometry(radius,radius,.22,12).rotateZ(Math.PI/2),x,radius,z);
  const lights=z=>{
    for(const x of [-width*.31,width*.31])box('#f5e7a4',x,Math.min(1.05,height*.38),z,.3,.18,.035);
    for(const x of [-width*.31,width*.31])box('#a63e31',x,Math.min(.76,height*.3),-z,.24,.16,.035);
  };
  if(style.kind.startsWith('coach')||style.kind==='minibus'){
    const coach=style.kind.startsWith('coach'),wheelRadius=coach?.48:.38;
    const bodyTop=coach?height-.18:height-.16,axles=coach?[depth*.32,-depth*.31]:[depth*.3,-depth*.3];
    box(style.body,0,bodyTop*.49,0,width-.1,bodyTop*.86,depth);
    box(style.accent,0,.62,depth*.49,width-.02,.18,.07);
    box(style.glass,0,coach?2.02:1.84,depth/2+.012,width*.82,coach?1.15:.85,.055);
    box(style.body,0,coach?2.72:2.18,depth/2+.035,width-.18,.22,.09);
    for(const side of [-1,1]){
      for(let i=0;i<(coach?6:3);i++){
        const z=-depth*.36+i*(depth*.72/(coach?5:2));
        box(style.glass,side*(width/2+.006),coach?2.08:1.84,z,.045,coach?.88:.72,
          coach?1.02:.9);
      }
      box(style.accent,side*(width/2+.018),1.18,0,.035,.12,depth*.92);
      beam('#343d3b',[side*(width/2+.08),1.9,depth*.42],[side*(width/2+.28),1.9,depth*.35],.035);
      box('#3b4440',side*(width/2+.3),1.88,depth*.34,.12,.3,.18);
      axles.forEach(z=>wheel(side*(width/2-.05),z,wheelRadius));
    }
    if(style.kind==='coach-high'){
      box(style.accent,0,height-.02,-depth*.06,width*.8,.18,depth*.58);
      box('#d6d9cf',0,height+.13,-depth*.15,width*.62,.24,depth*.28);
    }else if(coach){
      box(style.accent,0,height-.02,-depth*.15,width*.84,.15,depth*.42);
      box('#c9d1c9',0,height+.08,-depth*.26,width*.62,.13,depth*.22);
    }
    box('#5b5c52',0,.42,depth/2+.05,width*.78,.24,.1);
  }else{
    const suv=style.kind==='suv',pickup=style.kind==='pickup',hatch=style.kind==='hatchback';
    const cabinDepth=pickup?depth*.34:suv?depth*.5:depth*(hatch?.49:.46);
    const cabinZ=pickup?-depth*.14:-depth*.08;
    box(style.body,0,.68,0,width,.74,depth);
    if(pickup){
      box(style.body,0,1.18,-depth*.2,width*.94,.62,cabinDepth);
      box(style.accent,0,.98,depth*.31,width*.82,.58,depth*.34);
      box('#575b50',0,1.02,depth*.31,width*.7,.12,depth*.3);
    }else{
      box(style.body,0,(height+.76)/2,cabinZ,width*.88,height-.76,cabinDepth);
      box(style.glass,0,height-.32,cabinZ+ cabinDepth/2+.012,width*.74,.62,.05);
      for(const side of [-1,1]){
        box(style.glass,side*(width*.445),height-.32,cabinZ-width*.01,.045,.58,cabinDepth*.78);
        box(style.body,side*(width*.445),height-.32,cabinZ,.055,.68,.08);
      }
      box(style.accent,0,height-.02,cabinZ,width*.9,.08,cabinDepth*.92);
    }
    for(const side of [-1,1])for(const z of [-depth*.31,depth*.31])wheel(side*(width/2-.03),z,suv?.43:.38);
    box('#555b55',0,.4,depth/2+.025,width*.65,.22,.08);
  }
  lights(depth/2+.03);
  const root=finish();
  root.name=variant;
  root.userData={vehicleVariant:variant,vehicleKind:style.kind,width,depth,height,confidence:'estimated'};
  root.children.forEach((mesh,i)=>{mesh.name=`${variant}/body-parts-${i}`;});
  return root;
}
