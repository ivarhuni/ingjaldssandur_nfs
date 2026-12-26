import { MathUtils, Quaternion, Vector3, Vector4, type Group } from 'three'
import { dip, lensCentre, spread } from './vehicle-light'
import { PassingPaint } from './passing-paint'
import type { SkyLight } from './sky'
import type { Vehicle } from './types'

const { smoothstep } = MathUtils

// A four-car field can put three real pairs on the same panel. Keep each
// optical frame intact as their relative strengths change. Moving a single
// synthetic source between cars would drag its glints across the glass.
class Beam {
  readonly lamp = {value: new Vector4(0,0,0,0)}
  readonly axis = {value: new Vector4()}
  readonly span = {value: new Vector4()}
  score = 0

  copy(other: Beam) {
    this.score = other.score
    this.lamp.value.copy(other.lamp.value)
    this.axis.value.copy(other.axis.value)
    this.span.value.copy(other.span.value)
  }
}

class Pair {
  readonly origin = new Vector3()
  readonly forward = new Vector3()
  readonly across = new Vector3()
  readonly beams = [new Beam(), new Beam(), new Beam()]
  readonly passing
  readonly uniforms
  constructor(reflect:boolean) {
    this.passing = reflect ? new PassingPaint() : undefined
    this.uniforms = {
      ...this.passing?.uniforms,
      packLamp: this.beams[0].lamp, packBeam: this.beams[0].axis, packSpan: this.beams[0].span,
      packLamp2: this.beams[1].lamp, packBeam2: this.beams[1].axis, packSpan2: this.beams[1].span,
      packLamp3: this.beams[2].lamp, packBeam3: this.beams[2].axis, packSpan3: this.beams[2].span,
    }
  }
}

export class PackLights {
  private readonly fitted = new Map<Group,Pair>()
  private readonly delta = new Vector3()
  private readonly rotation = new Quaternion()
  private readonly gain: number

  constructor(light: SkyLight, private readonly reflect=false) {
    this.gain = light === 'day' ? .085 : light === 'sunset' ? .54 : light === 'rain' ? .87 : 1
  }

  fit(root: Group) {
    const pair = this.fitted.get(root) ?? new Pair(this.reflect)
    this.fitted.set(root,pair)
    return pair.uniforms
  }

  clear() { this.fitted.clear() }

  update(cars: readonly Vehicle[], offset?:Vector3) {
    // Vehicle transforms have moved but matrixWorld is still a frame old.
    // Reconstruct the sprung optical frame directly from its two poses.
    for (const {beams,passing} of this.fitted.values()) {
      passing?.reset()
      for (let j=0;j<beams.length;j++) beams[j].lamp.value.w = 0
    }
    for (let i=0;i<cars.length;i++) {
      const {root,lamps:{frame,front}} = cars[i]
      const pair = this.fitted.get(root)
      if (!pair || (i && !root.visible)) continue
      const q = this.rotation.multiplyQuaternions(root.quaternion,frame.quaternion)
      lensCentre(pair.origin,cars[i],front)
      pair.forward.set(0,0,-1).applyQuaternion(q)
      pair.across.set(1,0,0).applyQuaternion(q)
    }
    for (const {root,lamps} of cars) {
      const receiver = this.fitted.get(root)
      if (!receiver || !root.visible) continue
      const {beams} = receiver
      let count = 0
      for (let i=0;i<cars.length;i++) {
        const other = cars[i]
        // The bumper camera hides its own body but leaves the lamps on.
        if (other.root === root || (i && !other.root.visible)) continue
        const source = this.fitted.get(other.root)
        if (!source) continue
        if (other.root.visible) receiver.passing?.include(root.position,other,source.origin,source.forward,offset)
        const delta = this.delta.subVectors(root.position,source.origin)
        delta.y += .84
        const range2 = delta.lengthSq()
        if (range2 > 529) continue
        const ahead = delta.dot(source.forward)
        if (ahead < -2.4) continue
        const margin = Math.abs(delta.dot(source.across)) - lamps.halfWidth
        const cone = .46 * Math.max(0,ahead)
        const weight = smoothstep(ahead,-2.4,.16) * (1-smoothstep(margin,1+cone,2.65+cone))
          * (1-smoothstep(range2,169,529))
        // The real pair already lights the player's lane. For the
        // player source add only the small image of the twin lenses.
        const power = weight * (i ? 1 : .31) * (other.lamps.white ?? 1) ** 2
        const score = power / (10+range2)
        if (score <= 0) continue
        // Pack active slots first. Ordering affects only the fast path,
        // never the power or position of a contributing lamp.
        let j = count
        if (j === beams.length) {
          if (score <= beams[j-1].score) continue
          j--
        } else count++
        while (j > 0 && score > beams[j-1].score) {
          beams[j].copy(beams[j-1])
          j--
        }
        const beam = beams[j]
        const {origin,forward,across} = source
        beam.score = score
        // Compute distances in the shared driving frame. The shader reads
        // world positions, including the raised floor at Flugvöllur.
        beam.lamp.value.set(origin.x+(offset?.x??0),origin.y+(offset?.y??0),origin.z+(offset?.z??0),power*this.gain)
        beam.axis.value.set(forward.x,forward.y,forward.z,other.lamps.emission.y)
        beam.span.value.set(across.x,across.y,across.z,other.lamps.front[0] * (i ? 1 : -1))
      }
      receiver.passing?.finish()
    }
  }
}

export const packUniforms = /* glsl */`
  uniform vec4 packLamp, packBeam, packSpan;
  uniform vec4 packLamp2, packBeam2, packSpan2;
  uniform vec4 packLamp3, packBeam3, packSpan3;

  vec3 lensPair(vec3 p, vec3 worldNormal, vec3 valleyRay, vec3 pigment,
                vec4 origin, vec4 axis, vec4 across) {
    vec3 fromLamp = p - origin.xyz;
    float range2 = dot(fromLamp,fromLamp);
    vec3 incident = -fromLamp * inversesqrt(max(.01,range2));
    float face = dot(worldNormal,incident);
    float run = dot(fromLamp,axis.xyz);
    float alignment = dot(valleyRay,incident);
    if (face <= 0. || run <= -.16 || (across.w < 0. && alignment <= .54)) return vec3(0.);
    float span = abs(across.w);
    float beside = dot(fromLamp,across.xyz);
    float rise = dot(fromLamp,cross(across.xyz,axis.xyz)) + ${dip} * run;
    float reach = max(0.,run);
    vec2 spot = vec2(abs(beside)-span-${spread}*reach,rise) / (vec2(.66,.44) + vec2(.39,.14) * reach);
    float pool = 1. / (1. + dot(spot,spot));
    float fade = origin.w * smoothstep(-.16,.46,run) / (1. + .034 * range2);
    vec3 lamp = mix(vec3(.62,.851,1.),vec3(1.,.733,.391),axis.w);

    // Project the two lenses onto the plane normal to the existing
    // reflected ray. Both highlights travel continuously across the join
    // between a hatch and the quarter panel as the cars draw level.
    float shine = 0.;
    if (alignment > .54) {
      vec3 centre = fromLamp - valleyRay * dot(fromLamp,valleyRay);
      vec3 halfPair = span * (across.xyz - valleyRay * dot(across.xyz,valleyRay));
      vec3 left = centre - halfPair, right = centre + halfPair;
      float radius2 = .025 + (.011 - .005*coatGlass) * range2;
      vec2 glints = radius2 / (radius2 + vec2(dot(left,left),dot(right,right)));
      shine = dot(glints,glints) * smoothstep(.54,.91,alignment);
    }
    vec3 wash = pigment * (.99 * pool * pool * step(0.,across.w));
    return lamp * (fade * face) * (wash + shine * (1.14+.54*coatGlass) * pool);
  }
`

export const packLight = /* glsl */`
  if (packLamp.w > 0.) {
    vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 worldNormal = normal * mat3(viewMatrix);
    vec3 pigment = diffuseColor.rgb * (.77 - coatGlass * .68) + vec3(.016,.021,.03);
    vec3 reflected = lensPair(point,worldNormal,valleyRay,pigment,packLamp,packBeam,packSpan);
    if (packLamp2.w > 0.) reflected += lensPair(point,worldNormal,valleyRay,pigment,packLamp2,packBeam2,packSpan2);
    if (packLamp3.w > 0.) reflected += lensPair(point,worldNormal,valleyRay,pigment,packLamp3,packBeam3,packSpan3);
    outgoingLight += reflected;
  }
`
