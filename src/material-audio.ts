// Short, original impacts. The first contact excites a set of inharmonic
// modes; loose material keeps falling back against the surface for longer.
// All times are in seconds and the cached buffers are independent of FPS.
const voices = {
  lever:  {hz:[420,1174,2540], tail:.079, grit:.68, hits:2, spread:.019, bend:.16},
  exhaust:{hz:[103,219,470],   tail:.17,  grit:1.3, hits:3, spread:.017, bend:.64},
  timber: {hz:[228,425,917],   tail:.215, grit:.9,  hits:5, spread:.066, bend:.08},
  rail:   {hz:[576,974,1688],  tail:.55,  grit:.49, hits:3, spread:.043, bend:.013},
  panel:  {hz:[92,277,683],    tail:.33,  grit:1.1, hits:7, spread:.115, bend:.28},
  hay:    {hz:[76,167,374],    tail:.43,  grit:2.6, hits:18,spread:.23,  bend:.11},
  tyre:   {hz:[109,319,614],   tail:.28,  grit:.38, hits:2, spread:.063, bend:.43},
  cog:    {hz:[935,1467,2615], tail:.48,  grit:.27, hits:2, spread:.012, bend:.006},
} as const
export type Material=keyof typeof voices
const rate=24000

// Every take after the first has its own grit, its own spacing and modes a
// little off, as two blows on the same thing have.
export function strikePCM(material: Material, take=0) {
  const v=voices[material]
  const pcm=new Float32Array(Math.ceil(rate*(v.tail+v.spread)))
  let random=Math.round(v.tail*100000)+v.hits+take*7919
  const draw=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/4294967296)
  for(let k=0;k<v.hits;k++){
    const at=Math.round(k?v.spread*rate*(k-.48+.42*draw())/(v.hits-1):0)
    const energy=k===0?1:Math.exp(-1.5*k/v.hits)*(.19+.43*draw())
    const size=Math.round(v.tail*rate*(k===0?1:.17+.35*draw()))
    const transient=Math.min(size,.056*rate)
    let low=0
    for(let i=0;i<transient;i++) {
      const noise=draw()*2-1
      low+=(noise-low)*(material==='rail'?.79:material==='hay'?.27:.55)
      const level=1-i/transient
      // Coarse friction and an abrupt edge on metal or a ratchet.
      pcm[at+i]+=energy*level*level*v.grit*(low+.23*noise)
    }
    for(let h=0;h<3;h++) {
      const phase=2*Math.PI*v.hz[h]/rate*(k?1+.033*(draw()-.5):take?1+.12*(draw()-.5):1)
      const fall=Math.exp(-(5.6+h*1.6)/size)
      const decay=Math.exp(-14/size)
      let bend=v.bend,y=0,level=energy*[.83,.53,.31][h]
      for(let i=0;i<size;i++){
        y+=phase*(1+bend)
        pcm[at+i]+=level*Math.sin(y)
        level*=fall
        bend*=decay
      }
    }
  }
  for(let i=0;i<pcm.length;i++) {
    const v=pcm[i]*1.52
    pcm[i]=Math.min(1,i/6,(pcm.length-1-i)/28)*v/(1+Math.abs(v))
  }
  return pcm
}

const takes=4
import { fadeVoice, priority, type VoicePool } from './voice-pool'

export class Impacts {
  private cache=new Map<Material,AudioBuffer[]>()
  private last=new Map<Material,number>()
  constructor(private readonly ctx:BaseAudioContext, private readonly pool?:VoicePool) {}
  // The first take, made before it is needed.
  prepare(kind:Material) {
    return this.take(kind,0)
  }
  private take(kind:Material, index:number) {
    let clips=this.cache.get(kind)
    if(!clips) this.cache.set(kind,clips=[])
    if(!clips[index]) {
      const pcm=strikePCM(kind,index)
      const clip=clips[index]=this.ctx.createBuffer(1,pcm.length,rate)
      clip.getChannelData(0).set(pcm)
    }
    return clips[index]
  }
  // One more take is drawn with each of the first blows, then they go round in
  // any order but never twice the same.
  private next(kind:Material) {
    const last=this.last.get(kind) ?? -1, made=this.cache.get(kind)?.length ?? 0
    const index=last<0 ? 0 : made<takes ? made : (last+1+Math.floor(Math.random()*(takes-1)))%takes
    this.last.set(kind,index)
    return this.take(kind,index)
  }
  play(out:AudioNode, t:number, kind:Material, strength:number, pan=0, pitch=1) {
    if(strength<.001)return
    const ctx=this.ctx
    const clip=this.next(kind)
    const node=new AudioBufferSourceNode(ctx,{buffer:clip,playbackRate:pitch*(.963+.074*Math.random())})
    const gain=new GainNode(ctx,{gain:strength})
    if (this.pool && !this.pool.take(ctx.currentTime, t + clip.duration / node.playbackRate.value,
      priority.debris, strength, at => fadeVoice(gain.gain, at, [node]))) return
    node.connect(gain)
    if(pan)gain.connect(new StereoPannerNode(ctx,{pan})).connect(out)
    else gain.connect(out)
    node.start(t)
  }
}
