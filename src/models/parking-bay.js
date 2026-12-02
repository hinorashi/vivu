import * as T from 'three';
import { modelBuilder } from './builder.js';

export function createParkingBay(width=2.8,depth=5) {
  if(!Number.isFinite(width)||!Number.isFinite(depth)||width<=.5||depth<=1) {
    throw new Error('Kích thước ô đỗ không hợp lệ.');
  }
  const {box,finish}=modelBuilder(),paint='#eee8d4',line=.08;
  for(const x of [-width/2,width/2])box(paint,x,.018,0,line,.018,depth);
  box(paint,0,.018,-depth/2,width,.018,line);
  const root=finish();
  root.name='parking-bay';
  root.userData={width,depth,surface:'painted-on-concrete'};
  root.children.forEach((mesh,i)=>{mesh.name=`parking-bay/paint-${i}`;});
  return root;
}
