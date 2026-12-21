import { MathUtils, Vector3, Vector4 } from 'three'
import type { Vehicle } from './types'
import { lensCentre } from './vehicle-light'

// The sky probe is shared for a whole run. Fill its nearest missing layer
// with the neighbours' actual lacquer, including a pass that comes from
// the side and never enters the headlight cone. No meshes or cube renders.
class Neighbour {
  readonly centre = {value:new Vector4(0,0,0,0)}
  readonly axis = {value:new Vector4()}
  readonly paint = {value:new Vector4()}
  distance = Infinity

  copy(from:Neighbour) {
    this.distance = from.distance
    this.centre.value.copy(from.centre.value)
    this.axis.value.copy(from.axis.value)
    this.paint.value.copy(from.paint.value)
  }
}

export class PassingPaint {
  private readonly slots = [new Neighbour(),new Neighbour(),new Neighbour()]
  private readonly midpoint = new Vector3()
  private next = Infinity
  readonly uniforms = {
    nearBody:this.slots[0].centre, nearAxis:this.slots[0].axis, nearColour:this.slots[0].paint,
    nearBody2:this.slots[1].centre, nearAxis2:this.slots[1].axis, nearColour2:this.slots[1].paint,
    nearBody3:this.slots[2].centre, nearAxis3:this.slots[2].axis, nearColour3:this.slots[2].paint,
  }

  reset() {
    this.next = Infinity
    for (const slot of this.slots) {
      slot.distance = Infinity
      slot.centre.value.w = 0
    }
  }

  include(receiver:Vector3, car:Vehicle, nose:Vector3, forward:Vector3, offset?:Vector3) {
    const d = receiver.distanceToSquared(car.root.position)
    if (d >= 49 || d >= this.next) return
    const {slots} = this
    this.next = Math.max(d,slots[2].distance)
    if (d >= slots[2].distance) return
    let i=2
    while (i && d < slots[i-1].distance) {
      slots[i].copy(slots[i-1])
      i--
    }
    const {rear,front,halfWidth,paint} = car.lamps
    const point = lensCentre(this.midpoint,car,rear).lerp(nose,.5)
    if (offset) point.add(offset)
    const slot = slots[i]
    slot.distance = d
    slot.centre.value.set(point.x,point.y,point.z,1-MathUtils.smoothstep(d,12,49))
    slot.axis.value.set(forward.x,forward.y,forward.z,Math.max(.1,Math.abs(front[2]-rear[2])*.5-halfWidth))
    slot.paint.value.set(paint.r,paint.g,paint.b,halfWidth)
  }

  finish() {
    // Fade the third reflection before swapping it in a crowded grid.
    // At a tie, order in the race array cannot flash one colour for another.
    if (this.next === Infinity) return
    for (const slot of this.slots)
      slot.centre.value.w *= MathUtils.smoothstep(this.next-slot.distance,0,3)
  }
}

export const passingUniforms = /* glsl */`
  uniform vec4 nearBody, nearAxis, nearColour;
  uniform vec4 nearBody2, nearAxis2, nearColour2;
  uniform vec4 nearBody3, nearAxis3, nearColour3;

  vec4 reflectedCar(vec3 point, vec3 ray, vec4 centre, vec4 axis, vec4 paint) {
    // Project the longitudinal spine into the plane perpendicular to the
    // reflected ray. Clamp its closest point to the two rounded ends.
    vec3 p = centre.xyz - point;
    vec3 spine = axis.xyz - ray * dot(ray,axis.xyz);
    float along = clamp(-dot(p,spine) / max(.0001,dot(spine,spine)), -axis.w, axis.w);
    p += axis.xyz * along;
    float depth = dot(p,ray);
    if (depth <= .0) return vec4(0.);
    vec3 miss = (ray * depth - p) / paint.w;
    miss.y *= 1.24;
    float radius = dot(miss,miss);
    float mask = centre.w * (1. - smoothstep(.42,1.47,radius)) * smoothstep(0.,.64,depth);
    // Low return off the doors, dark glazing, a slim highlight off the
    // waist. Deliberately soft even with a nearly mirror-finished panel.
    float belt = 1. - smoothstep(.0,.29,abs(miss.y-.13));
    vec3 body = paint.rgb * (1. - .84*smoothstep(.09,.36,miss.y));
    return vec4((body + vec3(.055,.075,.092)*belt)*mask,mask);
  }
`

export const passingLight = /* glsl */`
  if (nearBody.w > 0.) {
    vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec4 cars = reflectedCar(point,valleyRay,nearBody,nearAxis,nearColour);
    if (nearBody2.w > 0.) cars += reflectedCar(point,valleyRay,nearBody2,nearAxis2,nearColour2);
    if (nearBody3.w > 0.) cars += reflectedCar(point,valleyRay,nearBody3,nearAxis3,nearColour3);
    float sheen = gloss * (.17 + .34 * grazing + .18 * coatGlass);
    vec3 returnLight = cars.rgb * mix(.79,.24,auroraGain);
    outgoingLight = outgoingLight * (1. - sheen * min(1.,cars.w)) + sheen * returnLight;
  }
`
