import * as T from 'three'
import { drawLate, laidSmoke, lateUniforms, LensSpeed, shutter, smokeGLSL } from './late-light'
import { puffTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'

// The dust and powder snow behind a wheel on High. spray.ts throws it as it
// always has; here every throw becomes a heap of real, lit volume that is torn
// off the tread, tumbles, grows and hangs in the valley's air. It is drawn with
// the smoke (late-light.ts), so it thins out before the road and the cars
// instead of ending at a line.

/** How much longer than the drawn plume it hangs, and how many heaps that takes. */
export const dustLinger = 3.1, dustHeaps = 1900

const vertexShader = /* glsl */`
  uniform float seconds, wakeMotion, stopGlow, shutter;
  uniform vec3 volumeSun, lens, splitLane;
  attribute vec4 birth;   // where it left the tread, and when
  attribute vec4 motion;  // how it was thrown, and how long it hangs
  attribute vec4 shape;   // its size; how flat it lies, below zero under a stop lamp; metres a second upwards; a lot
  attribute vec4 shade;
  varying vec2 at;
  varying float away, big, which, torn;
  varying vec4 pigment;
  varying vec3 sunward, skyward, lamps;
  vec3 turned(vec3 v, float c, float s) { return vec3(c*v.x + s*v.y,c*v.y - s*v.x,v.z); }
  void main() {
    float age = seconds - birth.w, f = age/max(.001,motion.w);
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float loft = step(.6,abs(shape.y)), lot = fract(shape.w*.37), other = fract(shape.w*.731);
    // Air stops it within half a second. After that the wind has it.
    float drag = (1. - exp(-4.3*age))/4.3;
    float radius = shape.x*(.46 + (1.25 + .85*loft)*(1. - exp(-3.4*age)) + .34*age)*1.22;
    vec3 p = birth.xyz + motion.xyz*drag;
    p.xz += vec2(-.921,-.389)*(age - drag)*(.5 + 1.5*loft)*wakeMotion;
    p.y += radius*mix(.30,.42,loft) + drag*shape.z*(.62 + .55*loft);
    vec4 view = viewMatrix*vec4(p,1.);
    vec3 back = normalize(-view.xyz), above = mat3(viewMatrix)*vec3(0.,1.,0.);
    vec3 right = normalize(cross(above,back)), up = cross(back,right);
    // It rolls the way it was thrown.
    float sweep = clamp(dot(right,mat3(viewMatrix)*motion.xyz)*.2,-1.,1.);
    float turn = 6.2832*lot - (sweep*(.6 + 1.1*other) + (other - .5)*.5)*(1. - exp(-1.7*age))*1.9*wakeMotion;
    float c = cos(turn), s = sin(turn);
    vec2 r = vec2(c*position.x - s*position.y,s*position.x + c*position.y);
    vec3 corner = (right*r.x*1.14 + up*r.y*mix(.74,.92,loft))*radius;
    vec2 way = (mat3(viewMatrix)*(motion.xyz*exp(-4.3*age) - lens)).xy*shutter;
    view.xyz += corner;
    pigment = shade;
    pigment.a *= 1.75*smoothstep(0.,.045,age)*(1. - f)*(1. - f)*radius*2./(radius*2. + length(way));
    pigment.a *= beforeReuse()*mix(.6,1.,wakeMotion);
    // Leave the lane ahead readable for whoever follows, and the lens clear.
    float depth = -view.z, corridor = 1. - smoothstep(.05,.23,abs(view.x)/max(1.,depth));
    pigment.a *= mix(1.22 - .55*corridor,.95 - .45*corridor,smoothstep(6.,14.,depth))
      * smoothstep(1.7,4.6,depth)*(1. - smoothstep(110.,170.,depth));
    // Beside our own car it may billow. Over its tail it is a breath.
    pigment.a *= 1. - .55*(1. - smoothstep(5.4,8.,depth))*(1. - smoothstep(.10,.46,abs(view.x)/max(1.,depth) - .10*radius/max(1.,depth)));
    pigment.a *= 1. - .54*smoothstep(2.5,7.6,dot(splitLane,vec3(p.xz,1.)));
    pigment.a = min(pigment.a,1.);
    vec3 sun = mat3(viewMatrix)*volumeSun;
    sunward = turned(vec3(dot(sun,right),dot(sun,up),dot(sun,back)),c,s);
    skyward = turned(vec3(0.,dot(above,up),dot(above,back)),c,s);
    lamps = sprayCount > 0 ? max(scatterLight(p,vec3(0.)),0.) : vec3(0.);
    if (sprayCount == 0 && shape.y < 0.) lamps += vec3(1.,.04,.02)*stopGlow*.2*(1. - smoothstep(.02,.135,age));
    at = position.xy*.5 + .5;
    away = depth;
    big = radius;
    which = floor(other*16.);
    torn = f;
    gl_Position = projectionMatrix*view;
  }
`

const fragmentShader = /* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform vec3 volumeKey, volumeDome, volumeGround, dustColour;
  varying vec2 at;
  varying float away, big, which, torn;
  varying vec4 pigment;
  varying vec3 sunward, skyward, lamps;
  void main() {
    vec2 u = volumeTile(at,which,vec2(${puffTiles.cols.toFixed(1)},${puffTiles.rows.toFixed(1)}));
    vec4 n = texture2D(volumeNear,u), f = texture2D(volumeFar,u);
    // It thins from the rim inwards, into rags.
    float gone = .62*torn, cover = clamp((n.a - gone)/(1. - gone),0.,1.)*pigment.a;
    if (cover < .004) discard;
    cover *= room(away,big);
    if (cover < .004) discard;
    vec3 lit = volumeKey*volumeLight(n,f,normalize(sunward))
      + volumeDome*(.62*volumeLight(n,f,normalize(skyward)) + .13*(n.r + f.r + n.b))
      + volumeGround*(.5*volumeLight(n,f,-normalize(skyward)));
    vec3 light = pigment.rgb*dustColour*(lit/n.a + lamps*2.2);
    LAY_SMOKE(light,cover)
  }
`

/** Turn a drawn plume's layer into volumes. lamps is the GLSL with beforeReuse and scatterLight, colour what the dust is made of. */
export function dustVolumes(layer: { mesh: T.Mesh, material: T.ShaderMaterial, linger: number }, lamps: string, seconds: { value: number }, colour: number) {
  const { mesh, material } = layer, lens = new LensSpeed(), own = { value: new T.Vector3() }
  layer.linger = dustLinger
  Object.assign(material.uniforms, lateUniforms, volumeSky, { lens: own, shutter: { value: shutter }, dustColour: { value: new T.Color(colour) },
    volumeNear: { value: volumes.puff.textures[0] }, volumeFar: { value: volumes.puff.textures[1] } })
  Object.assign(material, laidSmoke, { name: 'Dust volumes', vertexShader: lamps + vertexShader, fragmentShader })
  drawLate(mesh, 'smoke', 'dust')
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    own.value.copy(lens.of(camera, seconds.value))
    material.uniformsNeedUpdate = true
  }
}
