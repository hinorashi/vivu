import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const materials = new Map();

// Model factories use metres, ground at Y=0 and the frontage facing +Z.
export function modelBuilder() {
  const root = new T.Group(), solids = new Map();
  function part(color, geometry, x=0, y=0, z=0) {
    geometry.translate(x,y,z);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    if (!solids.has(color)) solids.set(color, []);
    solids.get(color).push(g);
  }
  function box(color,x,y,z,width,height,depth) {
    part(color,new T.BoxGeometry(width,height,depth),x,y,z);
  }
  function textured(name,material,geometry,x=0,y=0,z=0) {
    const mesh = new T.Mesh(geometry,material);
    mesh.name=name; mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
  function sign(text,x,y,z,width,height,background,foreground) {
    const canvas=document.createElement('canvas');
    canvas.width=1024; canvas.height=Math.max(96,Math.round(1024*height/width));
    const context=canvas.getContext('2d'), lines=text.split('\n');
    context.fillStyle=background; context.fillRect(0,0,canvas.width,canvas.height);
    context.fillStyle=foreground;
    context.font=`bold ${Math.min(72,canvas.height/(lines.length+1.4))}px sans-serif`;
    context.textAlign='center'; context.textBaseline='middle';
    lines.forEach((line,i)=>context.fillText(line,512,canvas.height*(i+.5)/lines.length,960));
    const texture=new T.CanvasTexture(canvas); texture.colorSpace=T.SRGBColorSpace;
    textured('sign',new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}),
      new T.PlaneGeometry(width,height),x,y,z);
  }
  function beam(color,a,b,radius) {
    const axis=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(radius,radius,axis.length(),6);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    part(color,g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  }
  // Hip roof centred on X/Z; curved roofs add upturned corners (đao) and a ridge.
  function roof(name, material, width, span, y, rise, curved, x0=0) {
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
    textured(name,material,g,x0);
    if (curved) {
      const k=Math.min(1,width/10);
      box('#9c9284',x0,y+rise+.28,0,width-2*inset,.15,.25);
      for (const x of [-1,1]) for (const side of [-1,1]) {
        beam('#a49a88',[x0+x*(W-.9*k),y+.45*k,side*D],[x0+x*W,y+.9*k,side*D],.09*k);
        beam('#a49a88',[x0+x*W,y+.9*k,side*D],[x0+x*(W+.3*k),y+1.4*k,side*(D+.1*k)],.09*k);
      }
    }
  }
  function model(source,name,x,y,z,scale,tilt=0) {
    const copy=source.clone(true);
    copy.name=name; copy.position.set(x,y,z); copy.scale.set(...scale); copy.rotation.x=tilt;
    root.add(copy);
  }
  function finish() {
    for (const [color,geometries] of solids) {
      if (!materials.has(color)) materials.set(color,new T.MeshLambertMaterial({color,side:T.DoubleSide}));
      const mesh=new T.Mesh(mergeGeometries(geometries),materials.get(color));
      mesh.castShadow=mesh.receiveShadow=true; root.add(mesh);
      geometries.forEach(g=>g.dispose());
    }
    return root;
  }
  return {part,box,textured,sign,beam,roof,model,finish};
}
