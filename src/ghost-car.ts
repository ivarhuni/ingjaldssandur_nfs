import { makeJumpPose, stuntFrame } from './stunt-pose'
import * as T from 'three'
import type { Car, Track, Tune, VehicleModel } from './types'
import type { LapGhost } from './lap-ghost'
import { makeVehicle } from './vehicle'
import { fitRoadContact } from './road-contact'
import { makeTrackFrame } from './tracks'

// Screen-door transparency writes depth, so viewing both sides of an opaque
// racing shell never doubles its brightness. Every mesh uses the same mask.
export function makeGhostCar(car:Car, tune:Tune, track:Track, player?:VehicleModel) {
  const vehicle=player?.makeGhost?.() ?? makeVehicle(car,tune)
  const strength={value:0}
  const coating=new T.ShaderMaterial({
    uniforms:{strength},
    vertexShader:`
      varying vec3 surface;
      varying vec3 sight;
      void main(){
        vec4 p = modelViewMatrix * vec4(position,1.);
        sight = -p.xyz;
        surface = normalMatrix * normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader:`
      varying vec3 surface;
      varying vec3 sight;
      uniform float strength;
      void main(){
        float grain=fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        if (grain > strength) discard;
        vec3 n=normalize(surface);
        float rim=1.-abs(dot(n,normalize(sight)));
        vec3 ice=mix(vec3(.06,.46,.63),vec3(.35,.97,1.),.5+.5*n.y);
        gl_FragColor=vec4(mix(ice,vec3(.86,1.,1.),rim*rim),1.);
      }`,
    side:T.DoubleSide
  })
  const root=vehicle.root
  root.traverse(obj=>{
    obj.castShadow=obj.receiveShadow=false
    if(obj instanceof T.Sprite) obj.visible=false
    if(obj instanceof T.Mesh) {
      if(obj.material.transparent) obj.visible=false
      obj.material=coating
    }
  })
  root.visible=false
  const up=new T.Vector3(), back=new T.Vector3(), matrix=new T.Matrix4()
  const sample=makeTrackFrame(), jump=makeJumpPose()
  // The race distance the ghost is drawn at this frame, NaN while hidden.
  // Set-piece art shapes its moving parts for it as for a racer, so the
  // ghost never rides a bridge that is not there.
  let drawn=NaN, across=NaN
  return {
    root,
    get distance() { return drawn },
    // Its lateral offset there, for art the car carries (a glide's wing).
    get lateral() { return across },
    update(ghost:LapGhost|undefined,time:number,dt:number,distance:number,lateral:number) {
      const r=ghost?.matches(track) ? ghost.sample(time) : undefined
      root.visible=false
      drawn=across=NaN
      if(!r) return
      const gap=Math.hypot(r.distance-distance,r.lateral-lateral)
      strength.value=.67*T.MathUtils.smoothstep(gap,.25,4)
      if(strength.value<.04 || gap>400 || r.distance<distance-11) return
      const road=track.at(r.distance,sample)
      const elevated=stuntFrame(track,r.distance,r.lateral,r.speed,road,jump)
      root.visible=true
      drawn=r.distance
      across=r.lateral
      root.position.copy(road.position).addScaledVector(road.right,r.lateral)
      up.crossVectors(road.right,road.forward).normalize()
      root.position.addScaledVector(up,.013)
      root.quaternion.setFromRotationMatrix(matrix.makeBasis(road.right,up,back.copy(road.forward).negate()))
      root.rotateY(-r.yaw)
      const twist = elevated ? 0 : fitRoadContact(root,track,road,r)
      vehicle.update(dt,r.speed,r.steer,r.brake,false,true,twist)
    }
  }
}
