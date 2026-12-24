import type * as T from 'three'
import type { FieldContext } from '../../field'
import type { Company } from '../../cutscene-cast'
import type { Course } from './course'
import type { Cart, Urge } from './cart'
import type { Shelf } from './kit'
import type { CartModel } from './art-cart'
import type { Rival, RivalModel } from './art-kids'
import type { Crew } from './crew'
import type { Fx } from './fx'
import type { Hud } from './hud'
import type { Noise } from './sound'
import type { LineId } from './lines'
import type { Built } from './art-built'

// What the workshop, the sheet, the sky and the ram may reach for: the car and
// its crew, the other children, the dust, the noise and the few words.

export interface Lean3 {pitch:number,roll:number,yaw:number}
export interface Runner {
  rival:Rival, model:RivalModel, cart:Cart, urge:Urge, lean:Lean3, home:number, done:number
  parked?:{from:T.Vector3,to:T.Vector3,t:number,yaw0:number,yaw1:number}
}
export interface Show {
  readonly ctx:FieldContext
  readonly shelf:Shelf
  readonly course:Course
  readonly built:Built
  readonly cart:Cart
  readonly model:CartModel
  readonly crew:Crew
  readonly company:Company
  readonly runners:readonly Runner[]
  readonly fx:Fx
  readonly hud:Hud
  readonly noise:Noise
  readonly eye:T.Vector3
  /** Seconds since the mission began. */
  readonly t:number
  say(id:LineId):void
  /** Hands in the air for a while. */
  cheer(seconds:number):void
}
