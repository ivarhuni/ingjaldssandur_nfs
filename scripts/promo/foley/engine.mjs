import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { voice, noise, random, mode, slew, mix, curve, tau, sampleRate, burst, thud } from './studio.mjs'

// Use the original game motor table and its exhaust Fourier coefficients.
const source=readFileSync(new URL('../../../src/audio.ts',import.meta.url),'utf8')
const file=ts.createSourceFile('audio.ts',source,ts.ScriptTarget.Latest,true)
const core=file.statements.filter(s=>
  ts.isFunctionDeclaration(s) && s.name?.text==='exhaust' ||
  ts.isVariableStatement(s) && s.declarationList.declarations[0].name.getText(file)==='motors')
if(core.length!==2)throw Error('Expected the game motor bank and exhaust oscillator')
const declarations=core.map(s=>'export '+s.getText(file)).join('\n')
const body=ts.transpile(declarations,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022})
const {motors,exhaust}=await import('data:text/javascript;base64,'+Buffer.from(body).toString('base64'))
const tables=new Map()
function cylinderBank(id) {
  if(tables.has(id))return tables.get(id)
  const motor=motors[id]
  if(!motor)throw Error('Unknown EDL engine '+id)
  const [a,b]=exhaust({createPeriodicWave:(real,imag)=>[real,imag]},motor)
  // At 7,400 rpm the highest game partial is under 9 kHz. Tabulate all
  // 128 harmonics once per vehicle for the rotating exhaust oscillator.
  const bank=new Float32Array(4097)
  let energy=0
  for(let i=0;i<4096;i++) {
    let sample=0
    for(let harmonic=1;harmonic<a.length;harmonic++) {
      const phase=tau*harmonic*i/4096
      sample+=a[harmonic]*Math.cos(phase)+b[harmonic]*Math.sin(phase)
    }
    bank[i]=sample
    energy+=sample*sample
  }
  bank[4096]=bank[0]
  const norm=Math.sqrt(4096/energy)
  const waveform=p=>{
    const h=p*4096, i=(h|0)&4095
    return norm*mix(bank[i],bank[i+1],h-(h|0))
  }
  const kit={...motor,waveform}
  tables.set(id,kit)
  return kit
}

export const engines=[]
// Each curve uses local seconds and indicated rpm. A pass describes
// [time of closest approach, signed speed in m/s, lateral clearance].
export function drive(id,start,duration,points,gain,opts={}) {
  const motor=cylinderBank(id)
  const tractor=id.startsWith('massey'), turbo=['massey-max','massey-super','lancer','legacy01','legacy03'].includes(id)
  const n=motor.pulses.length
  const {pass,pan=0,mixAir=.39,attack=.097,release=.16}=opts
  const pitch=curve(points)
  const camera=opts.range?.length ? curve(opts.range.map((r,i)=>[i/60+.055,r])) : null
  const clearance=camera?Math.min(...opts.range):1
  let cameraRange=clearance,cameraSpeed=0,previous=camera?.(0)??1
  const box=mode(tractor?154:227,1.81)
  const body=mode(tractor?364:518,1.34)
  const steel=mode((tractor?1780:2250)*motor.color**.34,1.02)
  const rattle=mode(740* motor.color,.68),charger=mode(turbo?2750:1210,1.5)
  const frame=mode(383,2.45), bolts=mode(1420,3.2), cap=mode(2540,1.4)
  let lag=0, valve=0
  const speed=pass?.[1]??0, near=pass?.[2]??1, closest=pass?.[0]??0
  let phase=random(),intake=random(),whistle=0,filter=0,mechanical=0,shadow=0
  let pedalling=0,wow=0,velocity=0,rpm=0,old=points[0][1],load=.45,delay=0
  const pipe=new Float32Array(4096), early=tractor?1140:743
  let position=0
  let peak=0,rms=0
  voice(start,duration,gain,(t,f,i)=>{
    // Interpolate sub-frame rotational speed; let a negative slew close
    // the butterfly briefly during shifts. A distant pass lowers cut-off.
    if(i%48===0){
      if(camera) {
        cameraRange=camera(t)
        // Average over several camera frames to reject track-mesh jitter.
        const speed=Math.max(-70,Math.min(70,1000*(cameraRange-previous)))
        cameraSpeed+=.023*(speed-cameraSpeed)
        previous=cameraRange
      }
      rpm=pitch(t)
      const delta=(rpm-old)/9
      old=rpm
      load+=.037*(Math.min(1,Math.max(.014,.21+.49*rpm/6900+delta))-load)
      velocity=rpm*motor.rate/(120*sampleRate)
    }
    const path=(t-closest)*speed
    const range=Math.sqrt(path*path+near*near)
    const radial=camera?cameraSpeed:speed*path/range
    const doppler=343/(343+radial)
    const view=camera?clearance/cameraRange:near/range
    const moving=.35+.65*view
    const level=.068+.932*Math.pow(view,.788)
    // A chase camera can reframe a pass without changing the relative
    // speed or clearance used for its Doppler shift.
    position=pass && opts.pan===undefined ? path/range*.86 : typeof pan==='function'?pan(t,f):pan
    const white=noise()
    wow+=.00145*(white-wow)
    pedalling+=.00023*(noise()-pedalling)
    const wobble=1+(tractor?.189:.072)*wow+.25*pedalling+.0029*Math.sin(t*17.16)
    const turn=velocity*doppler*wobble
    phase+=turn
    intake+=turn*n*1.0049
    const expel=motor.waveform(phase)
    const fire=Math.sin(tau*phase*n)
    // A second, slightly detuned vacuum pulse and a short pipe delay
    // supply low-frequency torque without a pitched musical bass layer.
    const intakeTone=.41*Math.sin(tau*intake)+.19*Math.sin(2*tau*intake+.63)
    const irregular=.7+.25*Math.sin(tau*phase)+.13*fire
    const cut=slew((470+rpm*.127+load*1250)*motor.color*moving)
    filter+=cut*(expel-filter)
    const torque=box(filter), rasp=body(filter), hit=steel(white)
    mechanical+=.36*(Math.abs(expel)-mechanical)
    const tappet=(.19*hit+.185*rattle(white))*mechanical*irregular
    // When the injector opens, the window frame responds first, then
    // the cap and looser fittings. A closed cab damps the upper chatter.
    let chassis=0
    if (tractor) {
      const open=id==='massey'||id==='massey-rod'
      const pulse=(.5+.5*fire)**10
      valve+=.14*(pulse-valve)
      lag+=.009*(valve-lag)
      const exciter=white*(.056+.96*valve+.48*lag)
      chassis=1.47*frame(exciter)+.87*bolts(exciter)+(open?.59:.31)*cap(exciter)
    }
    const oldPipe=pipe[(i-early)&4095]
    pipe[i&4095]=filter
    shadow+=.15*(oldPipe-shadow)
    whistle+=tau*(820+rpm*.32)*doppler/sampleRate
    const spool=turbo?(.026*Math.sin(whistle)+.124*charger(white))*load:0
    const pull=.45+.68*load
    const core=filter*.63+torque*.43+rasp*.47+shadow*.158+intakeTone*mixAir
    const action=core*pull+tappet*(tractor?2.04:1.11)+spool
    const motorTone=Math.tanh((action+chassis)*1.34)*1.47
    delay+=Math.min(.98,.11+moving*.79)*(motorTone-delay)
    const value=(delay+.064*fire)*level
    peak=Math.max(peak,Math.abs(value))
    rms+=value*value
    return value
  },{attack,release,pan:()=>position,echo:tractor?.131:.109})
  engines.push({start,id,duration,gain,pass,peak,rms:Math.sqrt(rms/(duration*sampleRate))})
}

// Let the short stacks speak separately from the high-revving race
// engines. A three-cylinder four-stroke produces three pressure fronts per
// two turns. Each excites the metal at the mouth and the air in the stack.
// Unsteady spacing, different resonances and slow off-throttle gaps keep
// the five machines distinct in mono, including on small speakers.
export function stack(id,at,length,points,gain,pan) {
  const [pipe,rattle,uneven,decay]={
    massey:[115,1310,.149,91],
    'massey-rally':[152,2110,.079,105],
    'massey-rod':[92,820,.132,67],
    'massey-super':[176,2560,.048,147],
    'massey-max':[132,1620,.096,91],
  }[id]
  const speed=curve(points),valve=mode(rattle,1.64),cab=mode(pipe*3.17,1.44)
  const levels=[1,.79,.93], jitter=[1,-.87,-.13]
  let age=0,turn=0,index=0,amp=.84,rate=1
  voice(at,length,gain,(t,p,i)=>{
    if(i%32===0) rate=speed(t)/40/sampleRate
    turn+=rate
    if(turn>=1+uneven*jitter[index]) {
      turn-=1+uneven*jitter[index]
      index=(index+1)%3
      amp=levels[index]*(1+.11*noise())
      age=0
    }
    age+=1/sampleRate
    const k=age*tau*pipe, push=amp*Math.exp(-age*decay)
    const firing=Math.sin(k+.56*Math.sin(k*.27))+.36*Math.sin(k*2.08)
    const clack=noise()*Math.exp(-age*258)
    return (push*firing+1.28*cab(push*firing)+1.28*valve(clack))*(1+.09*Math.sin(17*t))
  },{attack:.052,release:.14,pan,echo:.056})
}

export function shift(time,pan,heavy=false) {
  thud(time,heavy?-21:-23,pan,heavy?62:89,.22)
  burst(time+.018,.233,-23,pan*.62,1920,.91,.009)
  burst(time+.043,.38,heavy?-27:-30,pan,5820,.72,.023)
}
