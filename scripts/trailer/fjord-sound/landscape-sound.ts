import type { Race } from '../../../src/race'
import type { Track, TrackFrame } from '../../../src/types'
import { terrainFor } from '../../../src/terrain-height'
import { bridge, isDescent } from '../../../src/descent'
import { clamp, smooth, type Scene, type Studio } from '../../../src/sound-studio'

// The valley as it sounded up to release 1.4.0. The game has src/ambience.ts
// now. This one stays with the film that was made with it.
// The field recording is synthesized from independent bands of the shared noise
// buffer. Different offsets and playback rates keep the stereo field diffuse.
export class Landscape {
  private readonly bus: GainNode
  private readonly sources: AudioBufferSourceNode[] = []
  private readonly grass: GainNode
  private readonly breeze: GainNode
  private readonly breakers: GainNode
  private readonly foam: GainNode
  private readonly water: GainNode
  private readonly spray: GainNode
  private readonly sea: StereoPannerNode
  private readonly current?: StereoPannerNode
  private land: ReturnType<typeof terrainFor>
  private frame?: TrackFrame
  private nextSample = 0
  private nextBird: number
  private nextRustle = 0

  constructor(private readonly s: Studio, track: Track, onCourse = true) {
    // Reuse the terrain already loaded by the scene, including its exact tide line.
    this.land = terrainFor(track)
    this.bus = s.bus(s.sfx, 0)
    this.nextBird = s.ctx.currentTime + 3 + Math.random() * 6
    this.sea = new StereoPannerNode(s.ctx)
    this.sea.connect(this.bus)
    const layer = (pitch: number, q: number, pan: number, out: AudioNode = this.bus) => {
      const src = new AudioBufferSourceNode(s.ctx, {
        buffer: s.noise, loop: true, playbackRate: .78 + Math.random() * .22,
      })
      this.sources.push(src)
      const side = new StereoPannerNode(s.ctx, {pan})
      side.connect(out)
      const gain = s.bus(side, 0)
      const filter = new BiquadFilterNode(s.ctx, {type: 'bandpass', frequency: pitch, Q: q})
      src.connect(filter).connect(gain)
      src.start(s.ctx.currentTime, Math.random() * 2)
      return gain
    }
    this.breeze = layer(255, .84, -.42)
    this.grass = layer(3040, .65, .46)
    this.breakers = layer(154, .63, -.2, this.sea)
    this.foam = layer(1360, .51, .24, this.sea)
    if (onCourse && isDescent(track)) {
      this.current = new StereoPannerNode(s.ctx)
      this.current.connect(this.bus)
    }
    this.water = layer(620, .66, .38, this.current)
    this.spray = layer(3670, .66, -.43, this.current)
  }

  mode(scene: Scene) {
    smooth(this.bus.gain, scene === 'photo' || scene === 'tour' ? 1 : scene === 'race' ? .42 : 0,
      this.s.ctx.currentTime, .13)
  }

  stop() {
    const t = this.s.ctx.currentTime
    smooth(this.bus.gain, 0, t, .04)
    for (const source of this.sources) source.stop(t + .4)
  }

  // A two-part rising whistle with a softer, longer descending response.
  private shorebird(t: number, proximity: number) {
    const pan = Math.random() * 1.3 - .65
    const f = 1430 + Math.random() * 390
    const v = .025 * proximity
    for (let i = 0; i < 2; ++i) {
      const start = t + i * (.28 + Math.random() * .08)
      this.s.note(this.bus, start, this.s.glass, .76 * f, .26, v, pan, .047, f)
      this.s.note(this.bus, start + .068, 'sine', f, .35 + i * .19,
        v * .74, pan, .032, f * (i ? .7 : .9))
    }
  }

  drive(race: Race) {
    const t = this.s.ctx.currentTime
    if (t < this.nextSample) return
    this.frame = race.track.at(race.player.distance, this.frame)
    const {position, right} = this.frame
    const {x, z} = position.addScaledVector(right, race.player.lateral)
    this.sample(t, x, z, right.z, false, race.player.distance)
  }

  tour(track: Track, x: number, z: number, rightZ: number) {
    const t = this.s.ctx.currentTime
    // Reuse all six loops across cuts. Changing terrain only retargets
    // the envelopes, so the surf and stream fade over one another.
    if (this.land.track !== track) this.land = terrainFor(track)
    else if (t < this.nextSample) return
    this.sample(t, x, z, rightZ, true)
  }

  private sample(t: number, x: number, z: number, rightZ: number, tour: boolean, distance = 0) {
    this.nextSample = t + .075
    const coast = clamp(1 - (z - this.land.shoreline(x) - 70) / 485) ** 2
    // A high camera hears a broader section of rapids. Exposed high
    // ground has stronger gusts and less close grass noise.
    const gap = this.land.riverDistance(x, z)
    let river = clamp(1 - (gap - 7) / (tour ? 90 : this.current ? 74 : 59)) ** 2
    let exposed = tour ? clamp((this.land.height(x, z) - 45) / 70) : 0
    if (this.current && this.frame) {
      exposed = clamp((this.frame.position.y - 66) / 260)
      if (river > 0) {
        // Sample the channel on both sides of the car. At the bridge,
        // Áin moves from the left of the car to the right.
        const dx = 4 * this.frame.right.x, dz = 4 * rightZ
        const left = this.land.riverDistance(x - dx, z - dz)
        const right = this.land.riverDistance(x + dx, z + dz)
        smooth(this.current.pan, .68 * (left - right) / 8, t, .10)
        river *= 1 + .85 * clamp(1 - Math.abs(distance - bridge) / 65)
      }
    }
    const phase = t + this.land.track.seed
    const gust = .5 + .25 * Math.sin(.73 * phase) + .25 * Math.sin(1.19 * phase)
    const swell = .5 + .5 * Math.sin(.97 * t + .67 * Math.sin(.041 * x))
    smooth(this.breeze.gain, (.075 + .14 * gust) * (1 + 1.7 * exposed), t, .35)
    smooth(this.grass.gain, (.016 + .045 * gust ** 2) * (1 - .76 * exposed), t, .17)
    smooth(this.sea.pan, -.58 * rightZ, t, .3)
    smooth(this.breakers.gain, coast * (.18 + .29 * swell), t, .16)
    smooth(this.foam.gain, coast * (.044 + .16 * swell ** 3), t, .44)
    smooth(this.water.gain, river * (.22 + .04 * Math.sin(3.2 * phase)), t, .08)
    smooth(this.spray.gain, river * (.084 + .022 * Math.sin(5.7 * phase)), t, .12)
    if (exposed < .6 && t > this.nextRustle) {
      this.nextRustle = t + .45 + Math.random() * 1.9
      this.s.burst(this.bus, t, 4400, 1.1, .62, .04 * gust, Math.random() * 1.5 - .75, .16)
    }
    if (coast > .22 && t > this.nextBird) {
      this.shorebird(t, coast)
      this.nextBird = t + 13 + Math.random() * 18
    }
  }
}
