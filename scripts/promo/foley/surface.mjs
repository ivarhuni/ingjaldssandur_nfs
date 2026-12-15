// All surface sound is generated from the wheel motion and seeded noise.
// Reuse the game's irregular contact generator for each independent rut.
import { tsImport } from 'tsx/esm/api'
import { voice,mode,sampleRate as hz,curve,clamp,noise,random,tau,field,gust } from './studio.mjs'

const {gravelStrip}=await tsImport('../../../src/descent-audio.ts',import.meta.url)
const paths=[0,1].map(channel=>{
  const out=new Float32Array(hz*3+137*channel)
  const source=Float32Array.from({length:out.length},noise)
  gravelStrip(out,source,hz,channel*hz)
  return out
})

export const surfaces=[]
export function rolling(at,length,gain,surface,config) {
  // The paved strip is silent apart from tyre and suspension noise.
  const {speed,pan=0,slip=0,tractor=false,range}=config
  const snow=surface==='snow', pavement=surface==='paved', wet=surface==='wet'
  const grass=surface==='grass',sand=surface==='sand'
  const gravel=!snow&&!pavement&&!grass&&!sand
  surfaces.push({at,length,surface,gain})
  for (const side of [-1,1]){
    const velocity=typeof speed==='number'?()=>speed:curve(speed)
    const distance=range?curve(range.map((r,i)=>[i/60+.055,r])):null
    const minimum=range?Math.min(...range):0
    const near=typeof pan==='function'?pan:()=>pan
    const texture=paths[side<0?0:1]
    const chest=mode(snow?114:167,.73),ragged=mode(snow?1400:930,1.26)
    const edge=mode(snow?4900:wet?3580:2180,.76),soft=mode(580,.4)
    const arch=mode(845+131*side,2.65),tick=mode(2920+220*side,1.67)
    const ripple=mode(11+side*2,.91)
    let turn=random(),pos=random()*texture.length,pressure=0,stone=0,pace=0,v=0,spread=0
    voice(at,length,gain,(t,p,i)=>{
      if(i%48===0){
        v=Math.abs(velocity(t))
        pace=clamp(v/52)
        pressure=clamp(v/5)*(.17+.87*Math.sqrt(pace))
        if(distance)pressure*=.23+.77*minimum/distance(t)
        spread=near(t,p)
      }
      const white=noise()
      const jitter=ripple(white)
      turn+=(tractor?16/5.4:1/2.18)*v/hz
      const cleat=.5+.5*Math.cos(tau*turn)
      const envelope=Math.max(.37,.93+4.75*jitter+.14*Math.sin(t*7.8+side))
      const deep=chest(white),scrape=ragged(white),hiss=edge(noise())
      let line
      if (snow) {
        // Snow cushions gravel impacts but gives way to a soft granulated rush.
        const fan=.64+.26*Math.sin(t*4.1+.47*side)+.11*Math.cos(t*14.1)
        line=1.91*deep+.64*scrape+1.08*hiss*fan*(1+.39*slip)+.34*cleat*soft(white)
      } else if(grass||sand) {
        // Short grass rustles against the tread, while the strand gives
        // a much softer hiss than stones against a steel wheel arch.
        line=1.64*deep+.66*scrape+(grass?.29:.78)*hiss+.43*soft(white)
        if(tractor)line+=cleat**5*2.14*deep
      } else if(gravel) {
        pos+=.33+1.12*pace+.19*slip
        if(pos>=texture.length)pos-=texture.length
        const index=Math.floor(pos)
        const sample=texture[index]+(texture[(index+1)%texture.length]-texture[index])*(pos-index)
        // A handful of discrete reflected stone ticks in the wheel housing
        // sit over the continuous fines. The shell softens under a wet film.
        if(random()<(24+pace*104+54*slip)/hz)stone+=.23+.77*random()
        stone*=.989
        const impulse=stone*noise()
        const ticks=arch(impulse)*1.05+tick(impulse)*.83
        line=2.1*deep+.84*scrape+((wet?.84:.39)+.18*slip)*hiss
          +(1.57*sample+ticks)*(wet?.48:1)*(1+.43*slip)
        if(tractor)line+=cleat**5*(2.42*deep+.44*scrape)
      } else {
        line=1.32*deep+.49*scrape+.22*hiss+.29*soft(white)
      }
      return line*pressure*envelope
    },{attack:.084,release:.17,pan:()=>spread*.64+side*.37,echo:.048})
  }
}

// Diffuse rain, fine splashes on wet dirt and individual drops on sheet
// metal. Each drop excites the same panel at a different point and level.
export function downpour(at,length,gain) {
  field(at,length,gain-1.3,'rain',.4)
  for(const side of [-1,1]){
    const panel=mode(298+42*side,3.9),hollow=mode(709+76*side,5.9)
    const edge=mode(1625+132*side,3.7),glass=mode(3450+162*side,2.86)
    let s=0,d=0
    voice(at,length,gain+1.4,t=>{
      if(random()<(259+61*Math.sin(2.2*t+side))/hz)s+=.18+random()**3
      if(random()<69/hz)d+=.21+.82*random()
      s*=.985
      d*=.992
      const top=s*noise(),bottom=d*noise()
      return panel(bottom)*6.7+hollow(top)*2.6+edge(bottom)*1.7+glass(top)*1.4
    },{attack:.23,release:.39,pan:.65*side,echo:.057})
  }
}

export function shore(at,length,gain){
  field(at,length,gain-1,'sea',.51)
  for(const side of [-1,1]){
    const low=mode(82,.87),wash=mode(456,.82),foam=mode(2320,.61)
    const thin=mode(4990,.89)
    voice(at,length,gain,t=>{
      const travel=t-.22*side,cycles=travel*.209+.039*Math.sin(travel*1.64)
      const front=.5+.5*Math.sin(tau*cycles),back=.5+.5*Math.sin(tau*cycles-1.66)
      const n=noise()
      return 2.18*low(n)*front+1.03*wash(n)*front*front+.71*foam(noise())*front**4+.25*thin(n)*back
    },{attack:.67,release:.96,pan:side*.76,echo:.06})
  }
  if(length>4)gust(at+.36,Math.min(length-.68,5.3),gain-5,.46,-.37,.7)
}
