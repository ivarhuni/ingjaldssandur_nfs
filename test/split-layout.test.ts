import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { SharedRig, SplitPlanner, halves, isSplitChoice, maxAngle, region, seatHalfName, splitChoices, splitName, splitTune, type RigSeat, type SeatSample } from '../src/split-layout'
import { setLanguage } from '../src/i18n'

// Design (.studio/t3/split/design.md) section 8.3, test 1.
test('1: side by side cuts columns, top and bottom keeps today\'s rows, both in device pixels',()=>{
  assert.deepEqual([0,1].map(seat=>halves('side',1201,721,seat as 0|1)),[[0,0,601,721],[601,0,600,721]])
  assert.deepEqual([0,1].map(seat=>halves('stack',1201,721,seat as 0|1)),[[0,360,1201,361],[0,0,1201,360]])
  // Dynamic at rest is side by side.
  assert.deepEqual([0,1].map(seat=>halves('dynamic',1201,721,seat as 0|1)),[[0,0,601,721],[601,0,600,721]])
})

test('the three layouts are named Icelandic first, and seat labels follow the layout',()=>{
  assert.deepEqual([...splitChoices],['side','stack','dynamic'])
  for(const v of ['side','stack','dynamic'])assert.equal(isSplitChoice(v),true)
  for(const v of ['top',undefined,null,1,'Side'])assert.equal(isSplitChoice(v),false)
  setLanguage('is')
  assert.deepEqual(splitChoices.map(splitName),['Hlið við hlið','Uppi og niðri','Saman og sundur'])
  assert.deepEqual([seatHalfName('side',1),seatHalfName('side',2),seatHalfName('dynamic',1),seatHalfName('stack',1),seatHalfName('stack',2)],
    ['Vinstra megin','Hægra megin','Vinstra megin','Efri hluti','Neðri hluti'])
  setLanguage('en')
  assert.deepEqual(splitChoices.map(splitName),['Side by side','Top and bottom','Together and apart'])
  assert.deepEqual([seatHalfName('side',1),seatHalfName('side',2),seatHalfName('stack',1),seatHalfName('stack',2)],
    ['Left side','Right side','Top half','Bottom half'])
  setLanguage('is')
})

// Tests 2 to 8: the dynamic layout's regions, planner and shared camera.
const angles=Array.from({length:15},(_,i)=>-35+5*i)
const area=(poly:readonly (readonly [number,number])[])=>poly.reduce((s,[x,y],i)=>{const [u,v]=poly[(i+1)%poly.length];return s+x*v-u*y},0)/2
function inside(poly:readonly (readonly [number,number])[],[px,py]:readonly [number,number]) {
  // Convex, counter-clockwise: the point is left of every edge.
  return poly.every(([x,y],i)=>{const [u,v]=poly[(i+1)%poly.length];return (u-x)*(py-y)-(v-y)*(px-x)>=-1e-6})
}
// Signed distance into seat s's region (device pixels; the divider's pivot is the seam column).
function into(width:number,height:number,angle:number,seat:0|1,[x,y]:readonly [number,number]) {
  const a=angle*Math.PI/180, d=Math.cos(a)*(x-Math.ceil(width/2))+Math.sin(a)*(y-height/2)
  return seat ? d : -d
}

test('2: at rest the dynamic regions are side by side, merged they are the whole screen',()=>{
  for(const seat of [0,1] as const) {
    const r=region(1201,721,0,1,seat)
    assert.deepEqual(r.box,halves('side',1201,721,seat))
    assert.equal(r.aspect,r.box[2]/721)
    assert.equal(r.offset,undefined)
    const merged=region(1201,721,20,0,seat)
    assert.deepEqual(merged.box,[0,0,1201,721])
    assert.equal(merged.aspect,1201/721)
    assert.equal(merged.offset,undefined)
  }
})

test('3: the two regions share the screen exactly and each centroid lies in its own region',()=>{
  for(const [W,H] of [[1920,1080],[1201,721],[900,1000]]) for(const angle of angles) {
    const [a,b]=[region(W,H,angle,1,0),region(W,H,angle,1,1)]
    assert.ok(Math.abs(area(a.polygon)+area(b.polygon)-W*H)<1e-6*W*H)
    assert.ok(inside(a.polygon,a.centroid) && inside(b.polygon,b.centroid))
  }
})

test('4: a 22% strip on each outer edge stays on its own side with 8 px to spare, at every size and angle',()=>{
  for(const [W,H] of [[1920,1080],[1512,982],[1024,768],[800,480],[900,560],[1280,1024],[900,1000]]) {
    const limit=maxAngle(W,H)
    assert.ok(limit<=35+1e-9)
    if(W/H>=4/3)assert.equal(limit,35)
    for(const step of angles) {
      const angle=step/35*limit
      const strip=.22*W
      for(const y of [0,H]) {
        // Horizontal room between the strip's inner edge and the divider at the top and bottom rows.
        const t=Math.tan(angle*Math.PI/180), cross=Math.ceil(W/2)-t*(y-H/2)
        assert.ok(cross-strip>=8-1e-9,W+'x'+H+' '+angle)
        assert.ok(W-strip-cross>=8-1e-9,W+'x'+H+' '+angle)
      }
    }
  }
  assert.ok(Math.abs(maxAngle(1280,1024)-34.4)<.1)
  assert.ok(Math.abs(maxAngle(900,1000)-26)<.1)
})

test('5: each car stands well inside its own region at full split',()=>{
  for(const angle of angles) for(const seat of [0,1] as const) {
    const r=region(1920,1080,angle,1,seat)
    const [ex,ey]=r.frame
    for(const side of [-1,1]) {
      const point=[r.anchor[0]+side*.115*ex,r.anchor[1]-.11*ey] as const
      assert.ok(into(1920,1080,angle,seat,point)>=100,angle+' '+seat+' '+into(1920,1080,angle,seat,point))
    }
  }
})

// The planner stepped at 120 Hz against the table in design section 5.2.
const L=3000
const sample=(distance:number,lateral=0,speed=20,more:Partial<SeatSample>={}):SeatSample=>({distance,lateral,speed,finished:false,side:false,...more})
function drive(gap:(t:number)=>number,seconds:number) {
  const planner=new SplitPlanner()
  let state:string|undefined, since=0, changes=0, opened=NaN, merged=NaN
  const stays:number[]=[]
  for(let i=0;i<=seconds*120;i++) {
    const t=i/120, g=gap(t), rate=(gap(t+1e-4)-gap(t-1e-4))/2e-4
    planner.step(sample(100+20*t),sample(100+20*t+g,0,20+rate),L,i?1/120:0,1920,1080)
    if(state!==undefined && planner.state!==state) {
      changes++
      stays.push(t-since)
      since=t
      if(planner.state==='split' && Number.isNaN(opened))opened=g
      if(planner.state==='merged' && Number.isNaN(merged))merged=g
    }
    state=planner.state
  }
  return {changes,stays,opened,merged,planner}
}
const wave=(low:number,high:number,period:number)=>(t:number)=>(low+high)/2+(high-low)/2*Math.sin(2*Math.PI*t/period)

test('6: the planner opens and closes as the design table says',()=>{
  let r=drive(t=>3*t,15); assert.equal(r.changes,1); assert.ok(r.opened>19 && r.opened<21.5,String(r.opened))
  r=drive(t=>10*t,6); assert.equal(r.changes,1); assert.ok(r.opened>23 && r.opened<25,String(r.opened))
  r=drive(t=>30*t,3); assert.equal(r.changes,1); assert.ok(r.opened>=26 && r.opened<27,String(r.opened))
  assert.equal(drive(wave(9,19,1/.7),10).changes,0)
  assert.equal(drive(wave(6,24,5),20).changes,1)
  r=drive(wave(6,24,10),20); assert.equal(r.changes,4); assert.ok(Math.min(...r.stays.slice(1))>=4,String(r.stays))
  assert.equal(drive(wave(3,30,2),10).changes,1)
  assert.equal(drive(()=>15,10).changes,0)
  r=drive(t=>-40+4.5*t,80/4.5); assert.equal(r.changes,2)
  assert.ok(r.merged>-7 && r.merged<-3,String(r.merged)); assert.ok(r.opened>18 && r.opened<22,String(r.opened))
  for(const v of [8,15])assert.equal(drive(t=>-40+v*t,80/v).changes,0)
  for(const v of [6,12]) {
    const settle=36/v
    let at=NaN
    const planner=new SplitPlanner()
    for(let i=0;i<=(settle+4)*120;i++) {
      const t=i/120, g=Math.min(-4,-40+v*t)
      planner.step(sample(100+20*t),sample(100+20*t+g,0,t<settle?20+v:20),L,i?1/120:0,1920,1080)
      if(planner.state==='merged' && Number.isNaN(at))at=t
    }
    assert.ok(Math.abs(at-settle-1)<.05,v+' '+at)
  }
})

test('6: dwell, hold, forced splits, dt = 0 and reset',()=>{
  // After a merge the next split waits 1.5 s, unless the raw gap passes 26 m.
  const p=new SplitPlanner()
  let opened=NaN
  for(let i=0;i<=360;i++){const t=i/120;p.step(sample(100),sample(t<.1?105:122),L,i?1/120:0,1920,1080);if(p.state==='split'&&Number.isNaN(opened))opened=t}
  assert.ok(Math.abs(opened-1.5)<.02,String(opened))
  const hard=new SplitPlanner()
  hard.step(sample(100),sample(105),L,0,1920,1080)
  hard.step(sample(100),sample(127),L,1/120,1920,1080)
  assert.equal(hard.state,'split')
  // After a split the next merge waits 3 s.
  const q=new SplitPlanner()
  let merged=NaN
  for(let i=0;i<=600;i++){const t=i/120;q.step(sample(100),sample(t<.2?140:101),L,i?1/120:0,1920,1080);if(q.state==='merged'&&Number.isNaN(merged))merged=t}
  assert.ok(Math.abs(merged-3)<.02,String(merged))
  // A finished seat splits for good; a side-view piece ahead splits too.
  const f=new SplitPlanner()
  f.step(sample(100),sample(101),L,0,1920,1080)
  for(let i=0;i<1200;i++)f.step(sample(100),sample(101,0,20,{finished:true}),L,1/120,1920,1080)
  assert.equal(f.state,'split'); assert.equal(f.w,1)
  const s=new SplitPlanner()
  s.step(sample(100),sample(101),L,0,1920,1080)
  s.step(sample(100,0,20,{side:true}),sample(101),L,1/120,1920,1080)
  assert.equal(s.state,'split')
  // Paused: fifty repaints with a changed gap move nothing.
  const z=new SplitPlanner()
  for(let i=0;i<60;i++)z.step(sample(100+i/6),sample(110+i/3),L,i?1/120:0,1920,1080)
  const before=JSON.stringify(z)
  for(let i=0;i<50;i++)z.step(sample(100),sample(100+i),L,0,1920,1080)
  assert.equal(JSON.stringify(z),before)
  z.reset()
  assert.equal(JSON.stringify(z),JSON.stringify(new SplitPlanner()))
})

test('7: the leader owns the top: the angle follows race order, clamps, turns at a bounded rate and snaps while merged',()=>{
  const p=new SplitPlanner()
  p.step(sample(100),sample(140),L,0,1920,1080)
  assert.equal(p.state,'split'); assert.equal(p.angle,35)
  let last=p.angle, fastest=0
  for(let i=1;i<=600;i++) {
    const t=i/120
    p.step(sample(100+20*t),sample(140+20*t-30*Math.min(t,3)),L,1/120,1920,1080)
    fastest=Math.max(fastest,Math.abs(p.angle-last)*120)
    last=p.angle
    assert.ok(Math.abs(p.angle)<=35+1e-9)
  }
  assert.ok(fastest<=splitTune.turnRate+1e-6,String(fastest))
  assert.ok(p.angle<0)
  // Merged, it snaps to the goal.
  const m=new SplitPlanner()
  m.step(sample(100),sample(103),L,0,1920,1080)
  assert.equal(m.w,0); assert.equal(m.angle,35*3/12)
  m.step(sample(100),sample(97),L,1/120,1920,1080)
  assert.equal(m.angle,-35*3/12)
  // A lapped partner 5 m ahead on the road is still behind in the race.
  const lap=new SplitPlanner()
  lap.step(sample(100),sample(100+L+5),L,0,1920,1080)
  assert.ok(lap.angle>0)
  // A tall window narrows the swing so the HUD columns keep their side.
  const tall=new SplitPlanner()
  tall.step(sample(100),sample(140),L,0,900,1000)
  assert.ok(Math.abs(tall.angle-maxAngle(900,1000))<1e-9)
})

const seat=(distance:number,lateral:number,lift=0):RigSeat=>({position:{x:lateral,y:0,z:-distance},distance,
  forward:{x:0,y:0,z:-1},right:{x:1,y:0,z:0},follow:6.55,height:2.68,lift})
function project(rig:SharedRig,points:{x:number,y:number,z:number}[]) {
  const cam=new T.PerspectiveCamera(59,16/9,.1,1000)
  cam.position.set(rig.eye.x,rig.eye.y,rig.eye.z)
  cam.lookAt(rig.target.x,rig.target.y,rig.target.z)
  cam.updateMatrixWorld()
  return points.map(p=>new T.Vector3(p.x,p.y+.7,p.z).project(cam))
}
test('8: the shared camera is the chase rig at a zero gap and keeps both cars in frame',()=>{
  const hfov=2*Math.atan(Math.tan(59*Math.PI/360)*16/9)
  const rig=new SharedRig()
  rig.update(seat(100,0),seat(100,0),L,hfov,0)
  assert.deepEqual([rig.back,rig.height,rig.ahead].map(v=>Math.round(v*100)/100),[6.55,2.68,12])
  for(const [a,b,spare] of [[seat(100,0),seat(126,0),0],[seat(126,1.5),seat(100,-1.5),0],[seat(100,-6),seat(100,6),.1]] as const) {
    const fresh=new SharedRig()
    fresh.update(a,b,L,hfov,0)
    for(const p of project(fresh,[a.position,b.position])) {
      assert.ok(Math.abs(p.x)<=1-2*spare && Math.abs(p.y)<=1,JSON.stringify(p))
      assert.ok(p.z<1)
    }
  }
})
