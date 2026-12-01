import { openTour } from './tour-link.js';
import { providers } from './place-graph.js';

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
