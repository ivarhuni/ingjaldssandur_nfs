import { MusicDuck } from './mix-bus'

// Each event has a gain of its own class to move. No fader belongs to a cue.
// MusicDuck retains the deeper hold if two events overlap.
export class MixDirector {
  private readonly motor: MusicDuck
  private readonly weather: MusicDuck
  private readonly background: MusicDuck
  private readonly song: MusicDuck

  private readonly held = [0, 0]
  private thin = 1

  constructor(vehicles: AudioParam, ambience: AudioParam, world: AudioParam, music: AudioParam, private readonly breath?: AudioParam) {
    this.motor = new MusicDuck(vehicles)
    this.weather = new MusicDuck(ambience)
    this.background = new MusicDuck(world)
    this.song = new MusicDuck(music)
  }
  warning(t:number) { this.motor.duck(t, 4, .55, .2) }
  pickup(t:number) { this.motor.duck(t, 4, .3, .25, .02) }
  hush(t:number, hold:number) {
    this.background.duck(t, 10, hold, .09, .002)
    this.song.duck(t, 10, hold, .09, .002)
  }
  // The breath before a blast: for a twentieth of a second there is nothing at all.
  gap(t:number, hold:number) {
    this.motor.duck(t, 16, hold, .05, .003)
    this.weather.duck(t, 16, hold, .05, .003)
    this.song.duck(t, 12, hold, .05, .003)
  }
  // One loud thing at a time. A blast owns half a second, and then the engines
  // come up slowly enough for the slopes to be heard answering.
  boom(t:number, size = 1) {
    this.motor.duck(t, 6 + 4 * size, .28 + .27 * size, .6 + 1.4 * size, .004)
    this.weather.duck(t, 12, .3 + .4 * size, .6 + 1.8 * size, .004)
  }
  // Quiet before size. quiet: 0 to 1, how much this seat hangs in the air or over
  // the top of a ring. The song gives way in a tenth of a second and comes back
  // slower, under whatever the landing brings. In split screen each seat has half.
  lull(t:number, quiet:number, seat = 0, seats = 1) {
    if (!this.breath) return
    this.held[seat] = quiet / seats
    const thin = 10 ** (-7 * Math.min(1, this.held[0] + this.held[1]) / 20)
    if (Math.abs(thin - this.thin) < .01 && (thin !== 1 || this.thin === 1)) return
    this.breath.setTargetAtTime(thin, t, thin < this.thin ? .09 : .22)
    this.thin = thin
  }
  // My own car hit something, or came down hard. size 0 to 1.
  blow(t:number, size:number) {
    if (size < .25) return
    this.motor.duck(t, 7 * size, .06 + .2 * size, .3 + .7 * size, .004)
    this.weather.duck(t, 8 * size, .1 + .2 * size, .4 + .8 * size, .004)
  }
}
