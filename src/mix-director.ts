import { MusicDuck } from './mix-bus'

// Each event has a gain of its own class to move. No fader belongs to a cue.
// MusicDuck retains the deeper hold if two events overlap.
export class MixDirector {
  private readonly motor: MusicDuck
  private readonly weather: MusicDuck
  private readonly background: MusicDuck
  private readonly song: MusicDuck
  constructor(vehicles: AudioParam, ambience: AudioParam, world: AudioParam, music: AudioParam) {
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
  boom(t:number) {
    this.motor.duck(t, 6, .25, .5, .004)
    this.weather.duck(t, 12, .25, .5, .004)
  }
}
