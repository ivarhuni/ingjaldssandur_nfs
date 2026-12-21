// Rehearse each filmed take on the same 120 Hz controls. Between the green
// light and the jump to the finish the crank, gear cuts and tyre positions never reset.
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import 'tsx/esm'
import {EngineCore} from '../../../src/engine-core-worklet.js'
import {motors,rate,duration,clip,db,lerp,ease,white,band,mark,strike,rush,note} from './studio.mjs'
const {engineSpecs}=await import('../../../src/engine-specs.ts')
const {gravelStrip}=await import('../../../src/descent-audio.ts')
const {makeDriver}=await import('../drive.ts')
const step=rate/120
const cuts=JSON.parse(readFileSync(new URL('../cuts.json',import.meta.url),'utf8'))
assert.equal(cuts.at(-1)[0],duration)
const intros={ignition:120,joi:510,diesel:126,gudni:617,visor:62,kristjan:680}
const road=[0,1].map(side=>{
  const textured=new Float32Array(rate*3+side*241)
  gravelStrip(textured,Float32Array.from({length:textured.length},white),rate,side*rate)
  return textured
})

function camera(shot,tick,id) {
  const i=Math.min(shot.mic.length-1,Math.floor(tick/2))
  if(i<0)return {d:id===shot.hero?6:15,pan:0}
  const a=shot.mic[i].cars.find(c=>c.id===id)
  if(!a)return {d:99,pan:0}
  const b=shot.mic[i+1]?.cars.find(c=>c.id===id)
  return b && tick%2 ? {d:(a.d+b.d)*.5,pan:(a.pan+b.pan)*.5} : a
}

class Motor {
  constructor(id) {
    this.id=id
    this.diesel=id.startsWith('massey')
    this.bike=id==='motorbike'
    this.voice=new EngineCore(rate,engineSpecs[id])
    this.left=new Float32Array(step)
    this.right=new Float32Array(step)
    this.dcL=this.dcR=this.loL=this.loR=this.last=this.gain=this.pan=0
    this.motion=0
    this.gear=1
    this.rpm=1100
    this.cut=0
    this.tyre=[0,1].map(side=>({pos:rate*side,low:band(this.diesel?116:174,.97),
      rasp:band(1030,1.7),spray:band(3740,.84),ring:band(1820,4.2)}))
  }
  // The driver has a recorded tachometer. Bots report only road speed,
  // so run a hysteretic six-speed automatic gearbox for their off-axis pass.
  drive(t,car,primary,r,shot,frame,gate) {
    const {d,pan}=camera(shot,frame,this.id)
    const lead=shot.hero===this.id, intro=shot.at<21.6
    const speed=car.speed, power=car.boost?1:0
    const target=primary?r.throttle:car.brake?.04:.82
    let rpm=r.rpm
    if(!primary) {
      const maximum=[0,14,23,32,41,51,61]
      if(speed>.965*maximum[this.gear]&&this.gear<6){this.gear++;this.cut=.092}
      else if(this.gear>1&&speed<maximum[this.gear]*.53){this.gear--;this.cut=.055}
      const launch=speed<.1?2260+970*Math.sin(t*8+this.id.length):2050
      this.rpm+=.119*(Math.max(launch,7000*speed/maximum[this.gear])-this.rpm)
      rpm=this.rpm
    } else if(r.gear!==this.gear) {
      if(this.last && lead) {
        mark(t,'gear',{id:this.id,gear:r.gear})
        strike(t,'lever',-15,pan*.57,this.diesel?.72:1.17)
        strike(t+.044,'exhaust',this.bike?-13:-17,-.21,this.diesel?.78:1)
        rush(t+.02,.31,this.diesel?1730:2650,-21,pan*.58)
      }
      this.cut=r.gear>this.gear?.122:.084
      this.gear=r.gear
    }
    this.cut=Math.max(0,this.cut-1/120)
    if(!frame || !this.last) this.motion=0
    else this.motion+=.095*(Math.max(-43,Math.min(43,(d-this.last)*120))-this.motion)
    this.last=d
    const doppler=343/(343+this.motion)
    const torque=rpm*doppler*(1-.48*ease(t,64.13,64.76))
    this.voice.render(this.left,this.right,torque,target,clip(this.cut/.042),power)
    // Distance colours the intake. During camera changes each real engine
    // keeps running and glides to the new listener over a few frames.
    const proximity=Math.min(1,9/(d+2))
    // No camera cut between the two leaders. Keep the actual motion
    // and interpolate both stage presence and tyre wash over 300 ms.
    const blend=ease(t,61.05,61.35)
    const weight=shot.id==='dash'?(this.bike?1-blend:this.diesel?blend:0):Number(lead)
    const trim=(this.diesel?3.5:this.bike?-1.9:0)-8*(1-weight)+(intro?1.6:0)
    const closeUp=t>=36 ? weight*(t>=60?2.5:1.35):0
    const body=3*ease(t,42.98,43.26)*ease(t,49.36,49.09)
    const pass=shot.id==='dash'?4.5*weight:0
    const level=gate*db(-8+trim+closeUp+body+pass)*(.095+.905*proximity**.79)
    const angle=pan*.78
    const air=.13+proximity*.63
    const roll=clip(speed/33),slip=primary && r.drifting?1:.26*Math.abs(car.steer)
    const asphalt=['visor','kristjan'].includes(shot.id)
    const start=Math.round(t*rate)
    for(let i=0;i<step;i++) {
      const j=(start+i)*2
      this.gain+=(level-this.gain)*.00061
      this.pan+=(angle-this.pan)*.00052
      this.loL+=(this.left[i]-this.loL)*air
      this.loR+=(this.right[i]-this.loR)*air
      this.dcL+=.0038*(this.loL-this.dcL)
      this.dcR+=.0038*(this.loR-this.dcR)
      let l=this.loL-this.dcL,r=this.loR-this.dcR
      if(weight>0 && speed>0) {
        for(let c=0;c<2;c++) {
          const hit=this.tyre[c], v=white()
          const grit=road[c]
          hit.pos=(hit.pos+.27+.94*roll)%grit.length
          const index=Math.floor(hit.pos)
          const low=hit.low(v)*.49, rim=hit.rasp(v)*.16
          const dirt=lerp(grit[index],grit[(index+1)%grit.length],hit.pos-index)
          const sound=asphalt?(.19*hit.spray(v)+rim):(.25*dirt+rim+slip*.52*hit.ring(v))
          const value=(sound+low)*Math.sqrt(roll)*weight
          if(c)r+=value
          else l+=value
        }
      }
      motors[j]+=this.gain*l*Math.sqrt(1-this.pan)
      motors[j+1]+=this.gain*r*Math.sqrt(1+this.pan)
    }
  }
}

function item(t,e,shot,frame,car) {
  const {d,pan}=camera(shot,frame,car.id)
  const gain=(car.id===shot.hero?0:-5)-Math.min(14,d/4), side=.68*pan
  mark(t,e.kind,{item:e.item,id:car.id,event:e.id})
  if(e.kind==='pickup') {
    strike(t,'cog',gain-12,side)
    note(t+.047,740,988,.278,gain-19,side)
    note(t+.156,1480,1480,.24,gain-22,side)
  } else if(e.kind==='pad') {
    for(let i=0;i<4;i++)strike(t+i*.042,'lever',gain-15,side*.5-.33+i*.22,.71+.17*i)
    rush(t,.51,1630,gain-17,side-.23,side+.23)
  } else if(e.kind==='hit'||e.kind==='block') {
    strike(t,e.kind==='block'?'rail':e.item==='tyre'?'tyre':e.item==='bale'?'hay':'panel',gain-8,side)
    note(t,150,52,.39,gain-13,side)
    rush(t,.38,840,gain-15,side)
  } else if(e.kind==='use') {
    const thrown=e.item==='bale'||e.item==='tyre'
    strike(t,thrown?'tyre':'lever',gain-13,side)
    rush(t,thrown?.55:.44,thrown?554:2300,gain-16,side,-.72*side)
    if(e.item==='bale'&&car.id===shot.hero){
      rush(t+.044,.61,918,gain-11,side-.29,.61,.058)
      strike(t+.034,'hay',gain-12,side+.13,1.31)
    }
    if(e.item==='turbo')note(t+.025,144,520,.32,gain-17,side)
    if(e.item==='shield')note(t+.042,988,1318.5,.43,gain-20,side)
    if(e.item==='oil')note(t,326,84,.27,gain-19,side)
  } else if(e.kind==='warning'&&car.id===shot.hero) {
    for(const at of [t,t+.157])note(at,880,852,.18,gain-20,side)
  }
}

export function rehearse(folder,pilot) {
  const shots=cuts.slice(0,-1).map(([at,id,hero],index)=>{
    const file=join(folder,'shots',String(index).padStart(2,'0')+'-'+id+'.json')
    const capture=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null
    const mic=capture?.mic??[],end=cuts[index+1][0],count=Math.round((end-at)*60)
    if(hero && !pilot){
      assert(capture?.name===id && capture.count===count && mic.length===count,
        'Missing complete camera for '+id+'. Render all shots first, or use --pilot for an estimate.')
      for(const {tick,cars} of mic){
        assert(Number.isSafeInteger(tick)&&tick>=0 && cars.some(c=>c.id===hero),'Missing subject in '+id)
        assert(cars.every(c=>Number.isFinite(c.d+c.pan+c.speed)&&c.d>=0&&Math.abs(c.pan)<=1),
          'Invalid microphone in '+id)
      }
    }
    return {at,id,hero,end,mic,count}
  }).filter(s=>s.hero)
  const film=shots.map(({id,at,hero,mic,count})=>({id,at,hero,frames:mic.length,count,first:mic[0]?.tick,
    maxSpeedError:0,maxTickError:0}))
  // Each finish shot jumps to a different race time, always in the
  // same four-car simulation. Only the lens moves to Kristján or Guðni.
  // Formation and signal share the same running engines through the grid countdown.
  const sequences=[...shots.filter(s=>s.at<21.6).map(s=>[s]),shots.filter(s=>s.at>=21.6&&s.at<60),
    ...shots.filter(s=>s.at>=60).map(s=>[s])]
  for(const sequence of sequences) {
    const shot=sequence[0],start=shot.at,finish=sequence.at(-1).end
    const site=['diesel','gudni'].includes(shot.id)?'saebol':['visor','kristjan'].includes(shot.id)?'airport':'brekka'
    const sim=makeDriver(site,start<21.6?shot.hero:'cx30',start<21.6)
    const first=shot.mic[0]?.tick??intros[shot.id]??({signal:72,dash:28268,light:29018})[shot.id]??0
    const r=sim.advance(first)
    const count=start<21.6?1:r.racers.length
    const engines=r.racers.slice(0,count).map(car=>new Motor(car.car.id))
    let seen=r.items.events.at(-1)?.id??-1,boost=Boolean(r.player.boost&&r.boostRequested),tier=r.driftTier,impact=r.impact,switched=0,launched=r.miniTurbo>0
    const bike=r.racers.find(car=>car.car.id==='motorbike')
    let bikeBoost=bike?.boost
    const ticks=Math.round((finish-start)*120)
    for(let step=0;step<ticks;step++) {
      const t=start+step/120
      if(t>=sequence[switched].end)switched++
      const base=sequence[switched],frame=Math.round((t-base.at)*120)
      const view=base.id==='dash' && frame>=144?{...base,hero:'massey'}:base
      const elapsed=base.id==='light'?Math.min(step,216):step
      // Use the recorded shutter tick, including the held grid and the
      // final orbit held on the stripe. Interpolate half-frame audio updates.
      const sample=view.mic[frame>>1], next=view.mic[(frame>>1)+1]
      const predicted=shot.id==='formation'?Math.max(0,step-216):first+elapsed
      const tick=sample ? (frame%2 ? (next?Math.floor((sample.tick+next.tick)*.5):Math.max(sample.tick,predicted)) : sample.tick) : predicted
      sim.advance(tick)
      const actual=!(frame%2)&&sample
      if(actual) {
        const record=film.find(s=>s.id===view.id)
        record.maxTickError=Math.max(record.maxTickError,Math.abs(sim.tick-actual.tick))
        for(const car of actual.cars.slice(0,count)) {
          const measured=r.racers.find(p=>p.car.id===car.id)
          record.maxSpeedError=Math.max(record.maxSpeedError,Math.abs(measured.speed-car.speed))
        }
      }
      if(!frame)mark(t,'lens',{id:view.id,car:view.hero,tick:sim.tick})
      const release=view.id==='light'?.69:view.id==='dash'?.081:.178
      const gate=ease(t,start,start+.064)*ease(t,finish,finish-release)
      for(let j=0;j<engines.length;j++)engines[j].drive(t,r.racers[j],!j,r,view,frame,gate)
      if(t<24)continue
      for(const event of r.items.events)if(event.id>seen){
        seen=event.id
        // The CX-30 is still far from the leaders during their finish shot.
        if(view.id==='dash'&&event.racer===0)continue
        // Keep the thrown bale that reaches the hero. Skip incidental
        // Lancer cues when the car is distant or outside the image.
        if(r.racers[event.racer].car.id==='lancer'&&event.item!=='bale'){
          const mic=camera(view,frame,'lancer')
          if(mic.d>24||Math.abs(mic.pan)>.97)continue
        }
        if(start>=60&&event.kind==='pad'&&r.racers[event.racer].car.id!==view.hero)continue
        item(t,event,view,frame,r.racers[event.racer].car)
      }
      const applied=r.player.boost && r.boostRequested
      // Cut into the last nitro run already in progress. Keep the exhaust
      // sweep and omit the lever click that belongs to its earlier onset.
      const entering=view.id==='light'&&frame===0
      const bikeLaunch=view.hero==='motorbike'&&bike?.boost&&!bikeBoost
      bikeBoost=bike?.boost
      if(bikeLaunch||view.hero==='cx30'&&applied&&(!boost||entering)) {
        mark(t,entering?'nitro-tail':'nitro',{car:view.hero,tick:sim.tick})
        rush(t,.53,1910,-18,-.3,.53)
        if(!entering)strike(t,'lever',-16,.13)
        note(t,153,45,.46,-20)
      }
      boost=applied||boost && r.boostRequested
      if(r.driftTier>tier && view.hero==='cx30' && t<58.6){
        mark(t,'tier',{tier:r.driftTier})
        strike(t,'cog',-16,.17)
        note(t,[0,659,880,1175][r.driftTier],[0,659,880,1175][r.driftTier],.39,-21)
      }
      tier=r.driftTier
      if(r.miniTurbo>0&&!launched&&view.hero==='cx30') {
        const n=r.miniTurboTier||1
        mark(t,'drift-release',{tier:n,tick:sim.tick})
        strike(t,'panel',-14,-.23,1.48)
        note(t,155,49,.21,-17,-.23)
        strike(t+.021,'lever',-18,.38,1.17)
        rush(t+.039,.44,1190,-20+n,.21,-.26)
        rush(t+.047,.39,3150,-23,-.26,.41)
      }
      launched=r.miniTurbo>0
      if(view.hero==='cx30' && r.impact-impact>.09) {
        mark(t,'contact')
        strike(t,r.impactKind==='fence'?'timber':'panel',-11,r.impactSide*.66)
      }
      impact=r.impact
    }
  }
  for(const shot of film)assert(shot.maxSpeedError<.001&&shot.maxTickError===0,'Mismatched drive and camera: '+shot.id)
  return film
}
