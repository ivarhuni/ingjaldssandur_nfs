import * as T from 'three'

/** Every triangle of a shape, indexed or not, as the numbers of its three corners. */
export function facets(g:T.BufferGeometry, visit:(a:number, b:number, c:number, face:number)=>void) {
  const {index}=g, n=index ? index.count : g.attributes.position.count
  for(let i=0;i+2<n;i+=3)visit(index ? index.getX(i) : i,index ? index.getX(i+1) : i+1,index ? index.getX(i+2) : i+2,i/3)
}
export const triangleCount=(g:T.BufferGeometry)=>(g.index?.count ?? g.attributes.position.count)/3
