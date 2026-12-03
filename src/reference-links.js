import { openTour } from './tour-link.js';
import { confidenceLabels, providers, relationLabels } from './place-graph.js';

export function captureLink(node) {
  const link=document.createElement('a');
  link.textContent=`${providers[node.provider]} · ${node.label} ↗`;
  link.href=node.url;link.target='_blank';link.rel='noopener noreferrer';
  if (node.provider==='vr360') {
    link.target='vivu-vr360';link.rel='noreferrer';
    link.title='Trong tab 360°, bấm “Bắt đầu tham quan” rồi bấm lại liên kết để tới đúng điểm.';
    link.onclick=event=>{if(openTour(node.url))event.preventDefault();};
  }
  return link;
}

// Các góc StarGlobal cùng tên chỉ khác số cuối ("… 1", "… 2"; danh mục gốc có nhãn lỡ thừa ")"); gom lại để hiển thị gọn.
export function groupReferences(references) {
  const groups=new Map();
  for (const {node,edge} of references) {
    const match=/^(.*\S)\s+(\d+)\)?$/.exec(node.label);
    const key=`${node.provider}|${match?match[1]:node.label}`;
    if (!groups.has(key)) groups.set(key,{provider:node.provider,stem:match?match[1]:node.label,items:[]});
    groups.get(key).items.push({node,edge,number:match?match[2]:null});
  }
  return [...groups.values()];
}

const referenceNote=edge=>`${relationLabels[edge.relation]} · ${confidenceLabels[edge.confidence]}`;

// Nhóm nhiều góc là một mục thu gọn/mở rộng để danh sách nguồn không đẩy khung Chi tiết quá cao.
export function referenceItem(group) {
  const li=document.createElement('li'),note=document.createElement('small');
  if (group.items.length===1) {
    const [{node,edge}]=group.items;
    note.textContent=referenceNote(edge);
    li.append(captureLink(node),note);li.title=edge.evidence;
    return li;
  }
  const panel=document.createElement('details'),summary=document.createElement('summary'),
    title=document.createElement('span'),count=document.createElement('span'),chips=document.createElement('span');
  title.className='reference-group-title';title.textContent=`${providers[group.provider]} · ${group.stem}`;
  count.className='reference-group-count';count.textContent=`${group.items.length} góc`;
  summary.append(title,count);
  note.textContent=[...new Set(group.items.map(({edge})=>referenceNote(edge)))].join(' / ');
  chips.className='reference-chips';
  for (const {node,edge,number} of group.items) {
    const link=captureLink(node);
    link.setAttribute('aria-label',link.textContent.replace(/ ↗$/,''));
    link.textContent=number??node.label;
    if (!link.title) link.title=edge.evidence;
    chips.append(link);
  }
  panel.append(summary,note,chips);
  li.className='reference-group';
  li.append(panel);
  return li;
}
