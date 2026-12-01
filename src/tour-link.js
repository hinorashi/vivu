// VR360 (Pano2VR) ignores the #nodeNN start node: its "BẮT ĐẦU THAM QUAN" cover always opens
// node66 and the skin rewrites the hash. A hashchange after the tour has started does jump, so
// keep one named tab and, on later clicks, send a hash that is always new (#nodeNN,vivuK).
export function tourOpener(open=(url,name)=>window.open(url,name)) {
  let tab=null, jumps=0;
  return url=>{
    const [base,node]=url.split('#');
    if (tab && !tab.closed && node) {
      tab.location.href=`${base}#${node},vivu${++jumps}`;
      tab.focus();
    } else tab=open(url,'vivu-vr360');
    return tab;
  };
}

export const openTour=tourOpener();
