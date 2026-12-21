// Used only by the local headless renderer. No changes to shipped audio code.
import {Soundtrack,Studio,motors,exhaust} from '../../src/audio'
import {terrainFor} from '../../src/terrain-height'
import {DescentTyres} from '../../src/descent-audio'
import {Landscape} from './landscape-sound'
import {onGravel,runwayBlend} from '../../src/road-surface'
import {route} from './route'
import {makeDriver} from '../fjord-film/drive'
const sampleRate=48000,channels=16
const clamp=(x:number)=>Math.max(0,Math.min(1,x))

// Rivals have positions, acceleration and indicated braking in Race. They
// don't have a simulated crank. Use the actual game's waveform per model
// and estimate their revs from road speed using the six game ratios.
function rivalVoice(ctx,studio,driver,output,index,gravel){
 const motor=motors[driver.car.id]
 const pipe=new BiquadFilterNode(ctx,{type:'lowpass',frequency:900,Q:.7})
 const level=new GainNode(ctx,{gain:0})
 pipe.connect(level)
 level.connect(output,0,index)
 const engine=studio.osc(exhaust(ctx,motor),10)
 engine.connect(pipe)
 const intake=studio.osc(studio.reed,40)
 intake.connect(new GainNode(ctx,{gain:.29})).connect(pipe)
 engine.start(0)
 intake.start(0)
 // Each rival also excites the original gravel sample with its own tyre
 // contact, brake and slip telemetry, at a separate starting offset.
 const rubber=new DescentTyres(driver.car,()=>{})
 const roll=new AudioBufferSourceNode(ctx,{buffer:studio.gravelLoop(),loop:true})
 const tread=new GainNode(ctx,{gain:0})
 roll.connect(tread)
 tread.connect(output,0,index)
 roll.start(0,.43+(index-8)*.548)
 const ratios=[.24,.395,.55,.705,.855,1]
 let previous=0,gear=0,cut=0
 const top=driver.car.topSpeed/3.6
 return (t:number)=>{
   const dv=(driver.speed-previous)*60
   previous=driver.speed
   const speed=driver.speed/top
   if(speed/ratios[gear]>.94&&gear<5){gear++;cut=.105}
   if(speed/ratios[gear]<.54&&gear>0){gear--;cut=.073}
   const load=(driver.brake?.12:clamp(.36+dv/12))*(1-.58*clamp(cut/.05))
   cut=Math.max(0,cut-1/60)
   const rpm=Math.min(7200,Math.max(910+load*1020,7200*speed/ratios[gear]))
   const base=rpm*motor.rate/120
   const aim=(p:AudioParam,v:number,k=.042)=>p.setTargetAtTime(v,t,k)
   rubber.update(driver,false,1/60,t)
   aim(roll.playbackRate,rubber.rate)
   aim(tread.gain,gravel?rubber.gain*.81:0)
   aim(engine.frequency,base)
   aim(intake.frequency,base*motor.pulses.length*1.008)
   aim(level.gain,.20+load*.15+rpm/7200*.072)
   aim(pipe.frequency,(420+rpm/11+920*load)*motor.color)
 }
}
window.ride=async({track,car,sky,first,end})=>{
 let seed=Array.from(track+car+sky).reduce((v,ch)=>Math.imul(v,31)+ch.charCodeAt(0)>>>0,9162083)
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const n=(end+96-first)*400
 const ac=new OfflineAudioContext(channels,n,sampleRate)
 let t=0
 Object.defineProperty(ac,'currentTime',{get:()=>t})
 const d=makeDriver(track,car)
 const r=d.race
 const s=new Soundtrack()
 s.mode('race')
 s.weather(sky==='rain')
 const studio=s.studio=new Studio(ac)
 s.settings(.8,0,.85)
 const p=r.player
 const output=new ChannelMergerNode(ac,{numberOfInputs:channels})
 output.connect(ac.destination)
 const pair=(bus,k)=>{
   bus.disconnect()
   const split=new ChannelSplitterNode(ac,{numberOfOutputs:2})
   bus.connect(split)
   split.connect(output,0,k);split.connect(output,1,k+1)
 }
 const opponents=r.racers.slice(1).map((b,i)=>rivalVoice(ac,studio,b,output,8+i,onGravel(r.track)))
 const contact=new DescentTyres(p.car,()=>{})
 const gravel=new AudioBufferSourceNode(ac,{buffer:studio.gravelLoop(),loop:true})
 const gravelPan=new StereoPannerNode(ac)
 const gravelGain=new GainNode(ac,{gain:0})
 gravel.connect(gravelPan).connect(gravelGain)
 pair(gravelGain,11)
 gravel.start(0)
 const events=[],frames=[]
 let count=4,gear=r.gear,boost=p.boost,drift=r.drifting,place=r.position,brake=p.brake
 const layout=route(r.track),terrain=terrainFor(r.track)
 const deck=new GainNode(ac)
 deck.connect(output,0,15)
 const contacts=[]
 // DescentTyres computes each contact between the previous and current
 // sample. Backdate just those two game voices by one update so the
 // exported waveform starts at the physical crossing on the film clock.
 if(layout.stage){
    const note=studio.note.bind(studio),burst=studio.burst.bind(studio)
    studio.burst=(out,t,pitch,q,length,...args)=>{
      if((pitch===445||pitch===570)&&length===.09){
        const contact=t-1/60
        contacts.push({when:contact,tick:first+120*contact,rear:pitch===445,pitch})
        return burst(deck,contact,pitch,q,length,...args)
      }
      return burst(out,t,pitch,q,length,...args)
    }
    studio.note=(out,t,voice,pitch,length,...args)=>{
      if((pitch===129||pitch===107)&&length===.14)return note(deck,t-1/60,voice,pitch,length,...args)
      return note(out,t,voice,pitch,length,...args)
    }
 }
 const valley=new Landscape(studio,r.track)
 valley.mode('race')
 for(let tick=first;tick<end+96;tick+=2){
   d.advance(tick)
   t=(tick-first)/120
   valley.drive(r)
   s.update(1/60,r)
   if(tick===first){
     const road=s.road
     pair(road.bus,0)
     pair(valley.bus,2)
     if(s.rain)pair(s.rain.bus,4)
     road.wind.disconnect();road.wind.connect(output,0,6)
     road.skid.disconnect();road.skid.connect(output,0,7)
     road.rivalLevel.disconnect()
     // Keep all turbo and mechanical events in the stereo bus. The block
     // note and ignition rattle move with the front of the car.
     road.power.disconnect();road.power.connect(output,0,13)
     road.air.disconnect();road.air.connect(output,0,14)
   }
   for(const update of opponents)update(t)
   contact.update(p,r.drifting,1/60,t)
   gravel.playbackRate.setTargetAtTime(contact.rate,t,.045)
   gravelGain.gain.setTargetAtTime(!layout.stage&&onGravel(r.track)?contact.gain:0,t,.018)
   gravelPan.pan.setTargetAtTime(contact.pan,t,.055)
   if(s.road.induction){
     const {shift,kick,vent}=s.road.induction
     if(shift||kick||vent)events.push({tick,shift,kick,vent})
   }else{
     if(gear!==r.gear)events.push({tick,shift:Math.sign(r.gear-gear)})
     if(boost!==p.boost)events.push({tick,kick:p.boost,vent:!p.boost})
   }
   if(Math.ceil(r.countdown)<count){
      count=Math.ceil(r.countdown)
      if(count>0)events.push({tick,count})
      else if(r.time<.35)events.push({tick,go:true})
   }
   if(gear!==r.gear)events.push({tick,gear:r.gear})
   if(place!==r.position)events.push({tick,place:r.position})
   if(boost!==p.boost)events.push({tick,boost:p.boost})
   if(brake!==p.brake)events.push({tick,brake:p.brake})
   if(drift!==r.drifting)events.push({tick,drift:r.drifting})
   gear=r.gear;place=r.position;boost=p.boost;brake=p.brake;drift=r.drifting
   const cars=r.racers.map(v=>{
     const f=r.track.at(v.distance)
     f.position.addScaledVector(f.right,v.lateral)
     f.position.y+=v.car.id.startsWith('massey')?1.19:.74
     const axis=f.forward.multiplyScalar(Math.cos(v.yaw)).addScaledVector(f.right,Math.sin(v.yaw))
     return {id:v.car.id,boost:v.boost,yaw:v.yaw,ss:v.sideSpeed,axis:axis.toArray(),right:f.right.toArray(),xyz:f.position.toArray(),speed:v.speed,lateral:v.lateral,distance:v.distance,brake:v.brake}
   })
   const {xyz}=cars[0]
   const shore=xyz[2]-terrain.shoreline(xyz[0]),river=terrain.riverDistance(xyz[0],xyz[2])
   frames.push({tick,shore,river,runway:runwayBlend(r.track,p.distance),countdown:r.countdown,assistBraking:r.assistBraking,throttle:r.throttle,gear,place,boost,drift,brake,speed:p.speed,lateral:p.lateral,distance:p.distance,
     yaw:p.yaw,steer:p.steer,sideSpeed:p.sideSpeed,input:{...d.input},impact:d.impact,rpm:r.rpm,cars})
 }
 const buffer=await ac.startRendering()
 const db=[]
 for(let c=0;c<channels;c++){
   const values=buffer.getChannelData(c)
   let e=0
   for(let i=0;i<n;i++)e+=values[i]**2
   db.push(+(10*Math.log10(e/n)).toFixed(2))
 }
 // Keep one render in the browser. One channel at a time across CDP
 // avoids a second full copy and excessive transient base64 strings.
 window.audio=buffer
 return {track,car,sky,first,end,layout,contacts,gravel:onGravel(r.track),n,channels,sampleRate,db,frames,events}
}
window.pull=async(first,count)=>{
 const parts=[]
 for(let c=first;c<first+count;c++)parts.push(window.audio.getChannelData(c))
 return new Promise(resolve=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result.split(',')[1])
   reader.readAsDataURL(new Blob(parts))
 })
}
