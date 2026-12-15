// A uniform Catmull–Rom spline over cross sections. Both the aluminium
// body and the rider's suit reuse a full ring of vertices at the same t.
// Cache the latest ring, so an inlay can use the same sampler as the shell.
export function loft(samples: readonly number[][]) {
  let last=NaN
  let section:number[]=[]
  return (t:number)=>{
    if(t===last)return section
    last=t
    const i=Math.min(samples.length-2,Math.floor(t))
    const v=t-i, a=samples[Math.max(0,i-1)], b=samples[i]
    const c=samples[i+1], d=samples[Math.min(i+2,samples.length-1)]
    section=b.map((value,k)=>{
      const p=(c[k]-a[k])*.5, q=(d[k]-value)*.5
      return value+v*(p+v*(3*(c[k]-value)-2*p-q+v*(2*(value-c[k])+p+q)))
    })
    return section
  }
}
