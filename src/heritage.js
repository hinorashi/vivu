import * as T from 'three';
import { inside } from './map.js';

// The mapped footprints, dimensions and frontages are not surveyed.
const halls = {
  'model/dinh': ['dinh',29,-72],
  'model/nhatho': ['nhatho',-144,-257],
  'model/vanhoa': ['vanhoa',373,395],
  'way/428165580': ['memorial',-1,-63],
  'way/241936043': ['thatch',-25,-44],
  'way/428165586': ['kitchen',-19,-67]
};

export function drawHeritage(f, batch, scene, assets) {
  if (!halls[f.id]) return false;
  const [style,eyeX,eyeZ] = halls[f.id];
  const [a,b,c,d] = f.points[0];
  const cx = (a[0]+b[0]+c[0]+d[0])/4, cz = (a[1]+b[1]+c[1]+d[1])/4;
  const w = Math.hypot(b[0]-a[0],b[1]-a[1]), depth = Math.hypot(c[0]-b[0],c[1]-b[1]);
  let yaw = Math.atan2(a[1]-b[1],b[0]-a[0]);
  if ((eyeX-cx)*Math.sin(yaw)+(eyeZ-cz)*Math.cos(yaw)<0) yaw += Math.PI;
  const thatch = style === 'thatch' || style === 'kitchen', timber = thatch ? '#796044' : '#783d30';
  const h = thatch ? 2.6 : style === 'memorial' ? 4.1 : 3.2;
  function part(color,g,x=0,y=0,z=0) {
    g.translate(x,y,z).rotateY(yaw).translate(cx,0,cz);
    batch(color,g.index ? g.toNonIndexed() : g);
  }
  function box(color,x,y,z,width,height,length) {
    part(color,new T.BoxGeometry(width,height,length),x,y,z);
  }
  function sign(text,x,y,z,width,height,background,foreground) {
    const canvas=document.createElement('canvas');
    canvas.width=1024; canvas.height=96;
    const context=canvas.getContext('2d');
    context.fillStyle=background; context.fillRect(0,0,canvas.width,canvas.height);
    context.fillStyle=foreground; context.font='bold 55px sans-serif';
    context.textAlign='center'; context.textBaseline='middle';
    context.fillText(text,canvas.width/2,canvas.height/2);
    const texture=new T.CanvasTexture(canvas); texture.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:texture}));
    mesh.name=`${f.id}/sign`;
    mesh.position.set(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(new T.Vector3(cx,0,cz));
    mesh.rotation.y=yaw; scene.add(mesh);
  }
  const front=depth/2;
  if (style === 'vanhoa') {
    box('#c1b8a7',0,.18,0,w+.8,.36,depth+.8);
    box('#e8dcc2',0,2.55,0,w,4.75,depth);
    box('#c4b59c',0,4.85,0,w+.3,.25,depth+.3);
    box('#a2745c',0,.3,front+.8,14,.25,1.8);
    box('#dfd1b7',0,4.25,front+.85,14,.6,1.9);
    for (const x of [-5.8,-2.9,2.9,5.8]) {
      box('#ded1b9',x,2.25,front+1.45,.38,3.9,.38);
      box('#b7a792',x,.4,front+1.45,.58,.25,.58);
    }
    box('#76584a',0,1.65,front+.06,3.2,2.9,.12);
    box('#b99c76',0,1.65,front+.13,.08,2.9,.04);
    for (const x of [-9,-6,-3,3,6,9]) {
      box('#79695a',x,2.45,front+.05,1.8,1.9,.1);
      box('#afc1b4',x,2.45,front+.12,1.55,1.65,.04);
      box('#79695a',x,2.45,front+.16,.06,1.65,.04);
    }
    const W=w/2+.65,D=depth/2+.65,y=4.95,peak=7.15;
    const a=[-W,y,-D],b=[W,y,-D],c1=[W,y,D],d1=[-W,y,D],l=[-W,peak,0],r=[W,peak,0];
    const roof=new T.BufferGeometry();
    roof.setAttribute('position',new T.Float32BufferAttribute([a,l,r,a,r,b,d1,c1,r,d1,r,l,a,d1,l,b,r,c1].flat(),3));
    roof.computeVertexNormals(); part('#a65c46',roof);

    sign('NHÀ VĂN HÓA KIM LIÊN',0,4.25,front+1.81,12.8,.9,'#923c31','#fff0c8');
    return true;
  }

  function textured(name, material, g, x=0, y=0, z=0) {
    g.translate(x,y,z).rotateY(yaw).translate(cx,0,cz);
    const mesh = new T.Mesh(g, material);
    mesh.name = `${f.id}/${name}`;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  function woven(width, height, x, y, z, angle=0) {
    const g = new T.PlaneGeometry(width, height), uv = g.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i, uv.getX(i)*width/2, uv.getY(i)*height/2);
    g.rotateY(angle);
    textured('woven-wall', assets.bamboo, g, x, y, z);
  }
  function beam(color, a, b, radius) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b), axis = end.clone().sub(start);
    const g = new T.CylinderGeometry(radius, radius, axis.length(), 6);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), axis.normalize()));
    g.translate((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2);
    part(color, g);
  }
  function model(source, name, x, y, z, scale, tilt=0) {
    const copy = source.clone(true);
    copy.name = `${f.id}/${name}`;
    copy.scale.set(...scale);
    copy.rotation.order = 'YXZ';
    copy.rotation.set(tilt, yaw, 0);
    copy.position.set(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(new T.Vector3(cx,0,cz));
    scene.add(copy);
  }
  function roofMesh(name, material, width, span, y, rise, curved) {
    const vertices=[], uvs=[], W=width/2, D=span/2;
    const inset=curved ? Math.min(D*.6,W*.28) : 0;
    function triangle(a,b,c,uvA,uvB,uvC) {
      vertices.push(...a,...b,...c); uvs.push(...uvA,...uvB,...uvC);
    }
    for (const side of [-1,1]) {
      const count=curved ? 12 : 1;
      function p(u,v) {
        const curl=curved ? Math.pow(Math.abs(u),5)*(.22+.68*v*v) : 0;
        return [u*(W-(1-v)*inset),y+rise*(1-v)+curl,side*D*v];
      }
      for (let i=0; i<count; i++) {
        const l=2*i/count-1, r=2*(i+1)/count-1;
        const u1=width*i/(count*2.5), u2=width*(i+1)/(count*2.5), v=Math.hypot(D,rise)/2.5;
        const a=p(l,0), b=p(r,0), c=p(r,1), d=p(l,1);
        triangle(a,b,c,[u1,0],[u2,0],[u2,v]);
        triangle(a,c,d,[u1,0],[u2,v],[u1,v]);
      }
    }
    for (const s of [-1,1]) {
      const curl=curved ? .9 : 0;
      triangle([s*(W-inset),y+rise+(curved ? .22 : 0),0],[s*W,y+curl,D],[s*W,y+curl,-D],
        [D/2.5,rise/2.5],[span/2.5,0],[0,0]);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    g.computeVertexNormals();
    textured(name,material,g);
    if (curved) {
      box('#9c9284',0,y+rise+.28,0,width-2*inset,.15,.25);
      for (const x of [-1,1]) for (const side of [-1,1]) {
        beam('#a49a88',[x*(W-.9),y+.45,side*D],[x*W,y+.9,side*D],.09);
        beam('#a49a88',[x*W,y+.9,side*D],[x*(W+.3),y+1.4,side*(D+.1)],.09);
      }
    }
  }

  if (thatch || style === 'memorial') {
    if (!assets) throw new Error('Thiếu tài nguyên phỏng dựng di tích.');
  }
  if (thatch) {
    const kitchen=style==='kitchen', bays=kitchen?3:5, roofY=h+.22, rise=kitchen?2.7:4.1;
    box('#aa9b82',0,.12,0,w+.3,.24,depth+.3);
    woven(w-.6,h,0,h/2+.24,-depth*.45);
    woven(depth*.7,h,-w/2+.3,h/2+.24,-depth*.1,Math.PI/2);
    woven(depth*.7,h,w/2-.3,h/2+.24,-depth*.1,Math.PI/2);
    box('#30271e',0,h*.45+.24,depth*.22,w-.65,h*.9,.12);
    for(let i=0;i<=bays;i++) {
      const x=(i/bays-.5)*(w-.6);
      part(timber,new T.CylinderGeometry(.11,.14,h,10),x,h/2+.24,front-.35);
      part('#a89c83',new T.CylinderGeometry(.19,.21,.18,10),x,.22,front-.35);
      box('#65503a',x,h/2+.24,depth*.22,.15,h,.15);
    }
    box('#6c563e',0,h+.12,front-.35,w-.3,.2,.22);
    if (kitchen) {
      for (const x of [-w*.28,w*.28]) woven(w*.26,1.95,x,1.45,depth*.23+.12);
    } else {
      for (const i of [-2,-1,1,2]) {
        const open=i===-1;
        model(assets.panel,'bamboo-screen',i*w*.185,open?1.75:1.48,depth*.23+.15,
          [w*.16/3.28,1.95/3.074,.7],open ? .48 : 0);
      }
      box('#6f5840',-w*.36,.68,front-1,2.4,.15,.7);
      for (const x of [-w*.36-.95,-w*.36+.95]) box('#6f5840',x,.36,front-1,.12,.65,.56);
    }
    const roofWidth=w+1.6, roofSpan=depth+1.6, W=roofWidth/2, D=roofSpan/2;
    roofMesh('thatched-roof',assets.thatch,roofWidth,roofSpan,roofY,rise,false);
    for (const side of [-1,1]) for (const end of [-1,1]) {
      for (let j=0;j<6;j++) {
        const x=end*(W-.25-j*.35);
        beam('#a3987f',[x,roofY+rise+.05,0],[x,roofY+.05,side*D],.025);
      }
      for (let j=1;j<=6;j++) {
        const v=j/7;
        beam('#a3987f',[end*(W-.25),roofY+rise*(1-v)+.06,side*D*v],
          [end*(W-2),roofY+rise*(1-v)+.06,side*D*v],.025);
      }
    }
    return true;
  }

  if (style === 'memorial') {
    box('#b8b2a7',0,.2,0,w+.8,.4,depth+.7);
    for (let i=0;i<3;i++) box('#bcb7ad',0,.09+i*.11,front+.95-i*.35,w*.67,.18,2.2-i*.6);
    box('#70452d',0,h/2+.38,-depth*.1,w-.7,h,depth*.72);
    for (let i=0;i<5;i++) {
      const x=(i-2)*w*.185, panelWidth=w*.16, z=depth*.27+.05;
      box(i===2?'#2d211b':'#8c5936',x,2.25,z,panelWidth,3.55,.14);
      if (i!==2) {
        for (const dx of [-.36,0,.36]) box('#b37a4d',x+dx*panelWidth,2.25,z+.09,.07,3.35,.05);
        for (const y of [.8,1.65,2.7,3.7]) box('#b37a4d',x,y,z+.10,panelWidth,.07,.05);
      }
    }
    for (let i=0;i<6;i++) {
      const x=(i/5-.5)*(w-.6);
      part('#834b2b',new T.CylinderGeometry(.21,.25,h,12),x,h/2+.39,front-.3);
      part('#aaa49a',new T.CylinderGeometry(.32,.35,.25,12),x,.4,front-.3);
    }
    box('#62402c',0,h+.34,front-.3,w-.3,.34,.45);
    box('#875532',0,5.75,-.3,w*.72,1.1,depth*.47);
    const upperFront=-.3+depth*.47/2;
    for (let i=-3;i<=3;i++) {
      const x=i*w*.095;
      box('#ac794b',x,5.78,upperFront+.06,w*.075,.65,.1);
      box('#6c422c',x,5.78,upperFront+.13,w*.068,.06,.04);
    }
    sign('NHÀ TƯỞNG NIỆM',0,5.84,upperFront+.16,w*.38,.48,'#764829','#f2d394');
    roofMesh('lower-tiled-roof',assets.tile,w+1.8,depth+1.6,h+.35,1.45,true);
    roofMesh('upper-tiled-roof',assets.tile,w*.8,depth*.6,6.35,1.2,true);
    for (const side of [-1,1]) {
      const x=side*w*.36, z=front+1.1;
      model(assets.pot,'planter',x,.04,z,[.9,.9,.9]);
      part('#64844d',new T.IcosahedronGeometry(.58,1).scale(1,.65,1),x,1.1,z);
      for (let i=0;i<3;i++) {
        const a=i*Math.PI*2/3;
        part('#e2a4a4',new T.IcosahedronGeometry(.12,0),x+.35*Math.cos(a),1.46,z+.35*Math.sin(a));
      }
    }
    return true;
  }

  box('#c1afa0',0,.17,0,w+.8,.34,depth+1);
  box('#d7c09f',0,h/2+.24,-depth*.10,w-.55,h,depth*.72);
  for(let i=0;i<5;i++){
    const x=(i-2)*w*.185;
    box('#513b2c',x,h*.46+.20,depth*.27,w*.15,h*.86,.13);
    for(let j=-1;j<=1;j++) box(timber,x+j*w*.042,h*.46+.20,depth*.28,.085,h*.86,.15);
  }
  for(let i=0;i<6;i++) {
    const x=(i/5-.5)*(w-.6);
    part(timber,new T.CylinderGeometry(.13,.18,h,10),x,h/2+.27,front-.22);
    part('#b5ab92',new T.CylinderGeometry(.24,.27,.25,10),x,.4,front-.22);
  }
  function roof(width,span,y,rise) {
    const vertices=[], W=width/2, D=span/2;
    for(const side of [-1,1]){
      function p(u,v) {
        const curl=Math.pow(Math.abs(u),5)*(.22+.68*v*v);
        return [u*(W-(1-v)*Math.min(D*.6,W*.28)),y+rise*(1-v)+curl,side*D*v];
      }
      for(let i=0;i<12;i++){
        const l=i/6-1,r=(i+1)/6-1;
        const A=p(l,0),B=p(r,0),C=p(r,1),D1=p(l,1);
        vertices.push(...A,...B,...C,...A,...C,...D1);
      }
    }
    for(const s of [-1,1]) vertices.push(s*(W-Math.min(D*.6,W*.28)),y+rise+.22,0,s*W,y+.90,D,s*W,y+.90,-D);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3)); g.computeVertexNormals();
    part(style==='nhatho'?'#875546':'#ac6046',g);
    box('#805147',0,y+rise+.09,0,width-2*Math.min(D*.6,W*.28),.19,.25);
  }
  roof(w+1.6,depth+1.6,h+.22,2);
  box('#bb866d',0,.05,front+2.3,w*.68,.1,4.2);
  if(style==='nhatho') box('#bc7963',0,.055,front+6.6,2.4,.11,8);
  if(style==='dinh') for(const s of [-1,1]){
    box('#c5b7a3',s*w*.34,1.4,front+4,.56,2.8,.56);
    part('#a88d68',new T.ConeGeometry(.47,.67,4),s*w*.34,3.05,front+4);
  }
  return true;
}

export function drawLotus(map,batch) {
  const ring=map.features.find(f=>f.id==='way/428166830').points[0];
  let seed=68;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<260;i++){
    const x=-126+rand()*28,z=59+rand()*27;
    if(!inside([x,z],ring)||Math.sin(.36*x)+Math.cos(.4*z)<.05) continue;
    const r=.18+rand()*.28;
    batch('#639056',new T.CircleGeometry(r,9,0,5.92).rotateX(-Math.PI/2).rotateY(rand()*6).translate(x,.1+rand()*.1,z).toNonIndexed());
    if(i%5===0) for(let j=0;j<5;j++){
      const a=j*2*Math.PI/5;
      batch('#e8a7ae',new T.IcosahedronGeometry(.15,0).scale(.62,1.3,1).rotateX(.55).rotateY(a)
        .translate(x+.09*Math.sin(a),.31,z+.09*Math.cos(a)));
    }
  }
}
