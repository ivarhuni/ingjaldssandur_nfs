import * as T from 'three'
import { aloft } from './aloft'
import { BumpParts, stripLength, type PartKind } from './bump-parts'
import { BumpWatch, type Meeting, type Watched } from './bump-watch'
import { isDescent } from './descent'
import type { GlowLights } from './glow-lights'
import { addedLight, drawLate, lateGLSL, lateUniforms } from './late-light'
import { answerDelay, answerRest, answerTime, chuckles, firstDidIt, waveAt, windowOf, worthIt, type Mood, type Wave } from './pilot-answer'
import type { SkyLight } from './sky'
import { threadEnd, type SmokeThreads, type ThreadEnd } from './smoke-thread'
import type { Sparks } from './sparks'
import { springsOf } from './sprung-body'
import type { Car, Track } from './types'

// Car against car. Doors that rub throw a fan of sparks and a ribbon of dust in
// the paint of both. A knock is a flash, a burst of sparks and flakes of paint,
// and a good one takes a hub cap, a mirror or a strip of the bumper with it. A
// shove at the right moment bursts in gold. Nobody is hurt and nothing stays
// broken: the next pad mends it all. High only.

const { clamp, lerp } = T.MathUtils
const white = new T.Color(1, 1, 1)
const steel = 0xffb050, gold = 0xffc44a
const flashes = 16, stride = 12
/** Seconds a flash lasts, and how long a strip of bumper drags at the most. */
const flashTime = .19, dragTime = 13

const vertexShader = /* glsl */`
  attribute vec4 spot;  // where, and when
  attribute vec4 form;  // metres to the end of its rays, a lot, how hard, how fast it goes along x
  attribute vec4 tone;  // light, and how fast it goes along z
  uniform float seconds;
  varying vec2 at;
  varying vec3 light;
  varying vec3 life;    // how far it is, a lot, how hard
  void main() {
    float f = (seconds - spot.w)/${flashTime};
    at = position.xy;
    light = tone.rgb;
    life = vec3(f,form.y,form.z);
    gl_Position = vec4(2.,2.,2.,1.);
    if (form.x <= 0. || f < 0. || f >= 1.) return;
    // It goes with the two that met.
    vec4 seen = viewMatrix*vec4(spot.xyz + vec3(form.w,0.,tone.w)*(seconds - spot.w),1.);
    float away = -seen.z;
    // In front of the two bodies it leaps out of, and never large in the picture.
    float size = min(form.x*(.62 + .5*f),away*.30);
    seen.xyz *= max(.5,(away - .8)/max(away,.01));
    seen.xy += position.xy*size;
    light *= smoothstep(1.6,3.4,away);
    gl_Position = projectionMatrix*seen;
  }
`
const fragmentShader = /* glsl */`
  varying vec2 at;
  varying vec3 light;
  varying vec3 life;
  ${lateGLSL}
  float toss(float n) { return fract(sin(n)*43758.5453); }
  void main() {
    if (hidden()) discard;
    float r = length(at), a = atan(at.y,at.x)/6.2831853 + .5, f = life.x;
    if (r >= 1.) discard;
    // Rays of all lengths, sharp as splinters.
    float star = 0.;
    for (int k = 0; k < 2; k++) {
      float n = k == 0 ? 7. : 17., turn = a*n + life.y*(3. + 5.*float(k)), i = floor(turn), long_ = (k == 0 ? .55 : .30) + .45*toss(mod(i,n) + life.y*19. + float(k)*7.);
      float thin = 1. - abs(fract(turn) - .5)*2.;
      star += pow(thin,3. + 16.*r)*smoothstep(long_,.05,r)*(k == 0 ? 1. : .6);
    }
    float core = exp(-r*r*34.), ring = exp(-pow((r - .16 - .62*f)/.045,2.))*.20*life.z;
    float fades = (1. - f)*(1. - f);
    gl_FragColor = vec4((vec3(1.,.95,.84)*(core*5. + star*star*1.6) + light*(star*2.2 + ring + exp(-r*r*7.)*.35))*fades*(.5 + .8*life.z),1.);
    #include <colorspace_fragment>
  }
`

interface Seen { root:T.Object3D, id:Car['id'], paint:T.Color, halfWidth:number, halfLength:number, ribbon:ThreadEnd, /** When it last lost something. */ lost:number, /** Since when a strip of its bumper drags, or -1. */ drags:number, side:number, owed:number
  /** The body on its springs, and where its driver leans out of it. */ body:T.Object3D, sill:T.Vector3, /** What he has to say, since when, and until when he keeps his hands on the wheel. */ mood:Mood | undefined, says:number, quiet:number }
interface Lamp { x:number, y:number, z:number, vx:number, vz:number, reach:number, color:number, power:number, start:number, life:number }
/** What only the game knows about a car. */
export interface BumpNews { /** It has just run over a pad. */ mended:(car:number) => boolean, /** How many good shoves its driver has made, and whether the last was a perfect one. */ shoves:(car:number) => number, perfect:(car:number) => boolean, /** Somebody who plays drives it. */ played:(car:number) => boolean }

const at = new T.Vector3(), right = new T.Vector3(), back = new T.Vector3(), tint = new T.Color(), mixed = new T.Color(), frame = new T.Matrix4(), bend = new T.Matrix4()
const ribbonLook = {width:.13, grow:.95, life:1.05, color:mixed as T.ColorRepresentation, heat:0, thick:.62, lot:0}
const dust = new T.Color(0x9a8a74)
const wave:Wave = {out:0, forward:0, side:0}

export class BumpShow {
  readonly root = new T.Group()
  readonly watch = new BumpWatch()
  readonly parts:BumpParts
  private cars:Seen[] = []
  private readonly shoved = new Int32Array(12).fill(-1)
  private readonly star:T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data = new Float32Array(flashes * stride)
  private readonly buffer:T.InstancedInterleavedBuffer
  private readonly lamps:Lamp[] = Array.from({length:10}, () => ({x:0, y:0, z:0, vx:0, vz:0, reach:0, color:0, power:0, start:-1e9, life:1}))
  private flash = 0
  private lamp = 0
  private until = -1e9
  private seed = 1
  private readonly round:number
  private readonly touched = (p:T.Vector3, hard:number) => { this.burst(p.x, p.y + .03, p.z, 0, 0, Math.round(3 + 9 * hard), 1.6, 1.2, steel, .003) }

  constructor(track:Track, light:SkyLight, private readonly sparks:Sparks, private readonly glow:GlowLights, private readonly threads:SmokeThreads | undefined, private readonly density = 1) {
    this.parts = new BumpParts(track, light)
    this.round = isDescent(track) ? Infinity : track.length
    this.root.name = 'Bumps'
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    for (const [i, part] of ['spot', 'form', 'tone'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = flashes
    const material = new T.ShaderMaterial({name:'Flash of a knock', vertexShader, fragmentShader, ...addedLight, uniforms:{...lateUniforms, seconds:sparks.seconds}})
    material.forceSinglePass = true
    this.star = new T.Mesh(geometry, material)
    this.star.name = 'Knock flashes'
    this.star.frustumCulled = this.star.visible = false
    drawLate(this.star, 'light', 'knock flashes')
    this.root.add(this.star)
  }

  bind(cars:readonly {root:T.Object3D, id:Car['id'], paint?:T.Color, halfWidth?:number, halfLength?:number, body?:T.Object3D}[]) {
    this.cars = cars.map(({root, id, paint, halfWidth = .95, halfLength = 2.2, body = root}) => ({root, id, paint:paint?.clone() ?? new T.Color(0x9aa0a6), halfWidth, halfLength, ribbon:threadEnd(), lost:-1e9, drags:-1, side:1, owed:0,
      body, sill:windowOf(id, body).clone(), mood:undefined, says:-1e9, quiet:-1e9}))
    this.reset()
  }
  reset() {
    this.watch.reset()
    this.parts.reset()
    for (const c of this.cars) { c.ribbon.at = c.lost = -1e9; c.drags = -1; c.owed = 0; c.mood = undefined; c.says = c.quiet = -1e9 }
    for (const l of this.lamps) l.start = -1e9
    this.data.fill(0)
    this.buffer.needsUpdate = true
    this.shoved.fill(-1)
    this.until = -1e9
    this.seed = 1
  }
  private lot() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }

  /** Time passes for everybody, once a frame. The list of cars is in the order they were bound. */
  step(dt:number, now:number, racers:readonly (Watched | undefined)[], news:BumpNews) {
    const {watch, cars, parts} = this
    if (!(dt > 0)) return
    watch.step(dt, racers, this.round)
    for (let i = 0; i < watch.hits; i++) this.knock(watch.hit[i], now, racers, news)
    for (let i = 0; i < watch.rubs; i++) this.grind(watch.rub[i], dt, now, racers)
    parts.step(dt, this.touched)
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i], racer = racers[i]
      if (!racer) continue
      const n = news.shoves(i)
      if (this.shoved[i] >= 0 && n > this.shoved[i]) this.shove(c, racer, now, news.perfect(i))
      this.shoved[i] = n
      if (c.drags >= 0) this.drag(c, racer, dt, now, news.mended(i))
      if (c.mood) this.rock(c, dt, now)
    }
  }

  // Doors on doors.
  private grind({a, b, nose, side, gap, hard}:Meeting, dt:number, now:number, racers:readonly (Watched | undefined)[]) {
    const c = this.cars[a], d = this.cars[b], v = Math.min(racers[a]!.speed, racers[b]!.speed)
    if (!c?.root.visible || !d?.root.visible) return
    const near = aloft.air?.near(c.root.position.x, c.root.position.z) ?? 1
    if (near <= 0) return
    const {matrixWorld:m} = c.root
    c.root.updateWorldMatrix(true, false)
    right.set(1, 0, 0).transformDirection(m)
    back.set(0, 0, 1).transformDirection(m)
    // The part of the first car's flank that has the other one beside it.
    let low = Math.max(-c.halfLength, gap - d.halfLength), high = Math.min(c.halfLength, gap + d.halfLength)
    if (high < low) low = high = (low + high) / 2
    if (nose) low = high = Math.sign(gap) * c.halfLength
    const wide = nose ? 0 : side * (c.halfWidth + .03)
    c.owed += dt * near * this.density * hard * (nose ? 160 : 190 + 11 * v)
    for (; c.owed >= 1; c.owed--) {
      const t = this.lot(), u = this.lot(), w = this.lot(), flake = this.lot() < .24
      at.set(nose ? (t - .5) * 1.5 : wide, lerp(.30, .82, u), -lerp(low, high, t)).applyMatrix4(m)
      const out = (w - .5) * (flake ? 5 : 3.6), keep = v * lerp(.34, .90, this.lot())
      if (flake) tint.copy(this.lot() < .5 ? c.paint : d.paint).lerp(white, .12)
      else tint.setHex(steel)
      this.sparks.add(at.x, at.y, at.z, now - dt * this.lot(), right.x * out - back.x * keep, 0, right.z * out - back.z * keep, (flake ? .5 : .22) + .5 * this.lot(),
        flake ? .009 + .006 * this.lot() : .0036 + .0055 * this.lot() ** 2, .3 + 4.2 * this.lot() ** 2, lerp(.30, .82, u), 6.28 * this.lot(), tint.r, tint.g, tint.b, flake ? .06 : .95)
    }
    if (nose) return
    at.set(wide, .56, -low).applyMatrix4(m)
    // What it grinds off hangs behind them in both their colours.
    if (this.threads && near > .15 && hard > .3) {
      mixed.copy(c.paint).lerp(d.paint, .5 + .5 * Math.sin(now * 9)).lerp(dust, .42)
      ribbonLook.lot = a * 3.1
      this.threads.to(c.ribbon, at.x + right.x * Math.sin(now * 31) * .12, at.y + .16 * Math.sin(now * 23), at.z + right.z * Math.sin(now * 31) * .12, ribbonLook, .8, now)
    }
    at.set(wide, .6, -(low + high) / 2).applyMatrix4(m)
    this.light(at.x, at.y, at.z, 3.4, steel, hard * (.7 + .5 * this.lot()), now, .06)
  }

  // Two that meet.
  private knock(met:Meeting, now:number, racers:readonly (Watched | undefined)[], news:BumpNews) {
    const {a, b, nose, side, gap, hard} = met, c = this.cars[a], d = this.cars[b], one = racers[a]!, two = racers[b]!
    if (!c || !d) return
    const near = aloft.air?.near(c.root.position.x, c.root.position.z) ?? 1, ahead = Math.sign(gap) || 1
    if (near > 0 && c.root.visible && d.root.visible) {
      c.root.updateWorldMatrix(true, false)
      const {matrixWorld:m} = c.root, v = Math.min(one.speed, two.speed), offset = two.lateral - one.lateral
      right.set(1, 0, 0).transformDirection(m)
      back.set(0, 0, 1).transformDirection(m)
      at.set(nose ? clamp(offset * .5, -.8, .8) : side * c.halfWidth, nose ? .55 : .66, nose ? -ahead * c.halfLength : -clamp(gap * .5, -c.halfLength, c.halfLength)).applyMatrix4(m)
      const {x, y, z} = at
      this.bang(x, y, z, .55 + 1.15 * hard, steel, hard, now, -back.x * v, -back.z * v)
      this.light(x, y, z, 5 + 4 * hard, 0xffd9a0, 1.1 + 2.4 * hard, now, .24, -back.x * v, -back.z * v)
      const vx = -back.x * v * .62, vz = -back.z * v * .62
      this.burst(x, y, z, vx, vz, Math.round((36 + 130 * hard) * near * this.density), 3 + 5.5 * hard, y - c.root.position.y, steel, .0044)
      for (const car of [c, d]) this.burst(x, y, z, vx, vz, Math.round((7 + 26 * hard) * near * this.density), 2.4 + 4 * hard, y - c.root.position.y, car.paint, .012, .05)
      const {air} = aloft
      if (air && hard > .25) for (let k = 0; k < 8; k++) {
        const angle = (k + .5) * Math.PI / 4, px = Math.cos(angle), pz = Math.sin(angle), out = 3 + 5 * hard
        air.puff(x + right.x * px + back.x * pz, z + right.z * px + back.z * pz, .75, vx * .7 + (right.x * px + back.x * pz) * out, vz * .7 + (right.z * px + back.z * pz) * out, 1.4 + 1.8 * hard, .8, .06 * hard * near, .5 + .3 * hard)
      }
    }
    // Whoever was driven into shakes his fist, and whoever did it laughs. A player has both hands on the wheel.
    if (hard > worthIt) {
      const did = firstDidIt(met, one, two)
      if (!news.played(a)) this.say(c, did ? 'laugh' : 'fist', now)
      if (!news.played(b)) this.say(d, did ? 'fist' : 'laugh', now)
    }
    if (hard < .5) return
    // Something comes loose on the one that took it: at the back of the front car, or on the side that was hit.
    const front = ahead > 0 ? d : c, struck = nose ? front : one.halfWidth * one.halfLength <= two.halfWidth * two.halfLength ? c : d
    this.lose(struck, struck === c ? one : two, nose, struck === c ? side : -side, hard, now)
  }

  private say(c:Seen, mood:Mood, now:number) {
    if (now < c.quiet && mood !== 'cheer') return
    c.mood = mood
    c.says = now + (mood === 'cheer' ? .08 : answerDelay)
    c.quiet = c.says + answerTime[mood] + answerRest
  }
  /** A car rocks with laughter, in time with its horn. */
  private rock(c:Seen, dt:number, now:number) {
    const t = now - c.says
    if (t > answerTime[c.mood!]) { c.mood = undefined; return }
    if (c.mood === 'laugh') for (const [k, at] of chuckles.entries()) if (t >= at && t - dt < at) springsOf.get(c.root)?.kick(0, k % 2 ? -.62 : .62, .58)
  }

  private lose(c:Seen, r:Watched, tail:boolean, side:number, hard:number, now:number) {
    if (now - c.lost < 6) return
    c.lost = now
    c.side = side
    const lot = this.lot(), v = r.speed
    let kind:PartKind = tail ? lot < .55 ? 'strip' : 'cap' : lot < .5 ? 'mirror' : 'cap'
    if (c.id === 'motorbike') kind = 'mirror'
    if (c.id.startsWith('massey')) kind = 'cap'
    if (kind === 'strip' && c.drags < 0) { c.drags = now; return }
    if (kind === 'mirror') this.parts.lose('mirror', r.distance + .7, r.lateral + side * (r.halfWidth + .15), 1, v * .72, side * (2.4 + 2 * lot), 3 + 1.6 * hard, c.paint, lot)
    else this.parts.lose('cap', r.distance + (lot < .75 ? 1.3 : -1.3), r.lateral + side * (r.halfWidth + .12), .36, v * 1.05 + 4.5, side * (1 + lot), 2 + 1.4 * hard, c.paint, lot)
  }

  // A strip of the bumper that still hangs on by one end.
  private drag(c:Seen, r:Watched, dt:number, now:number, mended:boolean) {
    if (!mended && now - c.drags < dragTime) {
      const v = r.speed, near = aloft.air?.near(c.root.position.x, c.root.position.z) ?? 1
      if (v < 6 || near <= .05) return
      this.hang(c, now)
      at.set(0, 0, stripLength).applyMatrix4(frame)
      back.set(0, 0, 1).transformDirection(c.root.matrixWorld)
      right.set(1, 0, 0).transformDirection(c.root.matrixWorld)
      for (let n = Math.floor(dt * near * this.density * (60 + 5 * v) + this.lot()); n > 0; n--) {
        const out = (this.lot() - .5) * 3, keep = v * lerp(.12, .62, this.lot())
        tint.setHex(steel)
        this.sparks.add(at.x, at.y + .02, at.z, now - dt * this.lot(), right.x * out - back.x * keep, 0, right.z * out - back.z * keep, .2 + .5 * this.lot(), .0034 + .005 * this.lot() ** 2, .3 + 2.6 * this.lot() ** 2, .03, 6.28 * this.lot(), tint.r, tint.g, tint.b, .95)
      }
      this.light(at.x, at.y + .25, at.z, 2.2, steel, .5 + .5 * this.lot(), now, .05)
      return
    }
    c.drags = -1
    if (mended) {
      // The pad has mended it. A twinkle, and it is whole.
      at.set(c.side * c.halfWidth * .5, .45, c.halfLength).applyMatrix4(c.root.matrixWorld)
      this.bang(at.x, at.y, at.z, .7, 0x67dcff, .5, now, -c.root.matrixWorld.elements[8] * r.speed, -c.root.matrixWorld.elements[10] * r.speed)
      this.burst(at.x, at.y, at.z, 0, 0, Math.round(24 * this.density), 2.4, .45, 0x67dcff, .005)
    } else this.parts.lose('strip', r.distance - r.halfLength - .6, r.lateral + c.side * .4, .25, r.speed * .8, c.side * 1.6, 3.2, c.paint, this.lot())
  }
  /** Where the strip hangs now, into frame. */
  private hang(c:Seen, now:number) {
    const lean = Math.asin(.27 / stripLength), hop = Math.abs(Math.sin(now * 21 + c.side)) * .05 + Math.abs(Math.sin(now * 13.3)) * .035
    c.root.updateWorldMatrix(true, false)
    return frame.copy(c.root.matrixWorld).multiply(bend.makeTranslation(c.side * c.halfWidth * .55, .30, c.halfLength - .04))
      .multiply(bend.makeRotationY(c.side * (.42 + .16 * Math.sin(now * 7.3)))).multiply(bend.makeRotationX(lean - hop))
  }

  /** The arm that comes out of his window, into frame. */
  private lean(c:Seen, now:number) {
    const {out, forward, side} = waveAt(c.mood!, now - c.says, wave)
    c.body.updateWorldMatrix(true, false)
    return frame.copy(c.body.matrixWorld).multiply(bend.makeTranslation(c.sill)).multiply(bend.makeRotationZ(side)).multiply(bend.makeRotationX(-forward)).multiply(bend.makeScale(out, out, out))
  }

  // Somebody has shoved somebody, and it paid.
  private shove(c:Seen, r:Watched, now:number, perfect:boolean) {
    c.root.updateWorldMatrix(true, false)
    const {matrixWorld:m} = c.root
    back.set(0, 0, 1).transformDirection(m)
    at.set(0, .75, -c.halfLength - .2).applyMatrix4(m)
    const v = r.speed
    this.burst(at.x, at.y, at.z, -back.x * v * .8, -back.z * v * .8, Math.round((perfect ? 210 : 46) * this.density), perfect ? 8 : 4.5, .75, gold, perfect ? .0068 : .005)
    if (!perfect) return
    this.say(c, 'cheer', now)
    this.bang(at.x, at.y, at.z, 2.3, gold, 1, now, -back.x * v, -back.z * v)
    this.light(at.x, at.y + .3, at.z, 10, gold, 3.2, now, .5, -back.x * v, -back.z * v)
  }

  private burst(x:number, y:number, z:number, vx:number, vz:number, n:number, pace:number, height:number, color:number | T.Color, size:number, white = .92) {
    const now = this.sparks.seconds.value
    for (; n > 0; n--) {
      const a = 6.2832 * this.lot(), up = this.lot(), flat = Math.sqrt(1 - up * up * .7) * pace * (.35 + .75 * this.lot())
      if (typeof color === 'number') tint.setHex(color)
      else tint.copy(color)
      this.sparks.add(x, y, z, now, vx + Math.cos(a) * flat, 0, vz + Math.sin(a) * flat, .28 + .62 * this.lot(), size * (.6 + .8 * this.lot()), up * pace * .75 + .3, height, 6.28 * this.lot(), tint.r, tint.g, tint.b, white)
    }
  }
  private bang(x:number, y:number, z:number, size:number, color:number, hard:number, now:number, vx:number, vz:number) {
    const {data} = this
    let i = (this.flash = (this.flash + 1) % flashes) * stride
    tint.setHex(color)
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = now
    data[i++] = size; data[i++] = this.lot(); data[i++] = hard; data[i++] = vx
    data[i++] = tint.r; data[i++] = tint.g; data[i++] = tint.b; data[i] = vz
    this.until = now + flashTime
    this.buffer.needsUpdate = true
  }
  private light(x:number, y:number, z:number, reach:number, color:number, power:number, now:number, life:number, vx = 0, vz = 0) {
    const l = this.lamps[this.lamp = (this.lamp + 1) % this.lamps.length]
    l.x = x; l.y = y; l.z = z; l.vx = vx; l.vz = vz; l.reach = reach; l.color = color; l.power = power; l.start = now; l.life = life
  }

  /** What one lens sees. The list of lights is open. */
  draw(now:number, warm = false) {
    for (const l of this.lamps) {
      const f = (now - l.start) / l.life
      if (f >= 0 && f < 1) this.glow.add(l.x + l.vx * (now - l.start), l.y, l.z + l.vz * (now - l.start), l.reach, l.color, l.power * (1 - f) ** 1.6)
    }
    this.parts.begin()
    for (const c of this.cars) if (c.drags >= 0 && c.root.visible) this.parts.held('strip', this.hang(c, now), c.paint)
    for (const c of this.cars) if (c.mood && now > c.says && c.root.visible) this.parts.held(c.mood === 'laugh' ? 'hand' : 'fist', this.lean(c, now), c.paint)
    this.parts.draw()
    this.star.visible = warm || now < this.until
  }
}
