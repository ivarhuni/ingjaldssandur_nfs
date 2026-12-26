/** What the kitchen sounds like. Stations ask for a sound where something is touched; BakeryNoise makes it. */
export interface BakerySound {
  /** Something soft comes down on wood or iron. */
  slap(k:number,pan?:number):void
  /** Enamel, iron and stoneware: a basin that is put down, a bowl that is picked up. */
  clink(k:number):void
  /** An egg on the rim of the basin. */
  crack?():void
  /** Batter or butter meets hot iron. */
  sizz?(k:number):void
  /** Teeth through something warm and soft: 0 to 1, by how crisp its edge is. */
  chomp?(k:number):void
  /** Everything that goes on sounding, once a frame. */
  frame?(dt:number,hum:Hum):void
}
/** What sounds for as long as it burns or runs: 0 to 1 each. */
export interface Hum {fire:number,pour:number,/** What fries in butter. */ fry:number}
export const hum=():Hum=>({fire:0,pour:0,fry:0})

const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const layers=['fire','pour','fry'] as const
type Layer=typeof layers[number]

export class BakeryNoise implements BakerySound {
  private readonly out:GainNode
  private readonly room:GainNode
  private readonly noise:AudioBuffer
  private readonly sources:AudioScheduledSourceNode[]=[]
  private readonly level={} as Record<Layer,GainNode>
  private disposed=false
  private seed=.37
  private crackle=0
  private spit=0
  constructor(private readonly ctx:BaseAudioContext,destination:AudioNode) {
    this.out=ctx.createGain();this.out.gain.value=.62;this.out.connect(destination)
    const n=ctx.sampleRate*2,buffer=this.noise=ctx.createBuffer(1,n,ctx.sampleRate),data=buffer.getChannelData(0)
    let s=20261223
    for(let i=0;i<n;i++){s=(Math.imul(s,1103515245)+12345)>>>0;data[i]=s/2147483648-1}
    // A small wooden room: three short echoes off the panels.
    this.room=ctx.createGain();this.room.gain.value=.24
    for(const [seconds,gain,cut] of [[.019,.6,3200],[.031,.45,2400],[.047,.34,1700]] as const) {
      const d=ctx.createDelay(.1),g=ctx.createGain(),f=ctx.createBiquadFilter()
      d.delayTime.value=seconds;g.gain.value=gain;f.type='lowpass';f.frequency.value=cut
      this.room.connect(d).connect(f).connect(g).connect(this.out)
    }
    for(const name of layers){const g=ctx.createGain();g.gain.value=0;g.connect(this.out);this.level[name]=g}
    const run=(type:BiquadFilterType,frequency:number,q:number,into:AudioNode)=>{
      const src=ctx.createBufferSource(),f=ctx.createBiquadFilter()
      src.buffer=buffer;src.loop=true;f.type=type;f.frequency.value=frequency;f.Q.value=q
      src.connect(f).connect(into);src.start(0,this.dice());this.sources.push(src)
    }
    const amp=(value:number,into:AudioNode)=>{const g=ctx.createGain();g.gain.value=value;g.connect(into);return g}
    run('lowpass',260,.6,this.level.fire);run('bandpass',900,.5,amp(.18,this.level.fire))
    run('bandpass',1250,1.6,this.level.pour);run('bandpass',480,2.2,this.level.pour)
    // Frying: a soft, broad hiss with nothing of a whistle in it.
    run('bandpass',2100,.45,this.level.fry);run('lowpass',620,.5,amp(.35,this.level.fry))
  }
  private dice() { return this.seed=(this.seed*997.13+.317)%1 }
  private get now() { return this.ctx.currentTime }
  private end(pan=0,wet=.5) {
    const {ctx}=this,p=ctx.createStereoPanner();p.pan.value=clamp(pan,-1,1);p.connect(this.out)
    if(wet){const g=ctx.createGain();g.gain.value=wet;p.connect(g).connect(this.room)}
    return p
  }
  /** A puff of noise through one filter, from one pitch to another. */
  private hiss(at:number,seconds:number,from:number,to:number,gain:number,{type='bandpass' as BiquadFilterType,q=1,pan=0,attack=.003}:{type?:BiquadFilterType,q?:number,pan?:number,attack?:number}={}) {
    const {ctx}=this,src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),t=this.now+at
    src.buffer=this.noise;src.loop=true;f.type=type;f.Q.value=q
    f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(Math.max(20,to),t+seconds)
    g.gain.setValueAtTime(1e-4,t);g.gain.exponentialRampToValueAtTime(Math.max(2e-4,gain),t+attack);g.gain.exponentialRampToValueAtTime(1e-4,t+seconds)
    src.connect(f).connect(g).connect(this.end(pan));src.start(t,this.dice()*1.5);src.stop(t+seconds+.02)
  }
  // ---------- touch: all of it noise, for nothing in a kitchen sings ----------
  slap(k:number,pan=0) {
    k=clamp(k);if(k<.04)return
    this.hiss(0,.12+.12*k,170,120,1.3*k,{type:'lowpass',q:.7,pan})
    this.hiss(0,.07+.08*k,1500,240,.75*k,{type:'lowpass',pan});this.hiss(.012,.05,900+700*k,500,.34*k,{q:.8,pan})
    if(k>.6){this.hiss(.055,.10,520,300,.30*k,{pan});this.hiss(.05,.12,130,100,.45*k,{type:'lowpass',q:.7,pan})}
  }
  clink(k:number) {
    k=clamp(k)
    // Cups that touch: a dull, short knock of stoneware. Thin glass at 2 to 5 kHz was a nest of birds.
    const many=1+Math.round(2*k)
    for(let i=0;i<many;i++){const at=i*.034+this.dice()*.05,f=520+380*this.dice(),pan=this.dice()*1.6-.8;this.hiss(at,.05+.03*this.dice(),f,f*.9,.26*k+.05,{q:3.2,pan});this.hiss(at,.03,1300,900,.06*k+.01,{q:.8,pan})}
  }
  crack() { for(let i=0;i<5;i++)this.hiss(i*.018+this.dice()*.01,.024,1200+900*this.dice(),900,.34,{q:.9});this.hiss(.09,.09,320,220,.45,{type:'lowpass',q:.7});this.hiss(.10,.10,700,260,.24,{type:'lowpass'}) }
  sizz(k:number) { k=clamp(k);this.hiss(0,.55+.35*k,2300,1300,.16+.20*k,{q:.5,attack:.03});this.hiss(.05,.30,900,500,.12*k,{q:.7,attack:.04}) }
  chomp(k:number) {
    for(let i=0;i<6+Math.round(5*k);i++)this.hiss(i*.014+this.dice()*.012,.026,900+900*this.dice(),700,(.20+.30*k)*(1-i*.05),{q:1.2})
    this.hiss(0,.09,260,180,.6,{type:'lowpass',q:.7});for(const at of [.38,.64,.85])this.hiss(at,.10,680,380,.12,{q:1.4,attack:.03})
  }
  // ---------- what goes on ----------
  frame(dt:number,h:Hum) {
    if(this.disposed)return
    const t=this.now,to=(p:AudioParam,v:number,lag=.07)=>p.setTargetAtTime(v,t,lag)
    to(this.level.fire.gain,.5*h.fire);to(this.level.pour.gain,.34*h.pour);to(this.level.fry.gain,.085*h.fry,.16)
    // Low, it only glows; the wood cracks when it burns.
    this.crackle-=dt*(.5+2*h.fire);this.spit-=dt
    if(h.fire>.2&&this.crackle<0){this.crackle=.3+1.4*this.dice();this.hiss(0,.014+.02*this.dice(),2300+2600*this.dice(),1400,.10+.24*this.dice()*h.fire,{q:1.8,pan:.4})}
    // And butter spits, softly.
    if(h.fry>.2&&this.spit<0){this.spit=.08+.30*this.dice();this.hiss(0,.018+.02*this.dice(),1500+900*this.dice(),900,(.03+.07*this.dice())*h.fry,{q:1})}
  }
  dispose() {
    if(this.disposed)return
    this.disposed=true
    for(const s of this.sources){s.stop();s.disconnect()}
    this.out.disconnect();this.room.disconnect()
  }
}