// The road crew's machine sounds, synthesised on the game's road bus:
// track clatter, tyre crunch, hydraulic whine, stone roar, gravel hiss,
// the reversing beeper and the roller's drum hum, plus a few one-shots.
// Native Web Audio nodes only; a fixed graph of a few dozen nodes.
export type WorksState={speed:number,tracked:boolean,whine:number,stone:number,gravel:number,beep:boolean,hum:number}
export type WorksHit='clank'|'snap'|'splash'|'suck'|'thunk'|'rattle'

const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const approach=(param:AudioParam,value:number,t:number,lag=.06)=>param.setTargetAtTime(value,t,lag)

function noiseBuffer(ctx:BaseAudioContext,seconds=2) {
  const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*seconds),ctx.sampleRate)
  const data=buffer.getChannelData(0)
  let seed=1234567
  for(let i=0;i<data.length;i++){seed=(seed*1103515245+12345)>>>0;data[i]=seed/2147483648-1}
  return buffer
}

export class RoadworksSound {
  private readonly out:GainNode
  private readonly noise:AudioBuffer
  private readonly sources:AudioScheduledSourceNode[]=[]
  private readonly layer:Record<'clatter'|'crunch'|'whine'|'stone'|'gravel'|'beep'|'hum',GainNode>
  private readonly whineOsc:OscillatorNode
  private readonly clatterRate:OscillatorNode
  private readonly beepOsc:OscillatorNode
  private disposed=false
  private time=0
  constructor(private readonly ctx:BaseAudioContext,destination:AudioNode) {
    this.out=ctx.createGain()
    this.out.gain.value=.55
    this.out.connect(destination)
    this.noise=noiseBuffer(ctx)
    const gain=(value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(this.out);return g}
    const loop=(filter:BiquadFilterType,frequency:number,q:number,into:AudioNode)=>{
      const src=ctx.createBufferSource()
      src.buffer=this.noise
      src.loop=true
      const f=ctx.createBiquadFilter()
      f.type=filter;f.frequency.value=frequency;f.Q.value=q
      src.connect(f).connect(into)
      src.start()
      this.sources.push(src)
      return f
    }
    this.layer={clatter:gain(),crunch:gain(),whine:gain(),stone:gain(),gravel:gain(),beep:gain(),hum:gain()}
    // Track clatter: band noise chopped by a fast square, rate set by speed.
    const chop=ctx.createGain()
    chop.gain.value=0
    loop('bandpass',900,1.4,chop)
    chop.connect(this.layer.clatter)
    this.clatterRate=ctx.createOscillator()
    this.clatterRate.type='square'
    this.clatterRate.frequency.value=8
    const depth=ctx.createGain();depth.gain.value=.5
    this.clatterRate.connect(depth).connect(chop.gain)
    this.clatterRate.start();this.sources.push(this.clatterRate)
    loop('lowpass',420,.7,this.layer.crunch)
    loop('bandpass',520,.9,this.layer.stone)
    loop('highpass',3800,.6,this.layer.gravel)
    // Hydraulic whine: a buzzy saw through a resonant band.
    this.whineOsc=ctx.createOscillator()
    this.whineOsc.type='sawtooth'
    this.whineOsc.frequency.value=180
    const band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=900;band.Q.value=3
    this.whineOsc.connect(band).connect(this.layer.whine)
    this.whineOsc.start();this.sources.push(this.whineOsc)
    // Two-tone reversing beeper.
    this.beepOsc=ctx.createOscillator()
    this.beepOsc.type='square'
    this.beepOsc.frequency.value=1050
    const soft=ctx.createBiquadFilter();soft.type='lowpass';soft.frequency.value=2600
    this.beepOsc.connect(soft).connect(this.layer.beep)
    this.beepOsc.start();this.sources.push(this.beepOsc)
    // Drum: 28 Hz hum and a rattle at the same rate.
    const hum=ctx.createOscillator();hum.type='sine';hum.frequency.value=28
    hum.connect(this.layer.hum);hum.start();this.sources.push(hum)
    const rattle=ctx.createGain();rattle.gain.value=0
    loop('bandpass',1400,2,rattle)
    rattle.connect(this.layer.hum)
    const rate=ctx.createOscillator();rate.type='square';rate.frequency.value=28
    const amount=ctx.createGain();amount.gain.value=.35
    rate.connect(amount).connect(rattle.gain);rate.start();this.sources.push(rate)
  }
  update(dt:number,s:WorksState) {
    if(this.disposed)return
    this.time+=dt
    const t=this.ctx.currentTime, pace=clamp(s.speed/3.5)
    approach(this.layer.clatter.gain,s.tracked?.16*pace:0,t)
    approach(this.clatterRate.frequency,5+11*pace,t,.1)
    approach(this.layer.crunch.gain,s.tracked?.05*pace:.14*pace,t)
    approach(this.layer.whine.gain,.05*clamp(s.whine),t,.04)
    approach(this.whineOsc.frequency,150+260*clamp(s.whine),t,.08)
    approach(this.layer.stone.gain,.32*clamp(s.stone),t,.05)
    approach(this.layer.gravel.gain,.12*clamp(s.gravel),t,.05)
    // Beep, beep: on for 0.35 s of every 0.7 s, alternating tones.
    const cycle=this.time%1.4, on=s.beep&&cycle%.7<.35
    this.beepOsc.frequency.setValueAtTime(cycle<.7?1050:1260,t)
    approach(this.layer.beep.gain,on?.045:0,t,.008)
    approach(this.layer.hum.gain,.3*clamp(s.hum),t,.05)
  }
  silence(){this.update(0,{speed:0,tracked:false,whine:0,stone:0,gravel:0,beep:false,hum:0})}
  hit(kind:WorksHit,level=1) {
    if(this.disposed)return
    const ctx=this.ctx,t=ctx.currentTime
    const src=ctx.createBufferSource()
    src.buffer=this.noise
    const f=ctx.createBiquadFilter()
    const g=ctx.createGain()
    const [type,freq,q,attack,decay,peak]:[BiquadFilterType,number,number,number,number,number]=
      kind==='clank'?['bandpass',1900,6,.002,.35,.6]:
      kind==='snap'?['highpass',2500,.7,.001,.12,.7]:
      kind==='splash'?['lowpass',1500,.6,.01,.7,.6]:
      kind==='suck'?['lowpass',500,2,.08,.35,.4]:
      kind==='rattle'?['bandpass',3000,2,.005,.25,.35]:['lowpass',180,1,.003,.3,.9]
    f.type=type;f.frequency.value=freq;f.Q.value=q
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(peak*clamp(level,0,1.5),t+attack)
    g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay)
    src.connect(f).connect(g).connect(this.out)
    src.start(t,Math.random()*1.5,attack+decay+.05)
    if(kind==='clank'||kind==='thunk') {
      const o=ctx.createOscillator(),og=ctx.createGain()
      o.type=kind==='clank'?'triangle':'sine'
      o.frequency.setValueAtTime(kind==='clank'?420:90,t)
      o.frequency.exponentialRampToValueAtTime(kind==='clank'?380:45,t+decay)
      og.gain.setValueAtTime(.0001,t)
      og.gain.exponentialRampToValueAtTime(.4*clamp(level,0,1.5),t+.005)
      og.gain.exponentialRampToValueAtTime(.0001,t+decay)
      o.connect(og).connect(this.out)
      o.start(t);o.stop(t+decay+.05)
    }
  }
  dispose() {
    if(this.disposed)return
    this.disposed=true
    const t=this.ctx.currentTime
    this.out.gain.setTargetAtTime(0,t,.05)
    for(const s of this.sources)try{s.stop(t+.3)}catch{/* already stopped */}
    setTimeout(()=>this.out.disconnect(),400)
  }
}
