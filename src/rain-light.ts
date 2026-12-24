import * as T from 'three'
import { aerialUniforms } from './aerial-fog'
import { activeGraphics } from './graphics'
import { showerDensity } from './precipitation'
import type { makeRain } from './rain'
import { dip, spread } from './vehicle-light'

// Soft light scattered toward an observer in front of the car. Slice the
// first few metres of the beam into depth-tested ellipses. Occlusion by
// a car, crest or barrier cuts the shaft at the corresponding slice.
export function rainLight(beams: ReturnType<typeof makeRain>['beams']) {
  const count = beams.front.value.length
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
  geometry.setIndex([0,1,2,0,2,3])
  const layers = 12
  geometry.instanceCount = count * 2 * layers
  const material = new T.ShaderMaterial({
    uniforms: { ...beams, aerialVeil: aerialUniforms.aerialVeil },
    defines: activeGraphics().particles === 'high' ? { SHOWER: 1 } : {},
    transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform vec4 front[${count}];
      uniform vec3 right[${count}], forward[${count}];
      uniform vec4 warm;
      uniform float seconds, motion;
      uniform vec3 aerialVeil; // y: how hard it rains
      ${showerDensity}
      varying vec2 uvBeam;
      varying vec4 beam;
      void main() {
        int car = gl_InstanceID / ${layers*2};
        vec4 lamps = front[car];
        vec3 axis = forward[car];
        vec3 eye = cameraPosition - lamps.xyz;
        gl_Position = vec4(2.,2.,2.,1.);
        if (lamps.w == 0. || dot(eye,eye) > 10000.) return;
        // From behind the wheel, and behind a rival, the same water stands lit in a long cone down the road.
        bool behind = dot(eye,axis) <= 0.;

        vec3 side = right[car];
        vec3 up = cross(side,axis);
        float signX = (gl_InstanceID % 2 == 0) ? 1. : -1.;
        // Pack the layers near the source where the beam is narrow.
        float t = float((gl_InstanceID / 2) % ${layers}) / ${layers}.;
        float run = behind ? 1.4 + t * (5.5 + t * 17.) : .055 + t * (1.23 + t * 6.6);
        vec3 lens = lamps.xyz + signX * lamps.w * side;
        vec3 source = lens + run * (axis - ${dip} * up + ${spread} * signX * side);
        vec4 view = viewMatrix * vec4(source,1.);
        float facing = max(0.,dot(axis,eye) / max(.01,length(eye)));
        // Seen head-on, many more layers overlap. Keep the emitter visible
        // without blanketing the grille or the horizon with scattered light.
        float phase = mix(.215,.075,smoothstep(.72,.98,facing));
        float fade = smoothstep(.95,3.5,-view.z) * (1. - smoothstep(45.,100.,-view.z));
        // In the chase view a rival behind the camera can still cast light
        // on the road. Fade the forward-scattered haze as we look away.
        fade *= behind ? 1. - smoothstep(30.,70.,length(eye)) : smoothstep(-.52,-.04,(mat3(viewMatrix) * axis).z);
        float density = (1. - .39 * t) * (1. - smoothstep(.53,1.,t));
        #ifdef SHOWER
          // The halo at the projector stays steady. The far end picks up
          // the changing concentration of water in each passing band.
          density *= mix(1.,showerDensity(source,seconds),motion * smoothstep(.12,.64,t));
        #endif
        // Water throws most light onwards and little back: a veil of about a tenth, never a wall.
        float intensity = (behind ? .030 : phase * smoothstep(.018,.35,facing)) * fade * density * (.12 + .88*aerialVeil.y);
        if (intensity <= 0.) return;
        vec3 tint = mix(vec3(.61,.825,1.),vec3(1.,.79,.514),warm[car]);
        beam = vec4(tint,intensity);
        uvBeam = position.xy;
        view.xy += uvBeam * (vec2(.425,.238) + run * vec2(.36,.148));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 uvBeam;
      varying vec4 beam;
      void main() {
        // A tighter core under a soft lens cut-off, surrounded by a broader veil.
        vec2 d = uvBeam * uvBeam;
        float above = max(0.,uvBeam.y);
        float radius = d.x + d.y + .46 * above * above;
        float mist = max(0.,1. - radius);
        float core = max(0.,1. - 1.12 * radius - 3.2 * d.y);
        float scatter = mist * mist * (.46 * mist + .54 * core * core);
        gl_FragColor = vec4(beam.rgb,beam.a * scatter);
      }`,
  })
  const mesh = new T.Mesh(geometry,material)
  mesh.name = 'Headlight mist'
  mesh.frustumCulled = false
  return mesh
}
