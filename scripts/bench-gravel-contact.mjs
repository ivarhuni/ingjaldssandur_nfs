// node --import tsx scripts/bench-gravel-contact.mjs [--source=.studio/skitter-reference/src] [--json]
// Reconstruct the dry stone paths from the actual instance buffers. Compare
// against indexed road triangles independently of the spray height sampler.
// This is a CPU geometric check. Lens streaks, shadows and alpha are excluded.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
const {values:{source, json}} = parseArgs({options:{
  source:{type:'string',default:'src'},json:{type:'boolean'}
}})
const root=existsSync(resolve(source,'spray.ts'))?source:resolve(source,'src')
const load = name => import(pathToFileURL(resolve(root,name+'.ts')).href)
const {road624} = await load('road-624')
const {lowerHairpin,bridge} = await load('descent')
const {tracks} = await load('tracks')
const {cars,makeTune} = await load('cars')
const {Race} = await load('race')
const {roadSurface,roadStations} = await load('road-surface')
const {makeSpray} = await load('spray')
const DT = 1/60
const samples = [
  ['624-hairpin',road624,lowerHairpin,60],
  ['624-crest',road624,6236,60],
  ['624-steep',road624,570,60],
  ['624-bridge',road624,bridge,24],
  ['Brekka',tracks.find(t=>t.id==='brekka'),96,60],
  ['Flugvöllur',tracks.find(t=>t.id==='airport'),300,60],
]

// Use actual rendered xyz and diagonals. Index a short section of the ribbon in 2 m cells.
// Section columns 3..7 form the flat running width. 1..3 and 7..9 are bevelled shoulders.
function surface(track,center,extent) {
  const geo = roadSurface(track,{value:0},'sunset').geometry
  const {position:pos,uv} = geo.attributes
  const idx = geo.index.array
  assert.equal(pos.count / (roadStations(track).segments+1),11,'check ribbon layout')
  const cells = new Map()
  const key = (i,j) => i*100000+j
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    if(Math.abs(uv.getY(a)-center)>extent+32)continue
    const col=Math.min(a%11,b%11,c%11)
    if(col===0 || col===9)continue // retaining skirt
    const x=pos.getX(a),z=pos.getZ(a),y=pos.getY(a)
    const ux=pos.getX(b)-x,uz=pos.getZ(b)-z,uy=pos.getY(b)-y
    const vx=pos.getX(c)-x,vz=pos.getZ(c)-z,vy=pos.getY(c)-y
    const det=ux*vz-uz*vx
    const tri={a,b,c,x,z,y,ux,uz,vx,vz,det,dx:(uy*vz-vy*uz)/det,dz:(ux*vy-vx*uy)/det,
      lane:col>=3 && col<7}
    for(let j=Math.floor((x+Math.min(0,ux,vx))/2);j<=Math.floor((x+Math.max(0,ux,vx))/2);j++)
      for(let k=Math.floor((z+Math.min(0,uz,vz))/2);k<=Math.floor((z+Math.max(0,uz,vz))/2);k++){
        const id=key(j,k)
        if(!cells.has(id))cells.set(id,[])
        cells.get(id).push(tri)
      }
  }
  return (x,z)=>{
    const list=cells.get(key(Math.floor(x/2),Math.floor(z/2)))
    if(!list)return
    for(const t of list){
      const rx=x-t.x,rz=z-t.z
      const u=(rx*t.vz-rz*t.vx)/t.det, v=(rz*t.ux-rx*t.uz)/t.det
      if(u>=0 && v>=0 && u+v<=1)
        return {y:t.y+t.dx*rx+t.dz*rz,dx:t.dx,dz:t.dz,lane:t.lane,
          station:(1-u-v)*uv.getY(t.a)+u*uv.getY(t.b)+v*uv.getY(t.c),
          lateral:(1-u-v)*uv.getX(t.a)+u*uv.getX(t.b)+v*uv.getX(t.c)}
    }
  }
}

const birthSignature = createHash('sha256')
let formula
function run(track,center,extent,id,speed,lookup,rows){
  const car=cars.find(c=>c.id===id)
  const race=new Race(track,car,makeTune(car),false,'club',1)
  race.countdown=0
  assert.equal(race.racers.length,1)
  const spray=makeSpray(track,'sunset')
  const mesh=spray.root.getObjectByName('Wheel effect CHIP')
  assert(mesh.material.defines.GRAVEL)
  const {birth,motion,shape,position}=mesh.geometry.attributes
  const seen=new Float64Array(birth.count).fill(-1),expiry=new Float64Array(birth.count)
  const shader=mesh.material.vertexShader.replace(/\s/g,'')
  const base=shader.includes('age-b*.56') && shader.includes('motion.xyz*(age-b*.36)') && shader.includes('19.62*shape.z')
  // Stop if the shader changes so we don't report stale trajectory metrics.
  const current=shader.includes('1.34*') && shader.includes('.52*') &&
    shader.includes('motion.y*min(first,run)+shape.z*max(0.,run-first)')
  assert(base!==current, 'Check gravel motion and update the sampling formulas')
  assert.equal(mesh.geometry.index.count, base?24:42)
  formula = base?'baseline':'contact'
  const p=race.player
  p.speed=speed
  p.lateral=0
  p.yaw=speed>30 ? .14 : 0
  for(p.distance=center-extent;p.distance<=center+extent;p.distance+=speed*DT){
    spray.update(DT,race)
    for(let i=0;i<mesh.geometry.instanceCount;i++) {
      const stamp=birth.getW(i)
      if(stamp===seen[i])continue
      assert(stamp>=expiry[i],'buffer overwrote a live chip')
      seen[i]=stamp
      expiry[i]=stamp+motion.getW(i)
      birthSignature.update(new Float32Array([stamp,birth.getX(i),birth.getZ(i),motion.getX(i),motion.getZ(i)]))
      const data=[birth,motion,shape].flatMap(a=>[a.getX(i),a.getY(i),a.getZ(i),a.getW(i)])
      assert(data.every(Number.isFinite))
      measure(data,position,lookup,rows)
    }
  }
}

function measure([x,y,z,stamp,vx,vy,vz,life,size,up,h,seed],pos,lookup,rows) {
  const old=formula==='baseline'
  const first=old?(up+Math.sqrt(up*up+19.62*h))/9.81:up/4.905
  const rebound=old ? .33*(9.81*first-up):.34*up
  const last=first+rebound/4.905
  const travel=t=>t-(old ? .36 : .52)*Math.max(0,t-first)-(old?0:.42)*Math.max(0,t-last)
  const sx=seed*29.3%1,sy=seed*59.7%1,sz=seed*17.2%1
  const sample=t=>{
    const b=Math.max(t-first,0)
    const hop=t<first?(old?h:0)+t*(up-4.905*t):Math.max(0,b*(rebound-4.905*b))
    const d=travel(t)
    const floor=old?y+vy*d-h-.015
      :y+vy*Math.min(first,d)+h*Math.max(0,d-first)
    const plane=lookup(x+vx*d,z+vz*d)
    if(!plane)return null
    const drift=floor-plane.y
    const center=drift+(old ? .015 : .75*size)+hop
    // Rotated chip hull before the camera-only velocity stretch, measured vertically
    // against its local ribbon triangle. A positive bottom is clear of the ground.
    const spin=old?seed*48+(t-b*.56)*(14+seed*31)
      :(t-b*.51-Math.max(0,t-last)*.39)*(16+25*sz)*(1.17-17*size)
    const pitch=old?spin:seed*61+spin
    const roll=old?spin*.63+b*9:sx*21+spin*(.27+sy*.62)
    const c=Math.cos(pitch),s=Math.sin(pitch),a=Math.cos(roll),l=Math.sin(roll)
    let bottom=Infinity,top=-Infinity
    for(let j=0;j<pos.count;j++){
      if(pos.getY(j)<-2)continue // exclude ground shadow
      const xx=pos.getX(j)*(old?1:.68+.41*sx),yy=pos.getY(j)*(old?1:.52+.61*sy),zz=pos.getZ(j)*(old?1:.70+.49*sz)
      const yw=c*yy-s*zz,zw=s*yy+c*zz
      const point=center+size*(yw-plane.dx*(a*xx-l*zw)-plane.dz*(l*xx+a*zw))
      bottom=Math.min(bottom,point)
      top=Math.max(top,point)
    }
    return {lane:plane.lane,drift,center,bottom,top,station:plane.station,lateral:plane.lateral,age:t/life}
  }
  const hit=first<life,landed=last<life
  // At 60 Hz, is the chip actually close to the road prior to the last 10% of its life?
  // Distinguish particles which left the ribbon from ones that remained above it.
  let contact=false,near=false,left=false
  for(let t=Math.ceil(stamp/DT)*DT-stamp;t<.9*life;t+=DT){
    const p=sample(t)
    if(!p){left=true;continue}
    if(t<up/9.81)continue // skip launch before the apex
    if(p.bottom<=.002 && p.top>=0)contact=true
    if(p.bottom<=.02 && p.top>=0)near=true
  }
  rows.push({hit,early:first<.9*life,landed,contact,near,left,expire:hit?null:sample(life),
    first:hit?sample(first):null,peak:(first+last)/2<life?sample((first+last)/2):null,
    second:landed?sample(last):null,rest:landed?sample((last+life)/2):null})
}

const round=n=>Number(n.toFixed(2))
const pct=(n,d)=>d?round(n*100/d):null
const q=(sorted,f)=>sorted.length?round(sorted[Math.floor(f*(sorted.length-1))]*100):null
function stats(rows){
  const n=rows.length
  assert(n>0)
  const count=what=>rows.filter(r=>r[what]).length
  const results={n,hits:count('hit'),landings:count('landed'),hitPct:pct(count('hit'),n),by90Pct:pct(count('early'),n),landPct:pct(count('landed'),n),
    touchingPct:pct(count('contact'),n),nearPct:pct(count('near'),n),leftPct:pct(count('left'),n)}
  for(const key of ['expire','first','peak','second','rest']){
    const all=rows.map(row=>row[key]).filter(Boolean)
    for(const lane of [true,false]){
      const points=all.filter(p=>p.lane===lane),num=points.length
      const drift=points.map(p=>Math.abs(p.drift)).sort((a,b)=>a-b)
      const clearance=points.map(p=>p.center).sort((a,b)=>a-b)
      const w=points.reduce((a,b)=>!a||Math.abs(a.drift)<Math.abs(b.drift)?b:a,null)
      const worst=w?{roadMeters:round(w.station),lateralMeters:round(w.lateral),signedCm:round(100*w.drift),agePct:round(100*w.age)}:null
      results[key+(lane?'Lane':'Shoulder')]={n:num,medianCenterCm:q(clearance,.5),worst,
        p95ErrorCm:q(drift,.95),maxErrorCm:q(drift,1),
        highPct:pct(points.filter(p=>p.drift>.02).length,num),
        lowPct:pct(points.filter(p=>p.drift<-.02).length,num),
        floatingPct:key==='peak'||key==='expire'?null:pct(points.filter(p=>p.bottom>.02).length,num),
        buriedPct:pct(points.filter(p=>p.top<0).length,num)}
    }
  }
  return results
}
const all=[],sections={},runs={}
for(const [name,track,center,extent] of samples){
  const lookup=surface(track,center,extent),rows=[]
  for(const id of ['cx30','massey-max'])for(const speed of [20,45]){
    const runRows=[]
    run(track,center,extent,id,speed,lookup,runRows)
    runs[[name,id,speed].join('/')]=stats(runRows)
    rows.push(...runRows)
  }
  sections[name]=stats(rows)
  all.push(...rows)
}
const total=stats(all),birthHash=birthSignature.digest('hex')
if(json)console.log(JSON.stringify({source,formula,birthHash,total,sections,runs},null,2))
else {
  console.log('Birth XZ/time and horizontal velocity signature',birthHash)
  console.log(source,formula,'• first scheduled bounce before expiry, by 90% life, second landing • lane only • heights in cm')
  console.table(Object.entries({...sections,total}).map(([segment,r])=>({
    segment,n:r.n,hitPct:r.hitPct,by90Pct:r.by90Pct,landPct:r.landPct,touchPct:r.touchingPct,
    expiryHeight:r.expireLane.medianCenterCm,onLane:r.firstLane.n,
    firstP95:r.firstLane.p95ErrorCm,peakP95:r.peakLane.p95ErrorCm,
    secondP95:r.secondLane.p95ErrorCm,restP95:r.restLane.p95ErrorCm,
    restFloatPct:r.restLane.floatingPct,restBuriedPct:r.restLane.buriedPct
  })))
  console.table(Object.entries(total).filter(([,v])=>typeof v==='object').map(([sample,{worst,...r}])=>({sample,...r})))
}
