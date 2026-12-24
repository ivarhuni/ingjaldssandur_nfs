import * as T from 'three'
import { BaleWall } from './bale-wall'
import { placesOn } from './course-acts'
import type { SceneState } from './replay'
import type { SkyLight } from './sky'
import { balesReady } from './toy-bale'
import type { Track, VehicleModel } from './types'

// What happens on the road of a course, lap by lap (course-acts.ts), drawn. The
// valley keeps it and rewinds it like everything else that stands there.

export class CourseStory {
  readonly root = new T.Group()
  readonly wall?: BaleWall

  constructor(track: Track, light: SkyLight, winter: boolean) {
    this.root.name = 'Course story'
    const place = placesOn(track)
    if (place && balesReady()) {
      this.wall = new BaleWall(track, place.wall, light, winter)
      this.root.add(this.wall.root)
    }
  }

  /** Once a frame, after the machines have been set in their places. seats is how many people share the screen. */
  update(dt: number, race: SceneState, vehicles: readonly VehicleModel[], seats: number) {
    this.wall?.update(dt, race, vehicles, seats)
  }

  reset() { this.wall?.reset() }
}

/** On the raced courses only. */
export const courseStory = (track: Track, light: SkyLight, winter: boolean) => placesOn(track) ? new CourseStory(track, light, winter) : undefined
