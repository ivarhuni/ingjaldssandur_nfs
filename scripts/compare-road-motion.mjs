// node scripts/compare-road-motion.mjs original ship
// CPU-only comparison. The two takes share identical camera, clock, driver
// and traffic poses. Read uncompressed 8-bit luma from the gameplay frame.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {deepStrictEqual} from 'node:assert'
const dir=join(import.meta.dirname,'..','.studio','road-motion-probe'),labels=process.argv.slice(2)
if(!labels.length||labels.length>2||new Set(labels).size!==labels.length||labels.some(s=>!/^[a-z0-9-]{1,40}$/.test(s)))throw Error('Specify original and optionally ship')
const results={}
const sha={}
const r=x=>Math.round(x*10000)/10000
// Work only on the original road mesh. Evaluate a 32-point longitudinal
// lattice per interval on the actual rendered triangles, following the
// index order in road-surface.ts. Ignore vertical faces and outer toes.
function lattice(ribbon){
 const points=[]
 for(let row=0;row<ribbon.length-1;row++){
  const curr=ribbon[row],next=ribbon[row+1]
  if(curr.vertices.length!==11)throw Error('Unexpected frozen mesh')
  for(let j=0;j<32;j++){
   const t=(j+.5)/32,d=curr.d+(next.d-curr.d)*t
   for(let col=2;col<=7;col++){
    const n=col===2||col===7?8:16
    const a=curr.vertices[col],b=curr.vertices[col+1],c=next.vertices[col],e=next.vertices[col+1]
    for(let k=0;k<n;k++){
     const f=(k+.5)/n
     const p=a.map((v,i)=>f+t<=1?v+(b[i]-v)*f+(c[i]-v)*t:e[i]+(b[i]-e[i])*(1-t)+(c[i]-e[i])*(1-f))
     const width=curr.vertices[7][3]*(1-t)+next.vertices[7][3]*t
     points.push({x:p[0],y:p[1],z:p[2],d,edge:Math.abs(p[3])-width})
    }
   }
  }
 }
 return points
}
function pixel(p,m,masks){
 const {x,y,z}=p
 const w=m[3]*x+m[7]*y+m[11]*z+m[15]
 if(w<2)return -1
 const px=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w)*640-.5
 const py=(1+(m[1]*x+m[5]*y+m[9]*z+m[13])/w)*360-.5
 if(px<3||px>=1276||py<3||py>=716)return -1
 for(const b of masks)if(px>=b[0]&&py>=b[1]&&px<=b[2]&&py<=b[3])return -1
 return [px,py]
}
function read(y,p){
 const x=p[0]|0,v=p[1]|0,k=v*1280+x,fx=p[0]-x,fy=p[1]-v
 return (y[k]*(1-fx)+y[k+1]*fx)*(1-fy)+(y[k+1280]*(1-fx)+y[k+1281]*fx)*fy
}
function accumulator(){
 let sum=0,sq=0,n=0,bright=0,dark=0
 const hist=new Uint32Array(5101)
 return {
  add(a,b,c){
   // The centred difference suppresses steady changes, such as moving
   // into a shadow. Count sharp reversals separately from small changes.
   const y=b-(a+c)*.5
   sum+=Math.abs(y);sq+=y*y;n++;hist[Math.round(Math.abs(y)*10)]++
   if(b-Math.max(a,c)>8)bright++
   if(Math.min(a,c)-b>8)dark++
  },
  summary(){
   if(!n)throw Error('No projected samples')
   const q=x=>{let t=0;for(let i=0;i<hist.length;i++)if((t+=hist[i])>=n*x)return i/10}
   return {n,mean:r(sum/n),rms:r(Math.sqrt(sq/n)),p95:q(.95),p99:q(.99),brightPercent:r(100*bright/n),darkPercent:r(100*dark/n)}
  }
 }
}
for(const id of ['bridge','turn','wet']){
 const dirs=labels.map(l=>join(dir,l,id))
 const sets=dirs.map(d=>JSON.parse(readFileSync(join(d,'frames.json'))))
 const ref=sets[0],frames=ref.frames
 for(const [i,l] of labels.entries()){
  sha[l]??=sets[i].sha
  deepStrictEqual(sha[l],sets[i].sha)
 }
 const points=lattice(ref.ribbon)
 const groups=['road','near','far','margin','shoulder']
 const stats=sets.map(()=>Object.fromEntries(groups.map(k=>[k,accumulator()])))
 const changes=Object.fromEntries(groups.map(k=>[k,accumulator()]))
 const delta={},trajectory={}
 for(const s of sets){
  for(const k of ['count','hz','width','height','s','cars','seed'])deepStrictEqual(s[k],ref[k])
  // These are the actual sampled vertices, excluding the outer skirts.
  const surface=r=>r.map(q=>[q.d,q.vertices.slice(2,9)])
  deepStrictEqual(surface(s.ribbon),surface(ref.ribbon))
  if(s.count!==96||s.hz!==60||s.width!==1280||s.height!==720)throw Error('Resolution or cadence')
  for(let i=0;i<s.count;i++){
   deepStrictEqual(s.frames[i].state,frames[i].state)
   deepStrictEqual(s.frames[i].masks,frames[i].masks)
   if(i&&Math.abs(s.frames[i].state.clock-s.frames[i-1].state.clock-1/60)>1e-9)throw Error('Clock step')
  }
 }
 const range=fn=>{const v=frames.map(fn);return [r(Math.min(...v)),r(Math.max(...v))]}
 trajectory.distance=range(f=>f.state.grid[0][0]);trajectory.speedKmh=range(f=>f.state.grid[0][2]*3.6)
 trajectory.steer=range(f=>f.state.grid[0][3]);trajectory.impact=range(f=>f.state.impact)
 trajectory.cameraFov=range(f=>f.state.fov)
 trajectory.lateral=range(f=>f.state.grid[0][1])
 if(sets.length===2)for(const k of ['camera','shadow','total'])for(const metric of ['calls','triangles']){
   delta[k+'-'+metric]=range((f,i)=>sets[1].frames[i][k][metric]-f[k][metric])
 }
 const rows=dirs.map(()=>[]),series=[]
 let offset=0
 for(let i=0;i<ref.count;i++){
  for(const [j,d] of dirs.entries()){
   const raw=readFileSync(join(d,String(i).padStart(3,'0')+'.y'))
   if(raw.length!==1280*720)throw Error('Incomplete luma')
   rows[j].push(raw)
   if(rows[j].length>3)rows[j].shift()
  }
  if(i<2)continue
  const triple=frames.slice(i-2,i+1)
  const distance=triple[1].state.grid[0][0]
  while(offset<points.length&&points[offset].d<distance-2)offset++
  if(offset===points.length)throw Error('Camera left the measured strip')
  const perFrame=sets.map(()=>accumulator())
  for(let j=offset;j<points.length&&points[j].d<distance+28;j++){
   const p=points[j]
   const a=pixel(p,triple[0].state.vp,triple[0].masks);if(a===-1)continue
   const b=pixel(p,triple[1].state.vp,triple[1].masks);if(b===-1)continue
   const c=pixel(p,triple[2].state.vp,triple[2].masks);if(c===-1)continue
   const flags=p.edge>0?['shoulder']:['road',p.d<distance+12?'near':'far']
   if(p.edge<=0&&p.edge>-.75)flags.push('margin')
   let A,B,C
   for(let h=0;h<rows.length;h++){
    const r=rows[h],y0=read(r[0],a),y1=read(r[1],b),y2=read(r[2],c)
    if(p.edge<=0)perFrame[h].add(y0,y1,y2)
    for(const k of flags)stats[h][k].add(y0,y1,y2)
    if(h===0){A=y0;B=y1;C=y2}
    else for(const k of flags)changes[k].add(y0-A,y1-B,y2-C)
   }
  }
  series.push({frame:i-1,metres:r(distance),road:perFrame.map(f=>f.summary())})
 }
 const summary=st=>Object.fromEntries(groups.map(k=>[k,st[k].summary()]))
 const byTake=Object.fromEntries(labels.map((l,j)=>[l,summary(stats[j])]))
 results[id]={sha,trajectory,delta,byTake,change:sets.length===2?summary(changes):undefined,series}
 console.log(id,trajectory,delta)
 for(const g of groups)console.log(g,labels.map(l=>{
  const v=byTake[l][g]
  return [l,v.n,v.mean,v.p95,v.p99,v.brightPercent,v.darkPercent].join(' ')
 }).join(' vs '))
}
writeFileSync(join(dir,labels.at(-1),'analysis.json'),JSON.stringify(results,null,2)+'\n')
