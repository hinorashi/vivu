import { MathUtils } from 'three';

export function createSceneGrowth({
  duration=560,
  sink=.55,
  reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
}={}) {
  let items=[];

  function add(objects,now=performance.now()){
    const roots=Array.from(objects).filter(root=>root?.isObject3D&&!items.some(item=>item.root===root));
    if(reducedMotion)return false;
    roots.forEach((root,index)=>{
      const targetScaleY=root.scale.y,targetY=root.position.y;
      root.scale.y=targetScaleY*.015;
      root.position.y=targetY-sink;
      items.push({
        root,
        targetScaleY,
        targetY,
        start:now+Math.min(index*7,140)
      });
    });
    return roots.length>0;
  }

  function update(now=performance.now()){
    if(!items.length)return false;
    items=items.filter(item=>{
      const progress=MathUtils.clamp((now-item.start)/duration,0,1);
      const eased=1-Math.pow(1-progress,3);
      item.root.scale.y=MathUtils.lerp(item.targetScaleY*.015,item.targetScaleY,eased);
      item.root.position.y=MathUtils.lerp(item.targetY-sink,item.targetY,eased);
      if(progress<1)return true;
      item.root.scale.y=item.targetScaleY;
      item.root.position.y=item.targetY;
      return false;
    });
    return true;
  }

  return {add,update,get active(){return items.length;}};
}
