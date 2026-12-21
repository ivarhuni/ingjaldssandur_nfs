// The title Mazda as layers lifted from public/art/blue-hour.png (see
// scripts/poster-layers.py and scripts/poster-wheels.py). It drives in out of
// the dark on the first visit, then idles with its rims turning, and revs when
// the menu asks it to. Only transform and opacity change; everything runs on
// the compositor. The settled frame is the painting itself.

const POSTER_W = 1672, POSTER_H = 941
// The car layer in poster space (.rig-car in src/poster-rig.css).
const CAR = {left:596, top:283, width:1076, height:433}
const OUT = 'cubic-bezier(.16,1,.3,1)'
// Strong braking: most of the distance early, a long soft stop.
const BRAKE = 'cubic-bezier(.1,.62,.2,1)'

export type ArrivalCue = 'engine'|'brake'|'slam'|'plate'|'deal'
export type RigOptions = {cue?:(name:ArrivalCue,inMs:number)=>void, done?:()=>void}

export class PosterRig {
  readonly el: HTMLElement
  private readonly space: HTMLElement
  private readonly part: Record<string,HTMLElement> = {}
  private arrival: Animation[] = []
  private idle: Animation[] = []
  private spinIdle: Animation[] = []
  private revFrame = 0
  private disposed = false
  private paused = false
  private arrived?: ()=>void
  arriving = false
  // The car layer's box on screen when it stands on its mark (no transforms).
  private box?: {x:number,y:number,width:number,height:number}
  private readonly onResize = ()=>this.layout()

  constructor(private readonly cover: HTMLElement) {
    this.el = document.createElement('div')
    this.el.className = 'rig'
    this.el.setAttribute('aria-hidden','true')
    this.el.innerHTML = `<div class="rig-space">
      <i class="rig-road"></i><i class="rig-aurora"></i><i class="rig-night"></i>
      <div class="rig-move">
        <i class="rig-glow"></i>
        <div class="rig-body"><i class="rig-car"></i><i class="rig-plate"></i></div>
        <div class="rig-wheel front"><div class="spin"><i class="face"></i><i class="blur"></i></div><i class="caliper"></i></div>
        <div class="rig-wheel rear"><div class="spin"><i class="face"></i><i class="blur"></i></div></div>
        <i class="rig-lamp"></i><i class="rig-spark"></i>
      </div></div>`
    this.space = this.el.firstElementChild as HTMLElement
    for (const name of ['road','aurora','night','move','glow','body','car','plate','lamp','spark'])
      this.part[name] = this.el.querySelector<HTMLElement>('.rig-'+name)!
    const [front,rear] = this.el.querySelectorAll<HTMLElement>('.rig-wheel')
    this.part.frontSpin = front.querySelector('.spin')!
    this.part.frontBlur = front.querySelector('.blur')!
    this.part.rearSpin = rear.querySelector('.spin')!
    this.part.rearBlur = rear.querySelector('.blur')!
    cover.classList.add('rigged')
    cover.append(this.el)
    this.layout()
    window.addEventListener('resize', this.onResize)
  }

  // Follow the cover's own crop (background-size: cover and its per-layout
  // background-position) so the layers sit exactly on the painting.
  layout() {
    const box = this.cover.getBoundingClientRect()
    if (!box.width || !box.height) return
    const positions = getComputedStyle(this.cover).backgroundPosition.split(',')
    const [px, py] = (positions.at(-1) ?? '50% 50%').trim().split(/\s+/).map(v=>v.endsWith('%')?parseFloat(v)/100:.5)
    const k = Math.max(box.width/POSTER_W, box.height/POSTER_H)
    const x = (box.width-POSTER_W*k)*px, y = (box.height-POSTER_H*k)*(py ?? .5)
    this.space.style.transform = `translate(${x}px,${y}px) scale(${k})`
    this.box = {x:box.left+x+CAR.left*k, y:box.top+y+CAR.top*k, width:CAR.width*k, height:CAR.height*k}
  }

  // Where the car stands on its mark, in window pixels.
  carBox() { return this.box }

  // Lights first: the car brakes onto its mark out of the dark, the valley
  // comes up behind it, then the plate with the driver's name flips on.
  // Returns the time at which the menu should start dealing in.
  arrive(opts:RigOptions={}) {
    this.stopIdle()
    this.arriving = true
    this.arrived = opts.done
    const {road,night,move,body,aurora,lamp,plate,spark} = this.part
    const T = 1080
    road.style.display = night.style.display = 'block'
    const a = (el:Element, frames:Keyframe[], timing:KeyframeAnimationOptions) => {
      const anim = el.animate(frames,{fill:'both',...timing})
      this.arrival.push(anim)
      return anim
    }
    a(night,[{opacity:.95},{opacity:.95,offset:.5},{opacity:0}],{duration:1500,easing:'ease-out'})
    a(road,[{opacity:1},{opacity:1,offset:.72},{opacity:0}],{duration:T+240})
    a(move,[{transform:'translateX(1180px)'},{transform:'none'}],{duration:T,easing:BRAKE})
    for (const [spin,blur,turns] of [[this.part.frontSpin,this.part.frontBlur,5],[this.part.rearSpin,this.part.rearBlur,7]] as const) {
      a(spin,[{transform:'rotate(0deg)'},{transform:`rotate(${-360*turns}deg)`}],{duration:T,easing:BRAKE})
      a(blur,[{opacity:1},{opacity:.9,offset:.45},{opacity:0}],{duration:T,easing:'ease-in'})
    }
    // Weight onto the nose as it stops, a rebound, then still.
    a(body,[{transform:'none'},{transform:'none',offset:.62},{transform:'rotate(-.9deg) translateY(3px)',offset:.74},
      {transform:'rotate(.32deg) translateY(-1px)',offset:.86},{transform:'none'}],{duration:T+560,easing:'ease-in-out'})
    a(lamp,[{opacity:0},{opacity:.9,offset:.12},{opacity:.55,offset:.6},{opacity:1,offset:.78},{opacity:.42}],{duration:T+500})
    a(aurora,[{opacity:0},{opacity:0,offset:.55},{opacity:.6,offset:.8},{opacity:.18}],{duration:2000,easing:'ease-out'})
    a(plate,[{transform:'scaleY(0)',opacity:0},{transform:'scaleY(0)',opacity:0,offset:.7},{transform:'scaleY(1.18)',opacity:1,offset:.84},{transform:'none',opacity:1}],{duration:1700,easing:'ease-out'})
    a(spark,[{opacity:0,transform:'scale(.2) rotate(0deg)'},{opacity:0,transform:'scale(.2) rotate(0deg)',offset:.78},{opacity:1,transform:'scale(1.3) rotate(40deg)',offset:.86},{opacity:0,transform:'scale(.6) rotate(80deg)'}],{duration:1800})
    opts.cue?.('engine',0)
    opts.cue?.('brake',T-120)
    opts.cue?.('slam',880)
    opts.cue?.('plate',1000)
    void Promise.all(this.arrival.map(x=>x.finished)).then(()=>this.settle(),()=>{})
    return 900
  }

  // Any press during the arrival lands everything at once.
  skip() {
    if (!this.arriving) return false
    for (const anim of this.arrival) anim.finish()
    return true
  }

  private settle() {
    if (this.disposed) return
    this.arriving = false
    for (const anim of this.arrival) anim.cancel()
    this.arrival = []
    // The veil and the empty road are only for the arrival: free their layers.
    this.part.road.style.display = this.part.night.style.display = ''
    this.startIdle()
    const done = this.arrived
    this.arrived = undefined
    done?.()
  }

  startIdle() {
    if (this.disposed || this.arriving) return
    if (this.idle.length) { this.resume(); return }
    const {body,aurora,lamp,glow} = this.part
    const loop = (el:Element, frames:Keyframe[], duration:number, easing='ease-in-out', extra:KeyframeAnimationOptions={}) => {
      const anim = el.animate(frames,{duration,iterations:Infinity,easing,...extra})
      this.idle.push(anim)
      return anim
    }
    // Rims: a slow spin-up, then the showroom turn.
    for (const [spin,period] of [[this.part.frontSpin,2600],[this.part.rearSpin,1500]] as const) {
      const up = spin.animate([{transform:'rotate(0deg)'},{transform:'rotate(-60deg)'}],{duration:800,easing:'cubic-bezier(.55,0,1,1)'})
      this.idle.push(up)
      const turn = loop(spin,[{transform:'rotate(-60deg)'},{transform:'rotate(-420deg)'}],period,'linear',{delay:800})
      this.spinIdle.push(turn)
    }
    loop(body,[{transform:'none'},{transform:'translateY(-.8px) rotate(-.06deg)'},{transform:'none'}],1900)
    loop(aurora,[{opacity:.18,transform:'none'},{opacity:.55,transform:'translateX(10px) scaleY(1.04)'},{opacity:.12,transform:'translateX(-6px)'},{opacity:.42,transform:'translateX(4px) scaleY(1.02)'},{opacity:.18,transform:'none'}],11000)
    loop(lamp,[{opacity:.42},{opacity:.7},{opacity:.42}],3400)
    loop(glow,[{opacity:1},{opacity:.84},{opacity:1}],2300)
    if (this.paused) this.park()
  }

  // The car answers the menu: a blip of the throttle on a move, a full rev
  // on a confirm. Strength 0..1.
  rev(strength=.4) {
    if (this.disposed || this.arriving || this.paused) return
    const s = Math.max(0,Math.min(1,strength))
    const {body,glow,lamp} = this.part
    body.animate([{transform:'none'},{transform:`rotate(${.5*s}deg) translateY(${-2*s}px)`,offset:.22},{transform:'none'}],{duration:520,easing:OUT,composite:'add'})
    for (const blur of [this.part.frontBlur,this.part.rearBlur])
      blur.animate([{opacity:0},{opacity:.75*s,offset:.2},{opacity:0}],{duration:650+500*s,easing:'ease-out'})
    glow.animate([{filter:'none'},{filter:`brightness(${1+.5*s})`,offset:.2},{filter:'none'}],{duration:700,easing:'ease-out'})
    lamp.animate([{opacity:.42},{opacity:.6+.4*s,offset:.15},{opacity:.42}],{duration:600,easing:'ease-out'})
    // Spin faster, then ease back to the idle turn.
    if (!this.spinIdle.length) return
    cancelAnimationFrame(this.revFrame)
    const start = performance.now(), peak = 1+9*s, length = 500+700*s
    const step = (now:number) => {
      const t = Math.min(1,(now-start)/length)
      const rate = 1+(peak-1)*(t<.12?t/.12:(1-(t-.12)/.88)**2)
      for (const anim of this.spinIdle) anim.updatePlaybackRate(rate)
      this.revFrame = t<1 && !this.disposed && !this.paused ? requestAnimationFrame(step) : 0
    }
    this.revFrame = requestAnimationFrame(step)
  }

  // The persistent world parks the rig while it is out of focus or hidden:
  // every loop it owns stops, so nothing in it costs a frame.
  pause() {
    this.paused = true
    this.skip()
    cancelAnimationFrame(this.revFrame)
    this.revFrame = 0
    for (const anim of this.spinIdle) anim.updatePlaybackRate(1)
    this.park()
  }

  // Every one-shot (a rev, the rims' spin-up) ends at once and the loops
  // hold still: a paused one-shot would never settle, and nothing may wait
  // on the parked car.
  private park() {
    for (const anim of this.el.getAnimations({subtree:true}))
      if (anim.effect?.getComputedTiming().endTime!==Infinity) anim.finish()
    for (const anim of this.idle) if (anim.playState==='running') anim.pause()
  }

  resume() {
    if (!this.paused || this.disposed) return
    this.paused = false
    for (const anim of this.idle) if (anim.playState==='paused') anim.play()
  }

  private stopIdle() {
    for (const anim of this.idle) anim.cancel()
    this.idle = []
    this.spinIdle = []
    this.paused = false
  }

  // rAF loops and running animations the rig owns (the world reports them).
  work() {
    const running = this.el.getAnimations({subtree:true}).filter(anim=>anim.playState==='running').length
    return running + (this.revFrame ? 1 : 0)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.revFrame)
    window.removeEventListener('resize', this.onResize)
    for (const anim of [...this.arrival,...this.idle]) anim.cancel()
  }
}
