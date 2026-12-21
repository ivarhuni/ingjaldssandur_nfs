import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoadworksSite, siteView } from '../src/roadworks-site'
import { RoadworksFx } from '../src/roadworks-fx'
import { Boulder, GravelStrip } from '../src/roadworks-site-strip'
import { ClosureTape } from '../src/roadworks-site-signals'
import { doneStations, holeLanes, parkStations, RoadworksPlay, stripEnd, stripStart, verge,
  type PlayInput } from '../src/roadworks-play'

const ground=drivingSurface(road624)
const store=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}}
const lateralOf=(station:number,p:T.Vector3)=>{
  const {position,right}=road624.at(station)
  return (p.x-position.x)*right.x+(p.z-position.z)*right.z
}

test('T12: pebbles, mud and chunks released and then starved of input still land',()=>{
  const root=new T.Group()
  const fx=new RoadworksFx({root,ground})
  const from=road624.at(6368).position
  from.y=ground(from.x,from.z)+2
  const to=road624.at(6368).position.addScaledVector(road624.at(6368).right,5)
  fx.throw(from,to,20,.1,[0x664433])
  fx.puff(to,30)
  fx.burst(to,new T.Vector3(1,0,0),100)
  assert.ok(fx.flying>0)
  for(let i=0;i<5*30;i++)fx.update(1/30)
  assert.equal(fx.flying,0,'every bit has landed')
  for(const b of fx.bits)assert.ok(Math.abs(b.y-ground(b.x,b.z))<.5)
  const boulder=new Boulder({root,ground,track:road624})
  for(let s=0;s<=4;s++){boulder.crack(s);boulder.update(1/30);assert.equal(boulder.stage,s)}
  boulder.shatter(fx)
  assert.equal(boulder.chunks.length,8)
  for(let i=0;i<3*30;i++)boulder.update(1/30)
  for(const c of boulder.chunks)assert.ok(c.t>=c.flight,'each chunk lands')
})

test('T12: the strip only moves forward, loose to spread to rolled',()=>{
  const root=new T.Group()
  const strip=new GravelStrip({root,ground,track:road624})
  const empty={ribbon:stripStart-1,ribbonLateral:0,spread:stripStart-1,rolled:stripStart-1,bumps:false,flattened:0}
  strip.update(0,empty)
  assert.ok(strip.state.every(s=>s===0))
  strip.update(0,{...empty,ribbon:6370,ribbonLateral:.4})
  const row=strip.rowAt(6360)
  assert.equal(strip.state[row],1)
  assert.ok(Math.abs(strip.lateral[row]-.4)<1e-6)
  // A later frame that reports less work never takes gravel away.
  strip.update(0,empty)
  assert.equal(strip.state[row],1)
  strip.update(0,{...empty,ribbon:stripEnd+1,spread:6365,rolled:6350})
  assert.equal(strip.state[row],2)
  assert.equal(strip.state[strip.rowAt(6348)],3)
  strip.update(0,{...empty,ribbon:stripEnd+1,spread:stripEnd+1,rolled:stripEnd+1,bumps:true,flattened:8})
  assert.ok(strip.state.slice(strip.rowAt(stripStart),strip.rowAt(stripEnd)).every(s=>s===3))
})

test('T13: parked and finished machines stand left of the road; nothing thrown lands left of the centre line',()=>{
  // The left verge, well clear of the road edge at about 3.3 m.
  assert.ok(verge<-4.4)
  assert.ok([...parkStations,...doneStations].every(s=>s<stripStart||s>stripEnd))
  const root=new T.Group()
  const play=new RoadworksPlay(false,store())
  const site=new RoadworksSite({root,ground,track:road624},play)
  const none:PlayInput={throttle:1,steer:0,press:false,held:false}
  let i=0
  while(play.phase==='drive'&&i++<30*600) {
    play.update(1/30,{...none,press:i%15===0,held:i%15<8,steer:Math.sin(i/30)})
    for(const e of play.events)site.hear(e,play)
    site.update(1/30,play)
  }
  assert.equal(play.phase,'done')
  for(const b of site.fx.bits) {
    let near=stripStart,dist=Infinity
    for(let s=stripStart-4;s<=stripEnd+12;s+=.5){const d=road624.at(s).position.distanceTo(new T.Vector3(b.x,road624.at(s).position.y,b.z));if(d<dist){dist=d;near=s}}
    const lat=lateralOf(near,new T.Vector3(b.x,0,b.z))
    // Stone poured into hole B sits at its own lane; everything else is on the right.
    assert.ok(lat>holeLanes[1]-1.2,'bit at lateral '+lat.toFixed(2))
  }
  for(const c of site.boulder.chunks)assert.ok(c.lateral>2)
  const view=siteView(play)
  assert.deepEqual(view.holes,[6,6,6])
  assert.ok(view.tape)
})

test('F1: the snapped tape leaves nothing across the road',()=>{
  const root=new T.Group()
  const tape=new ClosureTape({root,ground,track:road624})
  const mesh=root.children.find(o=>o.name==='624 · closure tape') as T.Mesh
  const pos=mesh.geometry.getAttribute('position')
  const index=mesh.geometry.getIndex()!
  const widest=()=>{
    let w=0
    for(let t=0;t<index.count;t+=3) {
      const xs=[0,1,2].map(k=>pos.getX(index.getX(t+k)))
      w=Math.max(w,Math.max(...xs)-Math.min(...xs))
    }
    return w
  }
  tape.update(1/30)
  const whole=pos.getX(index.getX(0))
  assert.ok(Number.isFinite(whole))
  assert.ok(widest()<.5,'before the snap the tape is fine strips')
  tape.snap()
  for(let i=0;i<3*30;i++)tape.update(1/30)
  assert.ok(widest()<.5,'no triangle spans the gap after the snap')
  let inner=Infinity
  for(let i=0;i<pos.count;i++)inner=Math.min(inner,Math.abs(pos.getX(i)))
  assert.ok(inner>2,'each half hangs from its own post, inner end '+inner.toFixed(2))
})
