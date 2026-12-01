import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { modelBuilder } from './builder.js';

export const personRoles=['walker','guide','seated','photographer'];
const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});

export function mergePersonGeometry(root) {
  root.updateMatrixWorld(true);
  const parts=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const g=(mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    g.deleteAttribute('uv');
    if(!g.getAttribute('color')) {
      const rgb=new Float32Array(g.attributes.position.count*3),c=mesh.material.color;
      for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
      g.setAttribute('color',new T.BufferAttribute(rgb,3));
    }
    parts.push(g);
  });
  const geometry=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return geometry;
}

export function createPerson(role='walker') {
  if(!personRoles.includes(role))throw new Error('Nhóm người tham quan không hợp lệ.');
  const root=new T.Group();root.name=role;
  const seated=role==='seated',skin='#c89370',hair='#34332f',trousers=seated?'#655b70':'#465563';
  const shirt={walker:'#7eafba',guide:'#bd5543',seated:'#d2ad71',photographer:'#e4ddc8'}[role];
  const hip=seated?.6:.86,shoulder=seated?1.13:1.36;
  function joint(name,parent,position,draw) {
    const b=modelBuilder();draw(b);
    const source=b.finish(),mesh=new T.Mesh(mergePersonGeometry(source),material);
    source.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
    const group=new T.Group();group.name=name;group.position.set(...position);group.add(mesh);parent.add(group);
    mesh.name=`${name}-mesh`;mesh.castShadow=mesh.receiveShadow=true;
    return group;
  }
  joint('body',root,[0,0,0],({box,part,beam})=>{
    box(shirt,0,(hip+shoulder)/2,0,.4,shoulder-hip,.235);
    box(trousers,0,hip+.005,0,.32,.16,.22);
    box('#e3d6af',0,hip+.08,.123,.32,.035,.02);
    part(skin,new T.CylinderGeometry(.065,.07,.12,8),0,shoulder+.1,0);
    const head=shoulder+.26;
    part(skin,new T.SphereGeometry(.12,10,7).scale(1,1.15,.94),0,head,.006);
    part(hair,new T.SphereGeometry(.123,10,6,0,Math.PI*2,0,Math.PI*.52),0,head+.015,0);
    part(skin,new T.SphereGeometry(.029,6,4),0,head-.01,.119);
    for(const x of [-.045,.045])box(hair,x,head+.018,.112,.021,.018,.012);
    if(role!=='guide') {
      part(role==='photographer'?'#537d70':'#e0c989',new T.CylinderGeometry(.125,.14,.08,12),0,head+.13,0);
      part('#d9c99e',new T.CylinderGeometry(.2,.2,.018,16),0,head+.096,.018);
    }
    if(role==='walker') {
      box('#4f7368',0,shoulder-.19,-.18,.29,.34,.15);
      for(const x of [-.15,.15])box('#dfc594',x,shoulder-.15,.126,.035,.37,.025);
      box('#d7c6a2',.215,hip+.1,-.17,.06,.17,.07);
    }
    if(role==='guide') {
      for(const x of [-.07,.07])beam('#e7c566',[x,shoulder+.02,.13],[0,shoulder-.22,.145],.009);
      box('#eee8d6',0,shoulder-.26,.146,.11,.14,.017);
      box('#6b8594',0,shoulder-.245,.158,.065,.044,.008);
    }
    if(role==='photographer') {
      box('#343d3d',0,shoulder+.15,.315,.24,.15,.13);
      part('#688a96',new T.CylinderGeometry(.06,.069,.12,12).rotateX(Math.PI/2),0,shoulder+.15,.426);
      box('#596161',.07,shoulder+.247,.31,.06,.035,.06);
      for(const x of [-.09,.09])beam('#4d4942',[x,shoulder+.05,.14],[x,shoulder-.25,.25],.012);
      box('#92795d',-.23,hip+.02,-.02,.16,.2,.18);
    }
  });
  for(const side of [-1,1]) {
    const name=side<0?'left':'right',x=side*.105;
    const thigh=joint(`${name}-thigh`,root,[x,hip,0],({beam})=>{
      if(seated) {
        beam(trousers,[0,0,0],[0,0,.3],.08);
        beam(trousers,[0,0,.3],[0,-.08,.41],.075);
      } else beam(trousers,[0,0,0],[0,-.41,0],.088);
    });
    const calf=seated?.46:.39;
    const shin=joint(`${name}-shin`,thigh,seated?[0,-.08,.41]:[0,-.41,0],({beam})=>{
      beam(trousers,[0,0,0],[0,-calf,0],.064);
    });
    joint(`${name}-foot`,shin,[0,-calf,0],({box})=>{
      box('#46443e',0,-.005,.052,.145,.11,.26);
      box('#d5ccba',0,-.05,.052,.15,.018,.27);
    });
    joint(`${name}-arm`,root,[side*.235,shoulder,0],({beam,part,box})=>{
      const camera=role==='photographer',guide=role==='guide'&&side===1;
      const elbow=camera?[side*.045,-.18,.2]:guide?[.05,-.08,.14]:[side*.035,-.29,0];
      const hand=camera?[-side*.135,.12,.32]:guide?[.055,.15,.29]:[side*.025,-.55,.055];
      beam(shirt,[0,0,0],elbow,.068);
      beam(skin,elbow,hand,.047);
      part(skin,new T.SphereGeometry(.055,7,5),...hand);
      if(guide) {
        beam('#a6a99b',hand,[hand[0],.92,hand[2]],.012);
        const flag=new T.BufferGeometry();
        flag.setAttribute('position',new T.Float32BufferAttribute([
          hand[0],.9,hand[2],hand[0]+.31,.79,hand[2],hand[0],.68,hand[2]
        ],3));flag.computeVertexNormals();part('#efc34f',flag);
        box('#faf0cb',hand[0]+.07,.79,hand[2]+.006,.022,.09,.014);
      }
    });
  }
  return root;
}

export function posePerson(root,role,phase) {
  if(role==='walker')for(const [name,sign] of [['left',1],['right',-1]]) {
    const swing=Math.sin(phase)*sign*.4,knee=Math.max(0,-Math.sin(phase)*sign)*.48;
    root.getObjectByName(`${name}-thigh`).rotation.x=swing;
    root.getObjectByName(`${name}-shin`).rotation.x=knee;
    root.getObjectByName(`${name}-foot`).rotation.x=-swing-knee;
    root.getObjectByName(`${name}-arm`).rotation.x=-swing*.8;
  }
  if(role==='guide') {
    root.getObjectByName('left-arm').rotation.x=-.5+Math.sin(phase)*.12;
    root.getObjectByName('right-arm').rotation.z=Math.sin(phase*.7)*.055;
  }
}
