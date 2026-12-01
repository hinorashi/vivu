export function inside([x, z], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit;
  }

  return hit;
}

export function distanceToRing([x,z],ring) {
  let distance=Infinity;
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length],dx=c-a,dz=d-b,length2=dx*dx+dz*dz;
    const t=length2?Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/length2)):0;
    distance=Math.min(distance,Math.hypot(x-a-t*dx,z-b-t*dz));
  }
  return distance;
}
