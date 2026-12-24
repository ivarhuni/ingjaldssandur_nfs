import * as T from 'three'

// Wool is drawn by where a point lies on its knitting. A mitten is knitted
// round, and its thumb is a piece of its own: where the round closes and where
// the thumb is sewn on, a triangle would run through the whole pattern at once
// and show it as a thin pale line. So every triangle lies on one piece only, and
// the points of a seam are there once for each side of it.

/** One piece of knitting: where a point lies on it, and how far it is round. */
export interface Piece {at:(x:number,y:number,z:number)=>readonly [number,number],round:number}

/** Gives a shape its 'place'. piece says which of the pieces a point belongs to. */
export function sew(g:T.BufferGeometry,pieces:readonly Piece[],piece:(x:number,y:number,z:number)=>number=()=>0) {
  const p=g.getAttribute('position'),n=p.count,ix=g.index!,index=new Uint32Array(ix.count),from:number[]=[],place:number[]=[],owner=new Uint8Array(n),made=new Map<number,number>()
  const at=(i:number,q:number)=>pieces[q].at(p.getX(i),p.getY(i),p.getZ(i))
  for(let i=0;i<n;i++){const q=owner[i]=piece(p.getX(i),p.getY(i),p.getZ(i));from.push(i);place.push(...at(i,q),0)}
  for(let t=0;t<ix.count;t+=3) {
    const k=[ix.getX(t),ix.getX(t+1),ix.getX(t+2)],q=owner[k[0]]===owner[k[1]]?owner[k[0]]:owner[k[2]],u=k.map(i=>at(i,q)[0]),most=Math.max(...u),{round}=pieces[q]
    k.forEach((i,j)=>{
      const turn=most-u[j]>round/2?1:0
      if(owner[i]===q&&!turn){index[t+j]=i;return}
      const key=(i*2+turn)*pieces.length+q
      let c=made.get(key)
      if(c===undefined){made.set(key,c=from.length);from.push(i);place.push(u[j]+turn*round,at(i,q)[1],0)}
      index[t+j]=c
    })
  }
  for(const name of Object.keys(g.attributes)) {
    const a=g.getAttribute(name),s=a.itemSize,to=new Float32Array(from.length*s)
    from.forEach((i,j)=>{for(let e=0;e<s;e++)to[j*s+e]=a.getComponent(i,e)})
    g.setAttribute(name,new T.BufferAttribute(to,s))
  }
  g.setAttribute('place',new T.BufferAttribute(new Float32Array(place),3));g.setIndex(new T.BufferAttribute(index,1))
  return g
}
