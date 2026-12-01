import * as T from 'three';
import { modelBuilder } from './builder.js';

const petalMaterial=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const leafMaterial=new T.MeshLambertMaterial({color:'#668a49',side:T.DoubleSide});
const stages=['open','bud','seedpod'];

export function createLotus(stage='open',{detail='full'}={}) {
  if (!stages.includes(stage)||!['full','field'].includes(detail)) throw new Error('Giai đoạn hoặc độ chi tiết hoa sen không hợp lệ.');
  const {part,finish}=modelBuilder(), height=.65;
  const stem=new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(.025,.32,-.02),new T.Vector3(0,height,0)
  ]);
  const tube=new T.TubeGeometry(stem,8,.009,5,false);
  tube.computeBoundingBox(); tube.translate(0,-tube.boundingBox.min.y,0);
  part('#62824a',tube);
  if (stage==='bud') {
    const profile=[[0,0],[.035,.015],[.066,.07],[.052,.15],[.018,.22],[0,.25]];
    part('#d8759b',new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),12),0,height-.03,0);
    for (let i=0;i<5;i++) {
      const a=i*Math.PI*.4;
      part('#739251',new T.SphereGeometry(1,6,4).scale(.024,.068,.018).rotateZ(-.35).rotateY(a),
        Math.sin(a)*.038,height+.014,Math.cos(a)*.038);
    }
    return finish();
  }
  part('#ccbd55',new T.CylinderGeometry(.062,.035,.04,14),0,height+.035,0);
  for (let i=0;i<9;i++) {
    const a=i*2.4, r=.041*Math.sqrt((i+.5)/9);
    part(stage==='seedpod'?'#777647':'#a48e3e',new T.SphereGeometry(.009,5,3),
      Math.cos(a)*r,height+.058,Math.sin(a)*r);
  }
  if (stage==='seedpod') return finish();
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    part('#e6bc4f',new T.SphereGeometry(.012,5,3).scale(.6,1.8,.6),
      Math.sin(a)*.078,height+.025,Math.cos(a)*.078);
  }
  const root=finish(), positions=[], colors=[];
  const pale=new T.Color('#f6d2de'), pink=new T.Color('#d85a91'), color=new T.Color();
  for (let layer=0;layer<3;layer++) {
    const count=12-layer*3, length=.23-layer*.055, rise=.10+layer*.025;
    for (let petal=0;petal<count;petal++) {
      const angle=petal*Math.PI*2/count+layer*.33;
      function point(u,v) {
        const radial=.025+length*u, width=length*.43*Math.pow(Math.sin(Math.PI*u),.8)*v;
        return [Math.sin(angle)*radial+Math.cos(angle)*width,
          height+rise*u*u-.035*Math.sin(Math.PI*u)+.025*v*v*Math.sin(Math.PI*u),
          Math.cos(angle)*radial-Math.sin(angle)*width];
      }
      function vertex(u,v) {
        positions.push(...point(u,v));
        color.copy(pale).lerp(pink,Math.pow(u,1.7)*.8+Math.abs(v)*.12);
        colors.push(color.r,color.g,color.b);
      }
      const rows=detail==='field'?3:5,columns=detail==='field'?2:4;
      for (let row=0;row<rows;row++) for (let col=0;col<columns;col++) {
        const u=row/rows, next=(row+1)/rows, v=col*2/columns-1, right=(col+1)*2/columns-1;
        vertex(u,v);vertex(next,v);vertex(next,right);
        vertex(u,v);vertex(next,right);vertex(u,right);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const petals=new T.Mesh(geometry,petalMaterial);
  petals.name='petals'; petals.castShadow=petals.receiveShadow=true;
  root.add(petals);
  return root;
}

export function createLotusLeaf({detail='full'}={}) {
  if(!['full','field'].includes(detail))throw new Error('Độ chi tiết lá sen không hợp lệ.');
  const {beam,finish}=modelBuilder(), positions=[];
  const point=(r,a)=>[.3*r*Math.cos(a),.002+.045*r*r+.012*r*Math.sin(a*7),.3*r*Math.sin(a)];
  const segments=detail==='field'?16:24,rings=detail==='field'?2:3;
  for (let i=0;i<segments;i++) {
    const a=i*Math.PI*2/segments, b=(i+1)*Math.PI*2/segments;
    for (let ring=0;ring<rings;ring++) {
      const r=ring/rings, next=(ring+1)/rings;
      positions.push(...point(r,a),...point(next,a),...point(next,b),
        ...point(r,a),...point(next,b),...point(r,b));
    }
    if (i%2===0) beam('#8fa766',[0,.006,0],point(.94,a),.0015);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const leaf=new T.Mesh(geometry,leafMaterial);
  leaf.name='leaf'; leaf.castShadow=leaf.receiveShadow=true;
  const root=finish(); root.add(leaf);
  return root;
}

export function createRaisedLotusLeaf({detail='full'}={}) {
  const {part,finish}=modelBuilder(),leaf=createLotusLeaf({detail});
  leaf.position.y=.62;leaf.rotation.z=.12;
  const stalk=new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(.025,.3,-.015),new T.Vector3(0,.63,0)
  ]);
  const geometry=new T.TubeGeometry(stalk,6,.009,5,false);
  geometry.computeBoundingBox();geometry.translate(0,-geometry.boundingBox.min.y,0);
  part('#62824a',geometry);
  const root=finish();root.add(leaf);
  return root;
}

// Batch complete flowers and leaves: hundreds of plants share one geometry per part.
export function createLotusPatch(sites,{detail='full'}={}) {
  if(!['full','field'].includes(detail))throw new Error('Độ chi tiết cụm sen không hợp lệ.');
  const root=new T.Group(), transform=new T.Object3D(), matrix=new T.Matrix4();
  const kinds=new Set(sites.map(site=>site.kind));
  for (const kind of kinds) {
    if (!['leaf','raised-leaf',...stages].includes(kind)) throw new Error('Kiểu cây sen không hợp lệ.');
    const group=sites.filter(site=>site.kind===kind);
    const template=kind==='leaf'?createLotusLeaf({detail}):kind==='raised-leaf'?createRaisedLotusLeaf({detail}):createLotus(kind,{detail});
    template.updateMatrixWorld(true);
    template.traverse(part=>{
      if (!part.isMesh) return;
      const mesh=new T.InstancedMesh(part.geometry,part.material,group.length);
      mesh.name=`${kind}/${part.name||'stem'}`;
      mesh.castShadow=mesh.receiveShadow=true;
      group.forEach((site,i)=>{
        if (![site.x,site.y,site.z,site.yaw,...site.scale].every(Number.isFinite)
          || site.scale.some(value=>value<=0)) throw new Error('Vị trí hoặc kích thước cây sen không hợp lệ.');
        transform.position.set(site.x,site.y,site.z);
        transform.rotation.set(0,site.yaw,0);
        transform.scale.set(...site.scale); transform.updateMatrix();
        mesh.setMatrixAt(i,matrix.multiplyMatrices(transform.matrix,part.matrixWorld));
      });
      mesh.instanceMatrix.needsUpdate=true;
      root.add(mesh);
    });
  }
  return root;
}
