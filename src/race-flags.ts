import * as THREE from 'three'
import { bannerFace } from './road-signs'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'

// The batch rolls each print 90 degrees. U rises along the pole and
// V = 1 is the attached edge. Keep that edge fixed even at the corners.
function feather() {
  const panel = new THREE.PlaneGeometry(1, 1, 22, 8)
  const {position, uv} = panel.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), fly = 1 - uv.getY(i)
    const cap = Math.max(0, (u - .74)/.26) ** 2
    const hem = .025 * (1-u) ** 5
    const x = u - .5 + fly*fly*(hem - .098*cap)
    const y = .5 - fly*(.965 + .035*Math.cos(u*2*Math.PI))
    position.setXY(i, x, y)
  }
  // Allow for wind deflection outside the original plane.
  panel.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .79)
  return panel
}

// Use the same wave for the colour and depth passes. The pole's position
// sets the gust delay and its orientation determines which way it billows.
const cloth = /* glsl */ `
  uniform float flagTime;
  uniform float damp;
  vec3 windFold(out vec4 lighting) {
    float u = uv.x, fly = 1.-uv.y;
    vec2 pole = instanceMatrix[3].xz + .5*instanceMatrix[1].xz;
    vec3 face = instanceMatrix[2].xyz;
    vec3 across = -normalize(instanceMatrix[1].xyz);
    float incidence = dot(face.xz, vec2(-.92,-.39));
    float delay = dot(pole, vec2(.52,.22));
    float gust = .77 + .23*sin(3.45*flagTime + delay);
    float swell = 8.6*u + 3.55*fly - 5.3*flagTime - delay;
    float ripple = 19.4*u - 6.2*fly + 8.7*flagTime + .67*delay;
    float wave = sin(swell), flit = sin(ripple);
    float loose = fly*(1.-.68*u*u*u*u);
    float travel = gust*(1.-.24*damp);
    float air = incidence*(.074+.068*gust);
    float pressure = air + (.128*wave + .046*flit)*travel;

    vec3 point = position;
    point.z += loose*pressure;
    // Draw the free edge in as the cloth bows away from its resting plane.
    point.y += loose*(.69*pressure*pressure + .029*wave - .011*flit);
    point.x += loose*(.012*flit - .009*damp - .006*wave);

    vec2 slope = travel*(vec2(1.10,.454)*cos(swell) + vec2(.892,-.285)*cos(ripple));
    float along = loose*slope.x - 2.72*fly*u*u*u*pressure;
    float crosswise = (1.-.68*u*u*u*u)*pressure + loose*slope.y;
    vec3 normal = face - across*(crosswise/.83) - vec3(0.,along/3.41,0.);
    lighting = vec4(normal, (.54*wave + .46*flit)*(.42 + .58*loose));
    return point;
  }
`

const print = /* glsl */ `
  // The long axis of the lettering stays vertical on the back. Flip the
  // short axis only so both sides can be read from the road.
  vec2 st = vMapUv;
  if (!gl_FrontFacing) st.y = 1.-st.y;
  diffuseColor *= texture2D(map, st);

  vec3 N = normalize(fabric.xyz);
  float hollow = gl_FrontFacing ? -fabric.w : fabric.w;
  float sun = dot(N,flagKey);
  float shade = .68 + .31*abs(sun) - .42*hollow - .15*smoothstep(.02,.67,hollow);
  vec2 metres = vMapUv*vec2(3.41,.83);
  float border = min(min(metres.x,3.41-metres.x),metres.y);
  float sleeve = .83-metres.y;
  float px = max(.0001,fwidth(border));
  float seam = 1.-smoothstep(.022-px,.022+px,border);
  float tape = 1.-smoothstep(.059,.085,sleeve);
  float welt = 1.-smoothstep(.002,.008+px,abs(sleeve-.079));
  shade *= 1.-.43*tape-.32*seam*(1.-smoothstep(.018,.058,px));

  // Crossed yarn only at close range. Suppress it before it goes subpixel.
  vec2 weave = metres*52.;
  vec2 footprint = fwidth(weave);
  float detail = 1.-smoothstep(.24,.48,max(footprint.x,footprint.y));
  shade *= 1.+.13*detail*sin(6.283*weave.x)*cos(6.283*weave.y);
  diffuseColor.rgb *= flagTint*shade;
  float thread = .8 + .2*detail*cos(6.283*weave.x);
  diffuseColor.rgb += flagTint*(.08*welt*thread + .054*smoothstep(.03,.9,-hollow));
`

export function raceFlags(time: THREE.Uniform<number>, light: SkyLight, track: Track) {
  const material = new THREE.MeshBasicMaterial({map:bannerFace(), toneMapped:false, side:THREE.DoubleSide})
  const depth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, side:THREE.DoubleSide})
  const wet = new THREE.Uniform(light === 'rain' ? 1 : 0)
  const key = skyDirection(track,light)
  const tint = new THREE.Vector3()
  switch(light) {
    case 'day': tint.set(1.11,1.09,1.04); break
    case 'sunset': tint.set(1.13,.86,.71); break
    case 'aurora': tint.set(.87,.92,1.06); break
    case 'rain': tint.set(.87,.92,.99); break
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.flagTime = time
    shader.uniforms.damp = wet
    shader.uniforms.flagKey = new THREE.Uniform(key.normalize())
    shader.uniforms.flagTint = new THREE.Uniform(tint)
    shader.vertexShader = cloth + 'varying vec4 fabric;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', 'vec3 transformed = windFold(fabric);')
    shader.fragmentShader = 'varying vec4 fabric; uniform vec3 flagKey; uniform vec3 flagTint;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', print)
  }
  depth.onBeforeCompile = shader => {
    shader.uniforms.flagTime = time
    shader.uniforms.damp = wet
    shader.vertexShader = cloth + shader.vertexShader
      .replace('#include <begin_vertex>', 'vec4 unused; vec3 transformed = windFold(unused);')
  }
  material.addEventListener('dispose', () => depth.dispose())
  return { geometry: feather(), material, depth }
}
