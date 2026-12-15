import fs from 'node:fs'
import assert from 'node:assert/strict'
import {hz,block,dist,dot,sub,clamp,smooth,range} from './geometry.mjs'
import {renderActor} from './instrument.mjs'
import {json,write,digest,film} from './offline.mjs'
const start=performance.now()
const raw=k=>{const buf=fs.readFileSync(k+'.f32');return new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4)}
const edl=json(film+'/edl'),listener=json('listener'),manifest=json('manifest')
const poses=JSON.parse(fs.readFileSync(listener.file))
const n=edl.frames*block
assert.equal(n,224*hz)
assert.equal(poses.length,edl.frames)
assert.equal(manifest.edl,listener.edl)
assert.equal(digest(film+'/edl.json'),listener.edl)
assert.equal(digest(film+'/drive.ts'),manifest.drive)
assert.equal(digest(listener.file),listener.poses)
const output=new Float32Array(2*n)
const proof={rate:hz,frames:poses.length,poseHash:listener.poses,driveHash:manifest.drive,edlHash:manifest.edl,
 matched:0,opponents:0,maxError:0,maxScalarError:0,maxImpact:0,scenic:0,events:[],shots:[],joints:[],air:[]}
const db=x=>x?+(10*Math.log10(x)).toFixed(3):null
const avg=(x,a,b)=>{let z=0;for(let i=a*2;i<b*2;i++)z+=x[i]**2;return db(z/((b-a)*2))}
const rim=14400
const airControl=new Float32Array(edl.frames+1)
const takeByFrame=[]
for(const s of edl.shots){
 const info={shot:s.i,track:s.track,car:s.car,sky:s.sky,time:s.firstFrame/60,camera:s.camera,scenic:s.scenic,frames:s.count,actors:[]}
 proof.shots.push(info)
 for(let i=0;i<s.count;i++){
   const f=s.firstFrame+i,q=poses[f]
   assert.equal(q.track,s.track);assert.equal(q.frame,f)
   assert.equal(q.shot,s.i);assert.equal(q.tick,s.startTick+i*s.step)
   assert.ok(q.eye.concat(q.right,q.dir).every(Number.isFinite))
   if(s.scenic)proof.scenic++
   takeByFrame.push(s)
 }
}
assert.equal(takeByFrame.length,edl.frames)
const sorted=manifest.batches.flatMap((b,i)=>b.shots.map(j=>[j,i]))
const group=new Map(sorted)
function blend(a,b){
 if(!a||!b||a.scenic||b.scenic)return 0
 if(group.get(a.i)===group.get(b.i))return 2304
 return a.track===b.track?4064:6144
}
const matched=(x,y)=>{const error=Math.abs(x-y);proof.maxScalarError=Math.max(proof.maxScalarError,error);assert.ok(error<1e-6,JSON.stringify({x,y}))}
for(const batch of manifest.batches){
 const v=json(batch.key),data=raw(batch.key)
 assert.equal(v.n*v.channels,data.length)
 const cart=v.frames[0].cars
 assert.equal(v.car,batch.car)
 for(const si of batch.shots){
  const s=edl.shots[si],stat=proof.shots[si],frame=s.firstFrame,count=s.count
  const scene=poses.slice(frame,frame+count).map(q=>{
    const r=v.frames[(q.tick-v.first)/2]
    for(const f of ['tick','gear','place','drift','boost'])assert.deepEqual(q[f],r[f])
    for(const [k,value] of Object.entries(q.input))typeof value==='number'?matched(value,r.input[k]):assert.equal(value,r.input[k])
    for(const f of ['rpm','speed','distance','lateral','yaw','steer','countdown','impact'])matched(q[f],r[f])
    proof.maxImpact=Math.max(proof.maxImpact,r.impact)
    proof.maxError=Math.max(proof.maxError,dist(sub(q.car,r.cars[0].xyz)))
    assert.equal(q.rivals.length,r.cars.length-1)
    for(const [i,rv] of q.rivals.entries()){
      const ai=r.cars[i+1]
      assert.equal(rv.id,ai.id)
      for(const f of ['speed','distance','lateral','yaw'])matched(rv[f],ai[f])
      for(const f of ['brake','boost'])assert.equal(rv[f],ai[f])
      proof.maxError=Math.max(proof.maxError,dist(sub(rv.car,ai.xyz)))
      proof.opponents++
    }
    proof.matched++
    return r
  })
  stat.rpm=range(scene.map(r=>r.rpm))
  stat.distance=range(scene.map(r=>r.distance))
  stat.speed=range(scene.map(r=>r.speed*3.6))
  stat.gravel=v.gravel
  stat.wet=v.sky==='rain'
  for(const e of v.events)if(e.tick>=s.startTick&&e.tick<s.startTick+s.step*count){
    const at=frame+(e.tick-s.startTick)/2
    proof.events.push({...e,shot:s.i,frame:at,seconds:at/60})
  }
  for(const e of v.contacts)if(e.tick>=s.startTick&&e.tick<s.startTick+s.step*count){
    const f=(e.tick-s.startTick)/2,i=Math.floor(f)
    assert.equal(s.car,'cx30')
    const d=scene[i].distance+(f-i)*(scene[i+1].distance-scene[i].distance)
    proof.joints.push({shot:s.i,frame:frame+f,seconds:(frame+f)/60,axle:e.rear?'rear':'front',station:d+(e.rear?-1.36:1.30)})
  }
  const from=blend(edl.shots[si-1],s),to=blend(s,edl.shots[si+1])
  for(let j=0;j<cart.length;j++)stat.actors.push(renderActor({s,v,data,scene,poses,j,output,from,to,proof}))
  console.log(si,s.camera,stat.actors.map(a=>a.levels.total).join(' '),Math.round((performance.now()-start)/10)/100)
 }
}
assert.equal(proof.matched+proof.scenic,edl.frames)
assert.ok(proof.maxError<1e-6)
assert.ok(proof.maxImpact<.0001)
assert.deepEqual(proof.joints.map(k=>Math.round(k.station*1e5)/1e5),[6098,6098,6106,6106])
assert.ok(proof.joints.every(k=>k.peakMs>0&&k.peakMs<16.66&&k.peakAbs>.24))
for(const s of edl.shots){
 const from=s.firstFrame*block,to=from+s.count*block
 const level=avg(output,from,to)
 proof.shots[s.i].drive=level
 assert.equal(level==null,s.scenic)
}
// Location changes take a longer fade than a camera handoff. Rain and
// shore wind run right through the cut from establishing shot to driving.
for(const b of listener.beds){
 const v=json(b.key),data=raw(b.key)
 const offset=b.first*block,len=b.count*block,pre=b.pre*block
 assert.equal(v.n*v.channels,data.length)
 let volume=0,wind=0,sea=0,env=0
 for(let i=-rim;i<len+rim;i++){
   const ix=offset+i;if(ix<0||ix>=n)continue
   const f=Math.min(b.count-1,Math.max(0,Math.floor(i/block)))
   const info=v.facts[f],s=takeByFrame[b.first+f],scenic=s.scenic
   const family=s.track==='road-624',end=s.camera==='fjord',cape=s.camera==='cape',pass=s.camera==='river'
   const wet=s.sky==='rain'
   const entry=smooth((i+rim)/(2*rim)),exit=smooth((len+rim-i)/(2*rim))
   const w=(offset?entry:1)*(offset+len===n?1:exit)
   const target=scenic?(end?1.63:wet?1.64:s.camera==='peak'?1.85:2.39):(pass?1.7:family?1.12:1.26)
   const gust=scenic?(end?.88:s.camera==='peak'?1.61:1.15):family?.98:.77
   const ocean=scenic?(end?1.58:cape?1.46:1.64):1.18
   if(i===-rim){volume=target;wind=gust;sea=ocean}
   volume+=.00024*(target-volume)
   wind+=.00032*(gust-wind)
   sea+=.00013*(ocean-sea)
   const k=i+pre
   for(let c=0;c<2;c++){
     const z=w*(volume*data[k+c*v.n]+sea*data[k+(2+c)*v.n]+wind*data[k+(4+c)*v.n])
     output[ix*2+c]+=z
     env+=z*z
   }
 }
 for(const si of b.shots){
   const info=proof.shots[si],s=edl.shots[si]
   const facts=v.facts.slice(s.firstFrame-b.first,s.firstFrame+s.count-b.first)
   info.stream=range(facts.map(f=>f.stream))
   info.shore=range(facts.map(f=>f.shore))
   info.velocity=range(facts.map(f=>f.speed))
 }
 console.log(b.id,b.track,'atmosphere',db(env/(2*len)))
}
// The edits that change the direction of travel or jump from a landscape
// into speed get short swells of air. Cut weight controls the time and
// travel of each gust. Ordinary chase cuts are allowed to breathe.
function arc(s,prior){
 const i=s.firstFrame,a=poses[i-1],b=poses[i]
 const turn=clamp((1-dot(a.dir,b.dir))/2)
 const close=prior.scenic&&!s.scenic
 const open=s.scenic&&!prior.scenic
 const mark=s.camera==='redline'||s.camera==='snow'
 if((s.scenic&&prior.scenic)||(!close&&!open&&!mark&&turn<.63)||s.camera==='river')return
 const strength=mark?.92:close?.59+.26*turn:open?.38:.24+.24*turn
 const side=dot(a.dir,b.right)>0?1:-1
 const span=.158+.094*turn+(open?.15:0)
 const frame=s.firstFrame*block
 let seed=1991+s.i*311
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
 let sub=0,air=0,hiss=0
 for(let k=-Math.round(span*hz);k<.38*hz;k++){
   const p=k/hz,t=p/span
   const power=(p<0?smooth(1+t):Math.exp(-p/(open?.105:.065))*smooth((.38-p)/.1))
   const band=power**2
   const z=rand()
   sub+=(.012+.014*power)*(z-sub)
   air+=(.065+.18*band)*(z-air)
   hiss+=.49*(z-hiss)
   const y=strength*power*(.72*sub+.12*air+.048*band*(hiss-air))
   const pan=side*.88*Math.tanh((p+.027)*17)
   output[(frame+k)*2]+=y*Math.sqrt(1-pan)
   output[(frame+k)*2+1]+=y*Math.sqrt(1+pan)
 }
 proof.air.push({shot:s.i,time:s.firstFrame/60,side,strength,span})
}
for(const s of edl.shots.slice(1))arc(s,edl.shots[s.i-1])
for(const s of edl.shots){
 const i0=s.firstFrame*block
 proof.shots[s.i].rms=avg(output,i0,i0+s.count*block)
}
assert.ok(output.every(Number.isFinite))
fs.writeFileSync('effects.f32',Buffer.from(output.buffer))
proof.sha256=digest('effects.f32')
write('effects',proof)
console.log(proof.matched,'racing +',proof.scenic,'scenic',proof.opponents,'rivals',proof.maxError,'max error',proof.maxImpact,'impact',proof.events.filter(e=>e.shift).length,'shifts')
console.table(proof.joints)
