import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { modelBuilder } from './builder.js';

export const personRoles=['walker','guide','seated','photographer','vendor'];
const styles={
  'ao-dai':{shirt:'#ed9eae',trousers:'#f4ead7',hairStyle:'long',outfit:'ao-dai',shoes:'#6e4249',height:1},
  'boy-cap':{shirt:'#c95745',trousers:'#394e73',hairStyle:'short',hat:'cap',shorts:true,shoes:'#ece4ce',height:.72,child:true},
  'boy-overalls':{shirt:'#e8be62',trousers:'#517e99',hairStyle:'spiky',outfit:'overalls',shoes:'#a5473d',height:.78,child:true},
  'girl-pigtails':{shirt:'#f29c8f',trousers:'#417f82',hairStyle:'pigtails',outfit:'skirt',shorts:true,shoes:'#a74d61',height:.71,child:true},
  'girl-bob':{shirt:'#edc66d',trousers:'#edc66d',hairStyle:'bob',outfit:'skirt',shorts:true,shoes:'#f1e7d4',height:.77,child:true},
  'young-man-street':{shirt:'#343f49',trousers:'#3b526e',hairStyle:'spiky',outfit:'jacket',glasses:'sun',shoes:'#eee8d8',height:1.04},
  'young-man-casual':{shirt:'#62a09b',trousers:'#d3c4a4',hairStyle:'short',outfit:'jacket',headphones:true,bag:true,shoes:'#f4ecde',height:1.02},
  'young-woman-skirt':{shirt:'#b9a2c9',trousers:'#696a91',hairStyle:'long',outfit:'skirt',shorts:true,bag:true,shoes:'#eee5d9',height:.98},
  'young-woman-jeans':{shirt:'#cf815b',trousers:'#5c7e9c',hairStyle:'ponytail',outfit:'jacket',bag:true,shoes:'#f1e6d3',height:1},
  'elder-man':{shirt:'#b3a38b',trousers:'#625c50',hair:'#babbb2',hairStyle:'short',outfit:'vest',glasses:'clear',elder:true,height:.96},
  'elder-woman':{shirt:'#997b9d',trousers:'#46494d',hair:'#c9c8bc',hairStyle:'bun',outfit:'scarf',elder:true,height:.93},
  soldier:{shirt:'#64774c',trousers:'#4d603e',hairStyle:'short',hat:'uniform',outfit:'uniform',height:1.02},
  doctor:{shirt:'#eeeede',trousers:'#719a96',hairStyle:'bob',outfit:'doctor',shoes:'#e1e2d5',height:1},
  farmer:{shirt:'#967152',trousers:'#464f57',hairStyle:'short',hat:'conical',outfit:'scarf',height:.98},
  security:{shirt:'#55705a',trousers:'#354e43',hairStyle:'short',hat:'uniform',outfit:'uniform',height:1.04},
  'vendor-cap':{shirt:'#568a7c',trousers:'#384b54',hairStyle:'short',hat:'cap',hatColor:'#456f68',apron:'#e9d9b5',outfit:'vendor',shoes:'#51453b',height:1},
  'vendor-conical':{shirt:'#c59a4f',trousers:'#5b685b',hairStyle:'short',hat:'conical',apron:'#9f5947',outfit:'vendor',scarf:true,shoes:'#59443a',height:.97},
  'vendor-scarf':{shirt:'#bd7180',trousers:'#4d5f66',hairStyle:'bun',headscarf:'#e6c77a',apron:'#7e4e58',outfit:'vendor',shoes:'#5a4140',height:.98}
};
export const vendorVariants=['vendor-cap','vendor-conical','vendor-scarf'];
export const personVariants=['classic',...Object.keys(styles)];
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

export function createPerson(role='walker',variant='classic') {
  if(!personRoles.includes(role))throw new Error('Nhóm người tham quan không hợp lệ.');
  if(!personVariants.includes(variant))throw new Error('Mẫu người tham quan không hợp lệ.');
  const style=styles[variant];
  const root=new T.Group();root.name=role;
  root.userData.variant=variant;
  root.userData.stride=style?.elder ? .24 : style?.outfit==='ao-dai' ? .28 : .4;
  // Keep the seat at its existing height; standing children use shorter proportions.
  if(style&&role!=='seated')root.scale.setScalar(style.height);
  const seated=role==='seated',skin='#f2cfb3',hair=style?.hair??'#34332f',trousers=style?.trousers??(seated?'#655b70':'#465563');
  const shirt=style?.shirt??{walker:'#7eafba',guide:'#bd5543',seated:'#d2ad71',photographer:'#e4ddc8',vendor:'#6a8f75'}[role];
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
    part(skin,new T.SphereGeometry(.12,10,7).scale(style?.child?1.13:1,style?.child?1.25:1.15,.94),0,head,.006);
    const hairCap=new T.SphereGeometry(.123,10,6,0,Math.PI*2,0,Math.PI*.52);
    if(style)hairCap.scale(style.child?1.15:1.02,style.child?1.15:1.02,1.02);
    part(hair,hairCap,0,head+.015,0);
    part(skin,new T.SphereGeometry(.029,6,4),0,head-.01,.119);
    for(const x of [-.045,.045])box(hair,x,head+.018,.112,.021,.018,.012);
    if(!style&&role!=='guide') {
      part(role==='photographer'?'#537d70':'#e0c989',new T.CylinderGeometry(.125,.14,.08,12),0,head+.13,0);
      part('#d9c99e',new T.CylinderGeometry(.2,.2,.018,16),0,head+.096,.018);
    }
    if(!style&&role==='walker') {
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
    if(style) {
      if(['long','bob'].includes(style.hairStyle)) {
        part(hair,new T.SphereGeometry(.125,8,6).scale(1,style.hairStyle==='long'?2:1.1,.52),0,head-.11,-.065);
        for(const x of [-.106,.106])box(hair,x,head-.065,-.006,.045,.18,.09);
      }
      if(['bun','ponytail'].includes(style.hairStyle)) {
        part(hair,new T.SphereGeometry(.085,8,6),0,head+.02,-.12);
        if(style.hairStyle==='ponytail')beam(hair,[0,head,-.14],[0,head-.28,-.19],.06);
      }
      if(style.hairStyle==='pigtails')for(const side of [-1,1]) {
        part(hair,new T.SphereGeometry(.08,8,6).scale(.7,1.5,.8),side*.14,head-.06,-.035);
        box('#d95f77',side*.14,head+.025,.005,.075,.035,.025);
      }
      if(style.hairStyle==='spiky')for(const x of [-.07,0,.07])
        part(hair,new T.ConeGeometry(.045,.1,5),x,head+.14,0);
      if(style.hat==='cap') {
        part(style.hatColor??'#7b3949',new T.SphereGeometry(.14,10,6,0,Math.PI*2,0,Math.PI/2),0,head+.02,0);
        box(style.hatColor??'#7b3949',0,head+.025,.13,.22,.025,.17);
      }
      if(style.hat==='conical')part('#d5bc7f',new T.ConeGeometry(.28,.18,16),0,head+.19,0);
      if(style.hat==='uniform') {
        part(shirt,new T.CylinderGeometry(.145,.135,.09,12),0,head+.13,0);
        box('#383e36',0,head+.092,.125,.23,.023,.14);
        box('#b7a24f',0,head+.13,.142,.037,.04,.012);
      }
      if(style.headscarf) {
        part(style.headscarf,new T.SphereGeometry(.13,10,6,0,Math.PI*2,0,Math.PI*.58).scale(1.04,1.03,.96),0,head+.018,0);
        for(const side of [-1,1])box(style.headscarf,side*.105,head-.1,-.005,.055,.22,.07);
        box('#c59b4f',0,head-.015,.126,.19,.025,.018);
      }
      if(style.glasses) {
        for(const x of [-.052,.052]) {
          box('#3c4143',x,head+.018,.12,.085,.053,.016);
          if(style.glasses==='clear')box('#a9c2bc',x,head+.02,.132,.066,.034,.008);
        }
        box('#3c4143',0,head+.02,.13,.035,.012,.014);
      }
      if(style.headphones) {
        part('#d8b568',new T.TorusGeometry(.144,.018,5,12,Math.PI),0,head+.015,0);
        for(const x of [-.143,.143])box('#394752',x,head,0,.055,.105,.075);
      }
      if(['jacket','vest','doctor'].includes(style.outfit)) {
        box('#eee5ce',0,shoulder-.19,.124,.15,.36,.016);
        for(const x of [-.13,.13])box(shirt,x,shoulder-.32,.145,.09,.13,.025);
        for(const side of [-1,1])beam('#e7d9bc',[side*.07,shoulder,.14],[side*.025,shoulder-.17,.148],.015);
      }
      if(style.outfit==='overalls') {
        box(trousers,0,shoulder-.27,.13,.26,.27,.026);
        for(const x of [-.13,.13]) {
          box(trousers,x,shoulder-.1,.13,.047,.29,.026);
          box('#d6b66e',x,shoulder-.21,.149,.022,.025,.008);
        }
      }
      if(style.outfit==='skirt') {
        part(trousers,new T.CylinderGeometry(.17,.255,.3,12).scale(1,1,.72),0,hip-.06,0);
        for(const x of [-.14,-.07,0,.07,.14])box('#d8c6b5',x,hip-.13,.17,.009,.12,.008);
      }
      if(style.outfit==='ao-dai') {
        box(shirt,0,shoulder+.025,0,.145,.09,.14);
        for(let i=0;i<5;i++)part('#f6dcb1',new T.SphereGeometry(.019,5,4),.09,shoulder-.13-i*.08,.128);
      }
      if(style.outfit==='scarf') {
        for(const x of [-.075,.075])box('#c7bba3',x,shoulder-.12,.136,.065,.3,.018);
        for(let i=0;i<5;i++)box('#68716c',0,shoulder-.02-i*.055,.15,.22,.017,.012);
      }
      if(style.outfit==='uniform') {
        for(const x of [-.125,.125]) {
          box('#b7a24f',x,shoulder+.007,0,.11,.022,.17);
          box(shirt,x,shoulder-.2,.13,.095,.105,.025);
          box('#d3bf70',x,shoulder-.16,.148,.085,.013,.012);
        }
        for(let i=0;i<4;i++)box('#c5b05c',0,shoulder-.13-i*.09,.13,.018,.02,.014);
        box('#373c35',0,hip+.08,.135,.33,.045,.02);
        box('#d3bf70',0,hip+.08,.15,.065,.05,.016);
        if(variant==='security') {
          for(const x of [-.055,.055])box('#a34c43',x,shoulder-.035,.13,.055,.05,.02);
          box('#303f3c',-.14,shoulder-.21,.17,.085,.13,.06);
          beam('#303f3c',[-.16,shoulder-.15,.17],[-.16,shoulder+.015,.17],.009);
          box('#a9b5a3',-.14,shoulder-.19,.205,.05,.025,.01);
          box('#c1ac61',.125,shoulder-.1,.149,.065,.055,.015);
        }
      }
      if(style.outfit==='vendor') {
        for(const x of [-.1,.1])box(style.apron,x,shoulder-.025,.14,.038,.45,.025);
        box(style.apron,0,hip+.02,.145,.28,.5,.026);
        box('#eadfc4',0,shoulder-.18,.165,.17,.13,.018);
        for(const x of [-.055,.055])box('#eadfc4',x,hip+.07,.164,.075,.025,.012);
        if(style.scarf) {
          box('#eee3c4',-.055,shoulder+.01,.14,.08,.22,.022);
          box('#eee3c4',.055,shoulder-.04,.14,.08,.22,.022);
        }
      }
      if(style.outfit==='doctor') {
        for(const x of [-.13,.13])box(shirt,x,hip-.04,.02,.12,.27,.25);
        for(const side of [-1,1])beam('#4d5a5a',[side*.085,shoulder,.14],[side*.09,shoulder-.25,.16],.013);
        beam('#4d5a5a',[-.09,shoulder-.25,.16],[0,shoulder-.3,.17],.013);
        beam('#4d5a5a',[.09,shoulder-.25,.16],[0,shoulder-.3,.17],.013);
        part('#76aeb9',new T.SphereGeometry(.033,7,5).scale(1,1,.3),0,shoulder-.31,.18);
        box('#75a9b5',.14,shoulder-.14,.155,.06,.085,.012);
      }
      if(style.bag) {
        beam('#d7ba8a',[-.18,shoulder,.14],[.22,hip+.04,.17],.024);
        box('#b68b65',.22,hip+.04,.08,.17,.21,.17);
        box('#d7ba8a',.22,hip+.08,.172,.12,.018,.016);
      }
      if(style.elder)for(const x of [-.048,.048])box(hair,x,head+.052,.117,.05,.014,.014);
    }
  });
  if(style?.outfit==='ao-dai')for(const [name,z] of [['front',.17],['back',-.17]])
    joint(`tunic-${name}`,root,[0,hip+.08,z],({box})=>box(shirt,0,-.33,0,.29,.66,.025));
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
      beam(style?.shorts?skin:trousers,[0,0,0],[0,-calf,0],.064);
    });
    joint(`${name}-foot`,shin,[0,-calf,0],({box})=>{
      box(style?.shoes??'#46443e',0,-.005,.052,.145,.11,.26);
      box('#d5ccba',0,-.05,.052,.15,.018,.27);
    });
    joint(`${name}-arm`,root,[side*.235,shoulder,0],({beam,part,box})=>{
      const camera=role==='photographer',guide=role==='guide'&&side===1;
      const elbow=camera?[side*.045,-.18,.2]:guide?[.05,-.08,.14]:role==='vendor'?[side*.02,-.17,.17]:[side*.035,-.29,0];
      const hand=camera?[-side*.135,.12,.32]:guide?[.055,.15,.29]:role==='vendor'?[side*.02,-.25,.42]:[side*.025,-.55,.055];
      beam(shirt,[0,0,0],elbow,.068);
      beam(style&&['doctor','uniform','jacket'].includes(style.outfit)?shirt:skin,elbow,hand,.047);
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

export function posePerson(root,role,phase,{ stride = root.userData.stride??.4 }={}) {
  if(role==='walker')for(const [name,sign] of [['left',1],['right',-1]]) {
    const swing=Math.sin(phase)*sign*stride,knee=Math.max(0,-Math.sin(phase)*sign)*.48*(stride/.4);
    root.getObjectByName(`${name}-thigh`).rotation.x=swing;
    root.getObjectByName(`${name}-shin`).rotation.x=knee;
    root.getObjectByName(`${name}-foot`).rotation.x=-swing-knee;
    root.getObjectByName(`${name}-arm`).rotation.x=-swing*.8;
  }
  if(root.userData.variant==='ao-dai') {
    root.getObjectByName('tunic-front').rotation.x=-.04-Math.max(0,Math.sin(phase))*.32;
    root.getObjectByName('tunic-back').rotation.x=.04+Math.max(0,-Math.sin(phase))*.32;
  }
  if(role==='guide') {
    root.getObjectByName('left-arm').rotation.x=-.5+Math.sin(phase)*.12;
    root.getObjectByName('right-arm').rotation.z=Math.sin(phase*.7)*.055;
  }
}
