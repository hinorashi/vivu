export const providers={vivu:'Vi Vu',vr360:'VR360',starglobal:'StarGlobal'};
export const confidenceLabels={confirmed:'Đã đối chiếu',approximate:'Ước lượng',unverified:'Cần xác minh'};
export const relationLabels={
  depicts:'Thể hiện địa điểm',nearby:'Cùng khu vực',appearance_reference:'Tham khảo hình dáng',part_of:'Thuộc tour'
};
const bases={
  vr360:'https://vr360.com.vn/projects/ditich-langkimlien-vr360/',
  starglobal:'https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/'
};
const normalize=text=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/gi,'d').toLowerCase();
const required=(value,name)=>{if(typeof value!=='string'||!value.trim()||/[\u0000-\u001f]/.test(value))throw new Error(`${name} không hợp lệ.`);};

export function createPlaceGraph(data) {
  if (data.version!==1||!Array.isArray(data.nodes)||!Array.isArray(data.edges)) throw new Error('Định dạng graph không hợp lệ.');
  const index=new Map(), adjacency=new Map(), edgeIds=new Set();
  for (const node of data.nodes) {
    required(node.id,'ID node'); required(node.label,'Tên node');
    if (index.has(node.id)) throw new Error(`Trùng node ${node.id}.`);
    if (!['place','capture','tour'].includes(node.kind)||!Object.hasOwn(providers,node.provider)
      ||(node.kind==='place')!==(node.provider==='vivu')) throw new Error(`Loại node ${node.id} không hợp lệ.`);
    if (node.position!==null && (!Array.isArray(node.position)||node.position.length!==2
      ||!node.position.every(Number.isFinite)||Math.abs(node.position[0])>180||Math.abs(node.position[1])>90)) {
      throw new Error(`GPS ${node.id} không hợp lệ.`);
    }
    if (node.kind!=='place') {
      const url=new URL(node.url), base=new URL(bases[node.provider]);
      if (url.origin!==base.origin||url.pathname!==base.pathname||url.username||url.password) throw new Error(`URL ${node.id} không hợp lệ.`);
      if (node.kind==='capture') {
        required(node.captureId,'ID điểm chụp');
        if (node.id!==`${node.provider}:${node.captureId}`||![true,false,null].includes(node.aerial)
          ||(node.provider==='vr360'?url.hash!==`#${node.captureId}`||url.search!==''
            :url.searchParams.get('startscene')!==node.captureId||url.hash!=='')) throw new Error(`Deep-link ${node.id} không hợp lệ.`);
      }
    } else {
      required(node.placeId,'ID địa điểm');
      if (node.id!==`vivu:${node.placeId}`||!['photo_pin','landmark'].includes(node.role)||node.position===null) throw new Error(`Địa điểm ${node.id} không hợp lệ.`);
    }
    const copy=Object.freeze({...node,position:node.position?Object.freeze([...node.position]):null});
    index.set(node.id,copy); adjacency.set(node.id,[]);
  }
  const edges=data.edges.map(edge=>{
    for (const field of ['id','source','target','evidence','sourceFile','sourceLocator']) required(edge[field],field);
    if (edgeIds.has(edge.id)||!index.has(edge.source)||!index.has(edge.target)
      ||!Object.hasOwn(relationLabels,edge.relation)||!Object.hasOwn(confidenceLabels,edge.confidence)
      ||!['EXTRACTED','INFERRED'].includes(edge.method)) throw new Error(`Quan hệ ${edge.id} không hợp lệ.`);
    const source=index.get(edge.source),target=index.get(edge.target);
    if (edge.relation==='part_of' ? source.kind!=='capture'||target.kind!=='tour'||source.provider!==target.provider
      : source.kind!=='place'||target.kind!=='capture') throw new Error(`Hai đầu quan hệ ${edge.id} không hợp lệ.`);
    edgeIds.add(edge.id);
    const copy=Object.freeze({...edge});
    adjacency.get(edge.source).push(copy); adjacency.get(edge.target).push(copy);
    return copy;
  });
  const get=id=>{
    if (!index.has(id)) throw new Error(`Không tìm thấy node ${id}.`);
    return index.get(id);
  };
  const neighbors=id=>{
    get(id);
    return adjacency.get(id).map(edge=>({edge,node:get(edge.source===id?edge.target:edge.source)}));
  };
  return Object.freeze({
    nodes:Object.freeze([...index.values()]),edges:Object.freeze(edges),get,neighbors,
    search(query='') {
      const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
      return [...index.values()].filter(node=>terms.every(term=>normalize(`${node.id} ${node.label}`).includes(term)));
    },
    references(placeId) {
      const id=`vivu:${placeId}`;
      if (get(id).kind!=='place') throw new Error('Cần ID địa điểm Vi Vu.');
      return neighbors(id).filter(item=>item.node.kind==='capture')
        .sort((a,b)=>a.node.provider.localeCompare(b.node.provider)||a.node.label.localeCompare(b.node.label,'vi',{numeric:true}));
    },
    path(from,to) {
      get(from);get(to);
      const queue=[from],seen=new Map([[from,null]]);
      for (let i=0;i<queue.length;i++) {
        const id=queue[i];
        if (id===to) {
          const nodes=[get(id)],pathEdges=[];
          let cursor=id;
          while (seen.get(cursor)) {
            const previous=seen.get(cursor);
            pathEdges.unshift(previous.edge);nodes.unshift(get(previous.id));cursor=previous.id;
          }
          return {nodes,edges:pathEdges};
        }
        for (const {edge,node} of neighbors(id)) if (!seen.has(node.id)) {
          seen.set(node.id,{id,edge});queue.push(node.id);
        }
      }
      return null;
    }
  });
}

export function buildPlaceGraph(places,vr360,starglobal,curation) {
  if (curation.version!==1||!Array.isArray(curation.mappings)) throw new Error('Danh mục ánh xạ không hợp lệ.');
  const nodes=places.map(place=>({
    id:`vivu:${place.id}`,kind:'place',provider:'vivu',placeId:place.id,label:place.name,
    position:place.position,role:place.photoUrl?'photo_pin':'landmark',note:place.note
  }));
  const edges=new Map(),catalogs={vr360:{data:vr360,items:vr360.nodes},starglobal:{data:starglobal,items:starglobal.scenes}};
  function connect(source,target,relation,attributes) {
    const id=`${source}|${relation}|${target}`;
    edges.set(id,{id,source,target,relation,...attributes});
  }
  for (const [provider,{data,items}] of Object.entries(catalogs)) {
    nodes.push({id:`tour:${provider}`,kind:'tour',provider,label:providers[provider],url:bases[provider],position:null});
    const ids=new Set();
    for (const [i,capture] of items.entries()) {
      if (ids.has(capture.id)) throw new Error(`Trùng điểm chụp ${provider}:${capture.id}.`);
      ids.add(capture.id);
      const url=new URL(bases[provider]);
      if (provider==='vr360') url.hash=capture.id; else url.searchParams.set('startscene',capture.id);
      const id=`${provider}:${capture.id}`;
      nodes.push({id,kind:'capture',provider,captureId:capture.id,label:capture.title||capture.id,
        position:capture.position,aerial:capture.aerial,retrieved:data.retrieved,url:url.href});
      connect(id,`tour:${provider}`,'part_of',{confidence:'confirmed',method:'EXTRACTED',
        sourceFile:provider==='vr360'?'assets/panoramas.json':'assets/starglobal-scenes.json',
        sourceLocator:`${provider==='vr360'?'nodes':'scenes'}[${i}]`,
        evidence:'Điểm chụp có trong danh mục công khai của tour; GPS không phải tâm công trình.'});
    }
  }
  for (const place of places.filter(place=>place.tour360)) {
    const id=new URL(place.tour360).hash.slice(1);
    connect(`vivu:${place.id}`,`vr360:${id}`,place.tourRelation??'depicts',{
      confidence:'approximate',method:'EXTRACTED',sourceFile:'src/places.js',sourceLocator:`${place.id}.tour360`,
      evidence:'Liên kết tour có sẵn trong danh mục Vi Vu; việc trích xuất liên kết không tự xác nhận mọi chi tiết trong ảnh.'
    });
  }
  const curatedEdges=new Set();
  for (const [i,mapping] of curation.mappings.entries()) {
    const catalog=catalogs[mapping.provider];
    if (!catalog||!places.some(place=>place.id===mapping.place)) throw new Error(`Ánh xạ ${i} không có địa điểm hoặc tour.`);
    if (!!mapping.scenes===!!mapping.prefix) throw new Error(`Ánh xạ ${i} phải chọn scenes hoặc prefix.`);
    const scenes=mapping.scenes||catalog.items.filter(item=>item.id.startsWith(mapping.prefix)).map(item=>item.id);
    if (!Array.isArray(scenes)||!scenes.length) throw new Error(`Ánh xạ ${i} không khớp điểm chụp.`);
    for (const scene of scenes) {
      const key=`${mapping.place}|${mapping.provider}:${scene}|${mapping.relation}`;
      if (curatedEdges.has(key)) throw new Error(`Trùng ánh xạ ${key}.`);
      curatedEdges.add(key);
      connect(`vivu:${mapping.place}`,`${mapping.provider}:${scene}`,mapping.relation,{
        confidence:mapping.confidence,method:mapping.method,evidence:mapping.evidence,
        sourceFile:'assets/place-links.json',sourceLocator:`mappings[${i}]`
      });
    }
  }
  const result={version:1,note:'Graph tham chiếu, không phải bản đồ đo đạc. EXTRACTED/INFERRED chỉ cách tạo quan hệ, không thay thế mức chắc chắn.',
    nodes,edges:[...edges.values()]};
  createPlaceGraph(result);
  return result;
}
