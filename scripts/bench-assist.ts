// npx tsx scripts/bench-assist.ts baseline [--source=.studio/assist-bench/base/src]
// npx tsx scripts/bench-assist.ts assisted --assist --compare=baseline
// Use the same --track=brekka, --car=all, --kit=street|rally|turbo or --solo and --stick filters on both runs.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import type { Drive, Car, Track } from '../src/types'
import type { Race as Session } from '../src/race'

const { values, positionals }=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'}, track:{type:'string'}, car:{type:'string',default:'cx30'}, solo:{type:'boolean'},
  assist:{type:'boolean'}, stick:{type:'boolean'}, compare:{type:'string'}, kit:{type:'string',default:'street'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'base'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s)))
  throw Error('Use a short run label')
if(label===values.compare) throw Error('Use two different comparison labels')
const root=resolve(import.meta.dirname,'..')
const source=resolve(root,values.source)
const from=(file:string)=>pathToFileURL(join(source,file+'.ts')).href
const {Race,kits}:typeof import('../src/race')=await import(from('race'))
const {tracks}:typeof import('../src/tracks')=await import(from('tracks'))
const {cars,makeTune}:typeof import('../src/cars')=await import(from('cars'))
if(values.kit!=='street' && values.kit!=='rally' && values.kit!=='turbo') throw Error('Use --kit=street, rally or turbo')
const kit=values.kit
const circuits=tracks.filter(t=>!values.track || values.track===t.id)
const garage=cars.filter(c=>values.car==='all' || values.car===c.id)
if(!circuits.length || !garage.length) throw Error('Unknown track or car')
const hz=120, dt=1/hz
const standard=['gas','gas-boost','novice','delayed','skilled'] as const
type Policy=typeof standard[number] | 'stick'
const policies:readonly Policy[]=values.stick?['stick']:standard
const round=(n:number)=>+n.toFixed(3)

function driver(race:Session,policy:Policy,turn:number) {
  const input:Drive={steer:0,throttle:1,brake:0,boost:policy==='gas-boost',clutch:0,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  const {track,player:p}=race
  // A near-field driver and one looking farther up the road. Each holds a
  // direction until the next sample and acts on the previous observation.
  const novice=policy==='novice'
  const cadence=novice?48:24
  let pending=0
  return (tick:number)=>{
    if((novice || policy==='delayed') && tick%cadence===0) {
      const now=track.at(p.distance)
      const ahead=novice?Math.max(8,p.speed*.30):Math.max(12,p.speed*.68)
      const target=track.at(p.distance+ahead).position.sub(now.position)
      const bearing=Math.atan2(target.dot(now.right)-p.lateral,target.dot(now.forward))-p.yaw
      input.steer=pending
      pending=Math.abs(bearing)>(novice?.14:.083)?Math.sign(bearing):0
    }
    // 250 ms between observations and one observation of input delay.
    // Half a radian of heading error asks for full stick, with the same
    // 10% dead zone as the default gamepad mapping.
    if(policy==='stick' && tick%30===0) {
      const now=track.at(p.distance)
      const target=track.at(p.distance+Math.max(8,p.speed*.42)).position.sub(now.position)
      const bearing=Math.atan2(target.dot(now.right)-p.lateral,target.dot(now.forward))-p.yaw
      const axis=Math.max(-1,Math.min(1,bearing/.5))
      input.steer=pending
      pending=Math.sign(axis)*Math.max(0,(Math.abs(axis)-.1)/.9)
    }
    // Digital reference from test/race.test.ts, omitting nitro to isolate cornering.
    if(policy==='skilled' && tick%12===0) {
      const bend=track.at(p.distance+p.speed*.18).curvature
      const apex=Math.max(-1.7,Math.min(1.7,bend*170))
      const steer=.64*bend*p.speed**2/turn+.2*(apex-p.lateral)-.115*p.sideSpeed
      let limit=Infinity
      for(let d=0;d<140;d+=7) {
        const curve=Math.abs(track.at(p.distance+d+3).curvature)
        limit=Math.min(limit,Math.sqrt(turn/.64/curve+26*d))
      }
      input.steer=Math.abs(steer)>.48?Math.sign(steer):0
      input.brake=Number(p.speed>limit)
      input.throttle=1-input.brake
    }
    return input
  }
}
function measure(track:Track,car:Car,policy:Policy) {
  const tune=makeTune(car)
  tune.kit=kit
  const race=new Race(track,car,tune,false,'rookie',values.solo?1:0,!!values.assist)
  if(!!race.assisted!==!!values.assist) throw Error('Requested assist mode unavailable in this source')
  const run=driver(race,policy,22*car.grip*kits[tune.kit].grip)
  const p=race.player
  let n=0,edge=0,contact=0,hits=0,speed=0,peak=0,squares=0,wander=0
  let sinceImpact=Infinity,edgeRun=0,longest=0
  for(let i=0;i<5*hz && race.countdown>0;i++) race.step(dt,run(-1))
  if(race.countdown>0) throw Error('Countdown failed at '+track.id)
  while(p.finished===null && n<hz*500) {
    const last=p.lateral
    race.step(dt,run(n))
    // Group repeated taps on the bumper or verge into one impact episode.
    if(race.impact>=.1) {
      if(sinceImpact>=hz*.25) hits++
      sinceImpact=0
    } else sinceImpact++
    // The usable width changes on the airstrip, so measure clearance to
    // this car's current legal limit, including both tapers.
    const room=p.limit-Math.abs(p.lateral)
    if(room<=1) {
      edge++
      longest=Math.max(longest,++edgeRun)
    } else edgeRun=0
    if(room<1e-5) contact++
    squares+=p.lateral**2
    wander+=Math.abs(p.lateral-last)
    speed+=p.speed
    peak=Math.max(peak,p.speed)
    n++
  }
  if(!Number.isFinite(speed) || !Number.isFinite(squares)) throw Error('Invalid result at '+track.id)
  return {track:track.id,car:car.id,policy,place:race.position,seconds:p.finished===null?null:round(race.time),
    firstLap:race.lapTimes.length?round(race.lapTimes[0]):null,edgePct:round(100*edge/n),contactPct:round(100*contact/n),
    rmsM:round(Math.sqrt(squares/n)),lateralMps:round(wander*hz/n),hits,meanKmh:round(speed*3.6/n),peakKmh:round(peak*3.6),
    edgeS:round(edge*dt),contactS:round(contact*dt),longestEdgeS:round(longest*dt),lapTimes:race.lapTimes.map(round)}
}
type Row=ReturnType<typeof measure>
function summary(rows:Row[]) {
  return policies.map(policy=>{
    const data=rows.filter(r=>r.policy===policy)
    const mean=(key:'edgePct'|'contactPct'|'rmsM'|'lateralMps'|'meanKmh'|'hits')=>
      round(data.reduce((sum,row)=>sum+row[key],0)/data.length)
    return {policy,races:data.length,finished:data.filter(r=>r.seconds!==null).length,
      wins:values.solo?undefined:data.filter(r=>r.place===1).length,
      edgePct:mean('edgePct'),contactPct:mean('contactPct'),rmsM:mean('rmsM'),
      lateralMps:mean('lateralMps'),hits:mean('hits'),meanKmh:mean('meanKmh')}
  })
}
const results=garage.flatMap(c=>circuits.flatMap(t=>policies.map(policy=>measure(t,c,policy))))
const folder=join(root,'.studio','assist-bench')
await mkdir(folder,{recursive:true})
const output=join(folder,label+'.json')
const report={label,source:relative(root,source),kit,hz,solo:!!values.solo,assist:!!values.assist,summary:summary(results),results}
if(values.compare) {
  const baseline:typeof report=JSON.parse(await readFile(join(folder,values.compare+'.json'),'utf8'))
  const key=(r:Row)=>[r.car,r.track,r.policy].join('/')
  if(baseline.hz!==hz || baseline.solo!==report.solo || (baseline.kit??'street')!==kit ||
    baseline.results.map(key).join()!==results.map(key).join()) throw Error('Mismatched input filters or policies')
  console.log('Mean per race, '+values.compare+' then '+label)
  const prior=summary(baseline.results)
  console.table(report.summary.flatMap((r,i)=>[{run:values.compare,...prior[i]},{run:label,...r}]))
} else console.table(report.summary)
await writeFile(output,JSON.stringify(report,null,2)+'\n')
console.table(results.filter(r=>circuits.length===1 || ['brekka','airport'].includes(r.track))
  .map(({lapTimes,edgeS,contactS,longestEdgeS,...row})=>row))
console.log(results.length,'races',output)
