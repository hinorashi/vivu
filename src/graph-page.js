import data from '../assets/place-graph.json';
import { createPlaceGraph,providers,confidenceLabels,relationLabels } from './place-graph.js';
import { captureLink } from './reference-links.js';

const $=selector=>document.querySelector(selector);
const element=(tag,text,className)=>{
  const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;
};
function start() {
  const graph=createPlaceGraph(data), filters=$('#filters'),results=$('#results');
  const params=new URLSearchParams(location.search);
  let selected=params.get('node')||(params.has('place')?`vivu:${params.get('place')}`:'vivu:model/ho-phun-nuoc');
  graph.get(selected);
  function matchingEdges(node) {
    return graph.neighbors(node.id).filter(({edge,node:other})=>edge.relation!=='part_of'
      &&(!$('#provider').value||node.provider===$('#provider').value||other.provider===$('#provider').value)
      &&(!$('#confidence').value||edge.confidence===$('#confidence').value));
  }
  function list() {
    const unmapped=$('#unmapped').checked;
    $('#confidence').disabled=$('#kind').disabled=unmapped;
    if(unmapped){$('#confidence').value='';$('#kind').value='place';}
    const matches=graph.search($('#search').value).filter(node=>{
      if ($('#kind').value&&node.kind!==$('#kind').value) return false;
      const links=matchingEdges(node);
      if (unmapped) return node.kind==='place'&&links.length===0;
      if ($('#confidence').value) return links.length>0;
      return !$('#provider').value||node.provider===$('#provider').value||links.length>0;
    });
    results.replaceChildren();
    for (const node of matches) {
      const button=element('button',node.label);button.type='button';button.dataset.node=node.id;
      button.setAttribute('aria-current',String(selected===node.id));
      button.append(element('small',`${providers[node.provider]} · ${node.kind==='place'?`${graph.references(node.placeId).length} góc tham chiếu`:node.captureId||'Danh mục tour'}`));
      button.onclick=()=>select(node.id);
      const item=element('li');item.append(button);results.append(item);
    }
    const count=graph.nodes.filter(node=>node.kind==='place'&&graph.references(node.placeId).length===0).length;
    $('#graph-status').textContent=`${matches.length} kết quả · ${graph.nodes.length} node · ${graph.edges.length} quan hệ · ${count} điểm Vi Vu chưa ánh xạ. Bộ lọc chỉ áp dụng danh sách; node đã chọn luôn hiện đầy đủ bằng chứng.`;
  }
  function diagram(node,neighbors) {
    const svg=$('#graph'),ns='http://www.w3.org/2000/svg',limit=24,visible=neighbors.slice(0,limit);
    svg.replaceChildren();
    const grouped={vivu:[],vr360:[],starglobal:[]}, positions=new Map();
    for (const item of [node,...visible.map(item=>item.node)]) if (!grouped[item.provider].some(other=>other.id===item.id))grouped[item.provider].push(item);
    for (const [col,provider] of Object.keys(grouped).entries()) for(const [row,item] of grouped[provider].entries()) {
      positions.set(item.id,{x:160+col*330,y:44+row*62});
    }
    const height=50+Math.max(...Object.values(grouped).map(items=>items.length))*62;
    svg.setAttribute('viewBox',`0 0 1000 ${height}`);
    for (const {node:other,edge} of visible) {
      const a=positions.get(node.id),b=positions.get(other.id),path=document.createElementNS(ns,'path');
      path.setAttribute('d',a.x===b.x?`M${a.x-140},${a.y} C${a.x-170},${a.y} ${b.x-170},${b.y} ${b.x-140},${b.y}`
        :`M${a.x},${a.y} C${(a.x+b.x)/2},${a.y} ${(a.x+b.x)/2},${b.y} ${b.x},${b.y}`);
      const title=document.createElementNS(ns,'title');title.textContent=`${relationLabels[edge.relation]} · ${confidenceLabels[edge.confidence]}`;
      path.append(title);svg.append(path);
    }
    for (const items of Object.values(grouped)) for (const item of items) {
      const {x,y}=positions.get(item.id),group=document.createElementNS(ns,'g'),rect=document.createElementNS(ns,'rect');
      group.setAttribute('class',`${item.provider}${item.id===selected?' selected':''}`);
      group.setAttribute('role','button');group.setAttribute('tabindex','0');group.setAttribute('aria-label',`${providers[item.provider]}: ${item.label}`);
      rect.setAttribute('x',x-140);rect.setAttribute('y',y-22);rect.setAttribute('width',280);rect.setAttribute('height',46);
      const title=document.createElementNS(ns,'title');title.textContent=item.label;
      const text=document.createElementNS(ns,'text');text.setAttribute('x',x-128);text.setAttribute('y',y-2);
      text.textContent=item.label.length>33?`${item.label.slice(0,32)}…`:item.label;
      const provider=document.createElementNS(ns,'text');provider.setAttribute('x',x-128);provider.setAttribute('y',y+15);provider.textContent=providers[item.provider];
      group.append(rect,title,text,provider);group.onclick=()=>select(item.id);
      group.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();select(item.id);}};
      svg.append(group);
    }
    $('#diagram-note').textContent=neighbors.length>limit?`Sơ đồ hiện ${limit}/${neighbors.length} quan hệ để dễ đọc; danh sách bên dưới có đầy đủ.`:'Sơ đồ chỉ thể hiện quan hệ, không thể hiện khoảng cách địa lý.';
  }
  function select(id) {
    selected=id;const node=graph.get(id),neighbors=graph.neighbors(id);
    $('#node-title').textContent=node.label;
    $('#node-note').textContent=node.kind==='capture'
      ?`${node.captureId} · ${node.position?`GPS điểm chụp: ${node.position.join(', ')}`:'Nguồn không công bố GPS'} · ${node.aerial===true?'Ảnh trên cao; không dùng làm tọa độ nhà.':node.aerial===false?'Ảnh mặt đất.':'Chưa phân loại mặt đất / trên cao.'} · Metadata ${node.retrieved}.`
      :node.note||'Danh mục điểm chụp của tour tham khảo.';
    const links=$('#node-links');links.replaceChildren();
    if (node.kind==='capture') links.append(captureLink(node));
    else {
      const link=element('a',node.kind==='place'?'Đến điểm này trong Vi Vu →':'Mở tour ↗');
      link.href=node.kind==='place'?`../?place=${encodeURIComponent(node.placeId)}`:node.url;
      if(node.kind==='tour'){link.target='_blank';link.rel='noopener noreferrer';}
      links.append(link);
    }
    const evidence=$('#evidence');evidence.replaceChildren();
    for (const {node:other,edge} of neighbors) {
      const li=element('li'),button=element('button',other.label);button.type='button';button.onclick=()=>select(other.id);
      li.append(button,element('span',relationLabels[edge.relation],'badge'),
        element('span',confidenceLabels[edge.confidence],`badge ${edge.confidence}`),
        element('p',edge.evidence),element('small',`${edge.method} · ${edge.sourceFile} · ${edge.sourceLocator}`));
      if(other.kind==='capture')li.append(captureLink(other));
      evidence.append(li);
    }
    if (!neighbors.length) evidence.append(element('li','Chưa có ánh xạ. Không tự suy ra nguồn từ điểm GPS gần nhất.'));
    diagram(node,neighbors);
    const query=new URLSearchParams({node:id});history.replaceState(null,'',`?${query}`);
    list();
  }
  filters.onsubmit=event=>event.preventDefault();filters.oninput=list;
  select(selected);
}
try {start();} catch(error) {
  console.error(error);$('#graph-status').textContent=`Không mở được graph: ${error.message}`;$('#graph-status').classList.add('error');
}
