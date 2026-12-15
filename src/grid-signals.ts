import * as T from 'three'

// The wide tractor chase can reach 5.05 m above the road datum on a
// sloping approach. All trusses need the same clearance as the pass.
export const gateLift = .85

// Five lights across the truss, then three on each upright. Road 624 has
// one extra bank beyond the arch in the bumper camera's line of sight.
export function signalTier(index: number) {
  return index < 5 ? Math.abs(index-2) : (index-5)%3
}

export type SignalPose = { centre: T.Vector3, yaw: number, diameter: number }

// Calculate the ignition once per vertex. Each new circuit comes up at
// full power. Its brief optical flare follows the change in intensity.
const ignition = /* glsl */ `
  uniform float signalCount;
  uniform float lampAge;
  vec3 ignition(float tier) {
    float go = 1.-step(.5,signalCount);
    float row = 3.-signalCount;
    float powered = step(tier,row);
    float x = 13.*lampAge;
    float pulse = x*exp(1.-x) * max(go,1.-step(.5,abs(row-tier)));
    float hold = 1.-go*.60*smoothstep(.65,1.45,lampAge);
    return vec3(powered*hold,go,pulse);
  }
`

// The fine emitter grid dissolves before the individual diodes become
// subpixel. Keep a legible illuminated disc at racing camera distances.
export function gridSignals(poses: SignalPose[], signalCount: T.Uniform<number>, lampAge: T.Uniform<number>) {
  const geometry = new T.PlaneGeometry(1,1)
  geometry.setAttribute('tier',new T.InstancedBufferAttribute(
    Float32Array.from(poses,(_,i)=>signalTier(i)),1))
  const material = new T.ShaderMaterial({
    name: 'Timing lights',
    uniforms: {...T.UniformsUtils.clone(T.UniformsLib.fog),signalCount,lampAge},
    fog: true,
    toneMapped: false,
    vertexShader: /* glsl */ `
      ${ignition}
      #include <fog_pars_vertex>
      attribute float tier;
      varying vec2 p;
      varying vec3 power;
      void main() {
        p = position.xy*2.58;
        power = ignition(tier);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      varying vec2 p;
      varying vec3 power;
      void main() {
        float r = length(p);
        float pixel = max(.001, fwidth(r)*.55);
        float face = 1.-smoothstep(1.-pixel,1.+pixel,r);
        vec2 cell = vec2(8.0,9.238)*p;
        cell.x += .5*mod(floor(cell.y),2.);
        vec2 spot = fract(cell)-.5;
        float led = 1.-smoothstep(.26,.48,length(spot));
        float resolved = 1.-smoothstep(.015,.070,pixel);
        float pattern = mix(.83,.27+1.15*led,resolved);

        vec3 hot = mix(vec3(1.,.051,.006),vec3(.007,1.,.52),power.y);
        float powerScale = power.x*(1.+.28*power.z);
        vec3 glass = vec3(.026,.010,.013)*(.62+.44*pattern);
        glass += .048*vec3(.54,.74,1.)*smoothstep(.36,.74,p.y);
        float rim = smoothstep(.71,.92,r);
        vec3 lens = glass + hot*powerScale*pattern*(1.38-.61*rim);
        lens += powerScale * (1.-smoothstep(.0,.88,r))
          * mix(vec3(.61,.255,.084),vec3(.40,.53,.43),power.y);
        // Black anodised housing, bevel and four recessed fasteners.
        float collar = smoothstep(1.035,1.10,r)*(1.-smoothstep(1.10,1.17,r));
        float bolt = 1.-smoothstep(.044,.078,length(abs(p)-vec2(1.088)));
        vec3 caseColor = vec3(.008,.012,.019)
          + vec3(.22,.28,.32)*(collar*max(.04,p.y+.06)+.74*bolt)*resolved;
        caseColor += hot*powerScale*.094*(1.-smoothstep(1.,1.22,r));
        gl_FragColor = vec4(mix(caseColor,lens,face),1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
  const lamps = new T.InstancedMesh(geometry,material,poses.length)
  const model = new T.Matrix4()
  for (const [index,{centre,yaw,diameter}] of poses.entries()) {
    const size = diameter*1.29
    model.makeScale(size,size,1).premultiply(new T.Matrix4().makeRotationY(yaw))
    lamps.setMatrixAt(index,model.setPosition(centre))
  }
  lamps.name = 'Start signals'
  return lamps
}

// Keep the flares in the existing halo draw. Mark the live part of the
// instance buffer so that Road 624's separate finish truss never pulses.
export function signalGlow(material: T.Material, first: number, count: number,
                           signalCount: T.Uniform<number>, lampAge: T.Uniform<number>) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {signalCount,lampAge,firstSignal:{value:first},signalLenses:{value:count}})
    shader.vertexShader = ignition + /* glsl */ `
      uniform float firstSignal;
      uniform float signalLenses;
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      float lamp = float(gl_InstanceID) - firstSignal;
      if (lamp >= 0. && lamp < signalLenses) {
        float tier = lamp < 5. ? abs(lamp-2.) : mod(lamp-5.,3.);
        vec3 power = ignition(tier);
        transformed.xy *= (.92 + .54*power.z)*step(.01,power.x);
        vColor.rgb *= mix(vec3(1.,.105,.006),vec3(.018,1.,.63),power.y)*power.x;
      }
    `)
  }
}
