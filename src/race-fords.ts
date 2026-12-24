import { cars } from './cars'
import { fastNormals } from './fast-normals'
import { FordSplash } from './ford-splash'
import * as T from 'three'
import { activeGraphics } from './graphics'
import type { ValleySky } from './galvanized'
import { particleDetail } from './particle-detail'
import { localGridSize } from './race'
import { fordDepth, fordLip as lip, fordShore as shore, shoreReach, shoreShader } from './race-ford-depth'
import { raceStunts } from './race-stunts'
import type { SceneState } from './replay'
import { skyDirection, type SkyLight } from './sky'
import { surfaceTexture } from './surface-noise'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// The organisers' shallow crossings are fictional. Keep the road, its gravel
// and its contact plane intact below the transparent ten-centimetre current.
type Ford = { start: number, end: number }
const depth = .10
const smooth = T.MathUtils.smoothstep

export { fordDepth } from './race-ford-depth'

function crossing(track: Track, ford: Ford, material: T.ShaderMaterial) {
  const p: number[] = [], uv: number[] = [], index: number[] = []
  const span = ford.end - ford.start
  const half = track.width / 2 + 1.8
  const rows = Math.ceil(span) + 2, cols = 40
  const frame = makeTrackFrame()
  for (let i = 0; i <= rows; ++i) {
    const t = (i - 1) * span / (rows - 2)
    const edge = Math.min(t, span - t)
    for (let j = 0; j <= cols; ++j) {
      const x = (2*j/cols - 1) * half
      const d = ford.start + t + shore(x)
      const {position, right} = track.at(d, frame)
      const bank = half - Math.abs(x)
      // The line of water rolls down both gravel bevels into the shingle.
      const y = .018 + (depth - .018)*smooth(edge, 0, lip) - .27*(1 - smooth(bank, 0, 1.75))
      p.push(position.x + right.x*x, position.y + y, position.z + right.z*x)
      uv.push(x, d - ford.start, bank, edge)
      if (i && j) {
        const b = i*(cols+1) + j, a = b - cols - 1
        index.push(a-1, a, b-1, b-1, a, b)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('channel', new T.Float32BufferAttribute(uv, 4))
  g.setIndex(index)
  fastNormals(g)
  const water = new T.Mesh(g, material)
  water.name = 'Ford | cross current'
  water.renderOrder = -2
  return water
}

// Dark, rounded shingle bars and striped depth staffs clear of the wheel
// line. Bake the little pieces together, including the snow on upward faces.
function shingle(track: Track, {start,end}: Ford, sun: T.Vector3, light: SkyLight, winter: boolean) {
  let state = track.seed ^ Math.round(start * 19)
  const random = () => ((state = Math.imul(state,1664525) + 1013904223 | 0) >>> 0) / 4294967296
  const rock = new T.IcosahedronGeometry(1), rod = new T.CylinderGeometry(1,1,1,8).toNonIndexed()
  const frame = makeTrackFrame(), base = new T.Vector3(), n = new T.Vector3(), p = new T.Vector3()
  const axis = new T.Vector3(0,1,0), colour = new T.Color(), tint = new T.Color()
  const snow = new T.Color(0xe4f1ff)
  const sky = new T.Color(light === 'day' ? 0xffffff : light === 'sunset' ? 0xffb697
    : light === 'rain' ? 0xacc6d6 : 0x8ea8ca)
  const vertices: number[] = [], colours: number[] = []
  function place(geometry: T.BufferGeometry, radius: number, h: number, y: number, paint: number) {
    const stone = geometry === rock
    const turn = stone ? random()*6.28 : 0
    const width = radius * (stone ? .57 + .4*random() : 1)
    const {position, normal} = geometry.attributes
    tint.setHex(paint)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position,i)
      p.set(p.x*radius,p.y*h,p.z*width).applyAxisAngle(axis,turn)
      n.fromBufferAttribute(normal,i).applyAxisAngle(axis,turn)
      vertices.push(base.x + p.x, base.y + p.y + y, base.z + p.z)
      colour.copy(tint)
      const direct = Math.max(0,n.dot(sun))
      if (stone && winter) colour.lerp(snow, smooth(p.y/h, .09,.64)*smooth(n.y,.31,.76))
      colour.multiply(sky).multiplyScalar(stone ? (.59 + .83*direct)*(.60 + .4*p.y/h) : .8 + .5*direct)
      if (paint === 0xfff9ea) colour.addScalar(.42)
      colours.push(colour.r, colour.g, colour.b)
    }
  }
  const half = track.width / 2
  for (const side of [-1,1]) {
    for (let k = 0; k < 9; ++k) {
      const along = start + (end-start)*k/8 + shore(side*half)
      const gauge = k % 4 === 0
      if (gauge) {
        const {position,right} = track.at(along, frame)
        base.copy(position).addScaledVector(right,side*(half + 1.56))
        place(rod,.119,.62,.01,0x23343a)
        for (let i = 0; i < 7; ++i) place(rod,.084,.196,.397 + i*.196,i%2 ? 0xfff9ea : 0xff4813)
        place(rod,.098,.065,1.706,0x223140)
      }
      const count = gauge ? 22 : 8 + random()*13
      for (let i = 0; i < count; ++i) {
        const {position,right} = track.at(along + (random()+random()-1)*3.5, frame)
        const r = .08 + random()**2*(gauge ? .51 : .31)
        const x = .59 + r + random()*.96
        base.copy(position).addScaledVector(right,side*(half + x))
        const ground = -Math.min(x,.9)/15 - .2*Math.max(0,x-.9)
        place(rock,r,r*(.49+.36*random()),ground+.16*r,random()<.31 ? 0x776f63 : 0x53616b)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color', new T.Float32BufferAttribute(colours,3))
  const bank = new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  bank.name = 'Ford | shingle and depth staffs'
  return bank
}

const currentVertex = /* glsl */ `
  attribute vec4 channel;
  varying vec3 point, slope;
  varying vec4 flow;
  void main() {
    point = position;
    slope = normal;
    flow = channel;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point,1.);
  }
`

const currentFragment = /* glsl */ `
  uniform sampler2D grain;
  uniform vec3 key, froth, bed;
  uniform float seconds;
  varying vec3 point, slope;
  varying vec4 flow;
  #ifdef VALLEY_SKY
    uniform samplerCube sky;
    uniform sampler2D ridges;
    uniform float station;
  #endif
  void main() {
    // Long threads of foam travel across the lane. Smaller folds move
    // through them at a different speed, breaking up the sun's reflection.
    vec2 p = flow.xy;
    vec4 eddy = texture2D(grain,mat2(.031,.047,-.042,.037)*p) - .5;
    vec2 stream = p + vec2(seconds*1.47,eddy.x*2.27 + .18*sin(.68*p.x+.46*p.y));
    vec4 wave = texture2D(grain,mat2(.068,.016,-.043,.173)*stream) - .5;
    vec4 chop = texture2D(grain,mat2(.24,.11,-.13,.39)*(stream + vec2(.51,.08)*seconds + wave.xy)) - .5;
    float bank = min(flow.z + .8*eddy.r,flow.w + 1.15*eddy.g + .25*chop.r);
    float mask = smoothstep(-.14,.32,bank);
    float inshore = 1. - smoothstep(.1,1.56,bank);
    float fine = 1. - smoothstep(.11,.78,max(fwidth(p.x),fwidth(p.y)));
    vec2 ripple = .31*wave.xy + .076*eddy.yx + fine*(.23*chop.yx + .087*chop.aa);
    ripple.x += .03*sin(3.38*stream.x + stream.y + 10.*wave.r)*fine;
    vec3 n = normalize(slope + vec3(ripple.x,0.,ripple.y));
    vec3 eye = normalize(point - cameraPosition);
    vec3 ray = reflect(eye,n);
    float sheen = 1. - clamp(-dot(eye,n),0.,1.);
    vec3 reflection = froth * (.44 + .35*ray.y);
    #ifdef VALLEY_SKY
      float ridge = texture2D(ridges,vec2(atan(ray.z,ray.x)*.15915494,station)).r;
      float openSky = smoothstep(ridge-.026,ridge+.026,ray.y);
      vec3 cloud = textureCube(sky,ray,1.25).rgb;
      reflection = mix(.44*bed + .087*cloud,cloud,openSky);
    #endif
    float sun = max(0.,dot(ray,key));
    float glint = (.23*pow(sun,53.) + 1.3*pow(sun,340.))*(.27+.73*fine);
    float lace = wave.g + .59*chop.g + .17*chop.a + .49*eddy.g;
    float crest = smoothstep(.21,.51,lace + .29*inshore);
    float foam = .59*crest + .23*inshore*smoothstep(-.16,.32,lace);
    vec3 water = mix(bed*(.82 + wave.x + .39*eddy.r),reflection,.21 + .64*sheen*sheen);
    water += froth * (glint + .13*smoothstep(.07,.23,ripple.y));
    float opacity = .51 + .34*sheen*sheen;
    #ifdef WINTER
      float ice = 1.-smoothstep(.48,1.02,bank + 2.25*eddy.r + .31*chop.g);
      water = mix(water,froth*(.53+.3*eddy.g+.27*chop.r),ice);
      opacity += ice*.38;
    #endif
    gl_FragColor = vec4(mix(water,froth,foam),mask*min(1.,opacity+.57*foam));
    #include <colorspace_fragment>
  }
`

// A drop peels off the rising sheet. Solve the return time once when
// building the template, within the same horizon used to cull the wake.
const gravity = 9.81, liftSpeed = .9, maxFlight = .61
const maxHeight = maxFlight*(.5*gravity*maxFlight - liftSpeed)
// Each split camera puts its own player first. Keep the spray attached
// to the car across the seam, including a change to the shared camera.
const phaseByCar = new Map(cars.map((car,i) => [car.id,i]))
const gradeSpan = 12

// One instanced draw for the field. The template contains paired front
// and rear sheets, diverging foam trails and the seeds of individual drops.
// No per-frame particle allocations and no trail history to bridge a reset.
// High throws its drops one by one (ford-splash.ts) and leaves these out.
function wakeShape(drops: boolean) {
  const g = new T.InstancedBufferGeometry()
  const p: number[] = [], seeds: number[] = [], indices: number[] = []
  const quad = (i: number, stride: number) => indices.push(i,i+1,i+stride,i+stride,i+1,i+stride+1)
  const {density} = particleDetail()
  let state = 239
  const random = () => ((state = Math.imul(state,1664525) + 1013904223 | 0) >>> 0) / 4294967296
  for (const side of [-1,1]) {
    for (let part = 5; part >= 1; --part) {
      if (part === 5 && side === 1) continue
      const cols = part >= 3 ? 5 : 9, rows = part >= 4 ? 12 : 24
      for (let i = 0; i <= rows; ++i) for (let j = 0; j <= cols; ++j) {
        if (i < rows && j < cols) quad(p.length/3,cols+1)
        p.push(j/cols,i/rows,side*part)
        seeds.push(-1,0,0,0)
      }
    }
    for (let i = 0; drops && i < 194*density; ++i) {
      const phase = random(), size = random(), lift = random()
      const height = .05 + (maxHeight-.05)*lift*lift
      const flight = (liftSpeed+Math.sqrt(liftSpeed*liftSpeed+2*gravity*height))/gravity
      quad(p.length/3,2)
      for (let j = 0; j < 4; ++j) {
        p.push(j%2, j>>1, side*(i%2+1))
        seeds.push(phase,size,height,flight)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('droplet',new T.Float32BufferAttribute(seeds,4))
  g.setIndex(indices)
  const attribute = (name: string) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(localGridSize*4),4)
    g.setAttribute(name,a.setUsage(T.DynamicDrawUsage))
    return a
  }
  const origin = attribute('origin'), ahead = attribute('ahead')
  const wheel = attribute('wheel'), wash = attribute('wash')
  g.instanceCount = 0
  return {g,origin,ahead,wheel,wash}
}

const sprayVertex = /* glsl */ `
  attribute vec4 origin, ahead, wheel, wash, droplet;
  uniform float seconds, motion, grainScale, bankWidth;
  varying vec4 spray;
  varying vec2 grainUV;
  varying float curtain;
  ${shoreShader}

  void main() {
    float u = position.x, v = position.y, side = sign(position.z);
    float part = abs(position.z);
    bool front = part < 1.5;
    bool trail = part > 2.5 && part < 3.5;
    bool skirt = part > 3.5 && part < 4.5;
    bool reflection = part > 4.5;
    bool bead = droplet.x >= 0.;
    float speed = wash.w;
    float power = smoothstep(1.,42.,speed) * (.27 + .73*motion);
    float axle = front || skirt ? wheel.y : -wheel.y;
    float cs = cos(wheel.z), sn = sin(wheel.z);
    float x = side*wheel.x*cs + axle*sn;
    float along = axle*cs - side*wheel.x*sn;
    #ifdef BREAKERS
      float since = (wash.x + along - shore(wash.z+x))/speed;
    #endif
    // The nearest integer is the car's phase. The fraction is the
    // road's departure in metres from its tangent behind the car.
    float phase = floor(origin.w+.5);
    float time = seconds + 1.734*phase + side*1.7;
    float run, rise, spread, age, opacity;
    float light = 1.;
    vec2 velocity = vec2(0.);
    vec2 q = 2.*position.xy - 1.;
    if (reflection) {
      // A soft reflection beneath the chassis also seats each wheel in
      // the current. Let the rear lamps leave a pair of broken red paths.
      x = q.x*(.58+wheel.x*1.34);
      along = wheel.y*(2.15-5.9*v);
      run = age = spread = 0.;
      rise = .013;
      opacity = .78;
    } else if (skirt) {
      run = v*6.5 - 1.04;
      age = max(0.,run)/max(3.,speed);
      float edge = sqrt(max(.0,v*(1.-v)));
      spread = (-.15 + u*(.61+3.05*edge) + 1.52*v)*power;
      rise = .022 + .27*edge*power*(1. - q.x*q.x);
      opacity = smoothstep(0.,.12,v)*(1.-smoothstep(.5,1.,v));
      light = .71;
    } else if (bead) {
      // Shed from the crest, then turn with the arc. Heavy beads stay
      // close to the wheel while the finer spray fans out and falls behind.
      float size = droplet.y, height = droplet.z, life = droplet.w;
      float f = fract(time/life + droplet.x);
      age = f*life;
      float drag = 3.1 - 2.25*size;
      float retained = exp(-drag*age);
      float drift = (1.-retained)/drag;
      float outward = 8.45 - 5.4*size;
      float crest = smoothstep(.24,.6,life);
      float fan = (front ? 1. : .84)*power;
      #ifdef BREAKERS
        // The drops launched on entry carry the bank strike all the
        // way down, without a second clock or a mid-flight phase change.
        float burst = front ? 1.-smoothstep(.045,.16,abs(since-age-.09)) : 0.;
        outward *= 1.+.36*burst;
        light += .55*burst;
      #endif
      run = .1 + 1.35*crest + speed*(age - (.67+.31*size)*drift);
      spread = (.14 + 1.65*crest + outward*drift)*fan;
      rise = fan*(height + age*(${liftSpeed} - ${.5*gravity}*age));
      velocity = vec2(side*outward*retained,${liftSpeed} - ${gravity}*age);
      opacity = motion*smoothstep(0.,.085,f)*(1.-smoothstep(.92,1.,f));
      light += .73*crest + .46*smoothstep(.81,.94,f);
    } else if (trail) {
      // The V widens and flattens. The eddies move with the stream
      // rather than sliding over the surface at the speed of the car.
      run = v*(2.6 + 11.4*power);
      age = run/max(3.,speed);
      float roll = sin(2.05*(wash.x-run)-2.*time);
      // Churn around the contact patch before the two trails diverge.
      float fork = smoothstep(0.,2.9,run);
      spread = (.15*run*fork + q.x*(.52 + .083*run) + .09*roll)*power;
      rise = .018 + (.14 + .10*(1.-fork))*power*(1.-v)*(1.-q.x*q.x);
      opacity = .94*(1.-smoothstep(.13,1.,v));
    } else {
      // The foot is tight to the tyre. A broader curling lip pulls away
      // behind it and breaks into individual strands at the crest.
      float t = .27*power + .73;
      float bow = sqrt(max(0.,v*(1.-v)));
      float wave = 11.*v - 6.*time + part*2.47;
      float curl = sin(wave + u) + .34*sin(2.17*wave - u);
      float fan = (front ? 1. : .84)*power;
      run = (v*(front ? 4.45 : 5.8) - .95)*t;
      age = max(0.,run)/max(3.,speed);
      spread = (.07 + 1.21*v + sqrt(u)*(3.32*bow + .08*curl) - .21*u*u*u*bow)*fan;
      rise = .021 + fan*bow*(.045 + u*(.86+.14*u)*(4.02 - .57*v + .51*curl));
      opacity = (1. - smoothstep(.42,1.,v))*smoothstep(0.,.11,v);
      light = .6 + .56*u;
    }
    // Follow the tyre back to where it threw this water, before adding
    // the fan's outward spread. A sliding rear tyre crosses the diagonal
    // bank at a different station from the one under the nose.
    float travel = age*speed;
    float lane = wash.z + x - wheel.w*travel;
    float launch = along - travel - shore(lane);
    float bank = smoothstep(0.,.74,bankWidth-abs(lane));
    float wet = smoothstep(0.,${lip.toFixed(1)},min(wash.x+launch,wash.y-launch))*bank;
    float coverage = wet;
    #ifdef BREAKERS
      if (front && !bead) {
        // Time the rolling lip in seconds so even the fastest car gets
        // a distinct break on either side. Keep the effect below eye level.
        float crest = smoothstep(0.,.062,since)*(1.-smoothstep(.08,.26,since))
                    * smoothstep(.32,.79,u)*motion*power;
        light *= 1. + .27*crest;
        rise += .29*crest;
        spread += .37*crest;
      }
    #endif
    if (trail) {
      // Leave two short, dark wet tracks across the dry exit gravel.
      // Only the original water depth can support a raised foam ridge.
      coverage = max(wet,bank*smoothstep(-4.5*power,.5,wash.y-launch)
                       *smoothstep(0.,${lip.toFixed(1)},wash.x+launch));
      opacity *= 1. - min(.72,1.7*abs(wheel.w))*v*v;
    }
    along -= run;
    x += side*spread*sqrt(coverage) - wheel.w*run;
    float surface = wet*${depth.toFixed(2)};
    if (bead) {
      // A drop can clear the bank. Land on the receiving surface there.
      float at = along-shore(wash.z+x);
      surface = ${depth.toFixed(2)}*smoothstep(0.,${lip.toFixed(1)},min(wash.x+at,wash.y-at))
              * smoothstep(0.,1.75,bankWidth-abs(wash.z+x));
    }
    x += .5*ahead.w*along*along;
    vec3 right = normalize(vec3(-ahead.z,0.,ahead.x));
    vec3 point = origin.xyz + ahead.xyz*along + right*x;
    float sag = (origin.w-phase)*along*along/${gradeSpan*gradeSpan}.;
    point.y += sag + surface + wet*rise + (trail ? .018*(1.-wet) : 0.);
    vec4 camera = modelViewMatrix * vec4(point,1.);
    if (bead) {
      float radius = (.009 + .027*droplet.y*droplet.y)*grainScale;
      vec2 axis = normalize(velocity);
      camera.xy += radius*(q.x*vec2(axis.y,-axis.x) + q.y*axis*(1. + .29*length(velocity)));
    }
    opacity *= smoothstep(.63,2.46,-camera.z) * (1.-smoothstep(69.,108.,-camera.z));
    if (!bead && part<2.5) opacity *= smoothstep(.11,.74,wet);
    curtain = trail ? -1.-wet : part < 2.5 ? 1. : 0.;
    spray = vec4(q,opacity*coverage*sqrt(power),reflection ? 0. : bead ? -light : light);
    grainUV = trail ? vec2(.42*u+.37*phase,.145*(wash.x+along)-.09*time)
                    : vec2(.41*u - .24*time,.97*v - .83*time) + .27*part;
    gl_Position = projectionMatrix * camera;
  }
`

const sprayFragment = /* glsl */ `
  uniform sampler2D grain;
  uniform vec3 froth, bed;
  varying vec4 spray;
  varying vec2 grainUV;
  varying float curtain;
  void main() {
    float alpha = spray.z;
    float light = abs(spray.w);
    vec3 colour = froth;
    if (spray.w == 0.) {
      vec2 dirt = texture2D(grain,grainUV).rg - .5;
      vec2 ray = spray.xy + .21*dirt;
      float shadow = 1. - smoothstep(.16,.74,dot(ray+vec2(0.,.23),ray+vec2(0.,.23)));
      float lamp = smoothstep(.02,.21,ray.y)*(1. - smoothstep(.18,.86,ray.y))
        *(1.-smoothstep(.016,.31,abs(abs(ray.x)-.45)));
      colour = mix(vec3(.009,.016,.024),vec3(.42,.021,.012),lamp);
      alpha *= shadow + lamp*(.37+dirt.g);
      light = 1.;
    } else if (spray.w < 0.) {
      float r2 = dot(spray.xy,spray.xy);
      colour = mix(froth,vec3(1.),.38*(1.-smoothstep(.07,.5,r2)));
      alpha *= 1. - smoothstep(.04,.96,r2);
    } else {
      float eddy = texture2D(grain,grainUV).r - .5;
      vec4 bubbles = texture2D(grain,grainUV*vec2(2.9,2.1) + .13*eddy);
      float lace = smoothstep(.34,.8,bubbles.g + .46*eddy);
      // Keep the turbulence inside the tapered geometry. Otherwise the
      // wake can end on a ruler-straight edge whenever a crest passes it.
      float border = abs(spray.x);
      float contour = border + (1.-border)*(.58*(bubbles.r-.5) - 1.18*eddy);
      if (curtain > .5) {
        // Dark translucent root, a rolling white lip and holes in the
        // last thin membrane. Leave the centre of the chase view clear.
        // Blend the inner foot into the water too. The sheet has a
        // finite inside edge which otherwise outlines a dark trapezoid.
        contour *= mix(.46,1.,smoothstep(-.33,.17,spray.x));
        alpha *= smoothstep(-1.,-.65,spray.x);
        float crest = spray.x-.72*eddy;
        float lip = smoothstep(-.29,.39,crest);
        float breaker = 1.-smoothstep(.06,.33,abs(.47-crest));
        colour = mix(bed,froth,.28+.72*lip);
        light += lip*(.42+.5*lace) + .39*breaker;
        alpha *= (1.+.42*breaker)*(1.-.71*smoothstep(.25,.94,crest)
          *(1.-smoothstep(.28,.63,bubbles.g+.5*eddy)));
      } else if (curtain < -.5) {
        float ridge = 1.-smoothstep(.07,.53,abs(spray.x-.06-.68*eddy));
        float churn = 1.-smoothstep(-.94,-.61,spray.y);
        float foam = (-curtain-1.)*mix(.26*lace+ridge*(.43+.31*lace),
                                       .42+.32*lace+.26*ridge,churn);
        colour = mix(.26*bed,froth,foam);
        light += 1.07*foam;
      }
      alpha *= (1. - smoothstep(.41,.94,contour))*(.48 + .55*lace + .30*eddy);
      light *= .60 + .46*lace + .46*eddy;
    }
    gl_FragColor = vec4(colour*light,min(1.,alpha));
    #include <colorspace_fragment>
  }
`

export function makeFords(track: Track, light: SkyLight, winter = false, valley?: ValleySky) {
  const root = new T.Group()
  root.name = 'Family race | fords'
  const {fords} = raceStunts(track)
  if (!fords.length) return {root, update() {}, reset() {}}
  const key = skyDirection(track,light)
  const seconds = {value:0}, motion = {value:1}
  const froth = new T.Color(light === 'day' ? 0xe3faff : light === 'sunset' ? 0xffe5ce
    : light === 'rain' ? 0xc3e7fb : 0x93c9ed)
  const bed = new T.Color(winter ? 0x375d70 : light === 'day' ? 0x196171 : light === 'sunset' ? 0x394c5d : 0x123d54)
  const uniforms = {key:{value:key},froth:{value:froth},bed:{value:bed},seconds,grain:{value:surfaceTexture()}}
  const water = new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    defines:{VALLEY_SKY:!!valley,WINTER:winter},
    uniforms:{...uniforms, ...(valley && {sky:{value:valley.sky},ridges:{value:valley.ridge},station:valley.station})},
    vertexShader:currentVertex,fragmentShader:currentFragment,
  })
  for (const ford of fords) {
    const detail = new T.Group()
    detail.add(crossing(track,ford,water),shingle(track,ford,key,light,winter))
    const lod = new T.LOD()
    lod.position.copy(track.at((ford.start+ford.end)*.5).position)
    detail.position.copy(lod.position).negate()
    lod.addLevel(detail,0)
    lod.addLevel(new T.Object3D(),315)
    root.add(lod)
  }
  const splash = activeGraphics().shader === 'high' ? new FordSplash(seconds,froth,light === 'day' ? 1 : light === 'sunset' ? .9 : light === 'rain' ? .6 : .22) : undefined
  if (splash) root.add(splash.root)
  const {g,origin,ahead,wheel,wash} = wakeShape(!splash)
  const half = track.width*.5+1.8
  // Conservative culling, including a yawed axle and either edge of the
  // meandering shore. Testing the centre here would cut off the first fan.
  const margin = shoreReach(half) + 2
  const wake = new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
    defines:{BREAKERS:particleDetail().density === 2},
    uniforms:{...uniforms,motion,grainScale:{value:particleDetail().width},bankWidth:{value:half}},
    vertexShader:sprayVertex,fragmentShader:sprayFragment,
  }))
  wake.name = 'Ford | bow waves and spray'
  wake.frustumCulled = false
  wake.renderOrder = 2
  wake.visible = false
  root.add(wake)
  const frame = makeTrackFrame(), behind = makeTrackFrame(), spot = new T.Vector3()
  function reset() {
    g.instanceCount = seconds.value = 0
    wake.visible = false
    splash?.reset()
  }
  // Every wheel that is in the water throws its own, whoever is watching.
  function wet(dt: number, race: SceneState) {
    for (const r of race.racers) {
      if (race.countdown > 0 || (r.finished !== null && race.time-r.finished > 3)) continue
      const d = r.distance % track.length
      if (!fords.some(({start,end}) => d > start-margin && d < end+margin)) continue
      const id = 4*(phaseByCar.get(r.car.id) ?? 0), bike = r.car.id === 'motorbike'
      const across = bike ? .06 : r.halfWidth*.81, base = bike ? .735 : r.halfLength*.58
      const cs = Math.cos(r.yaw), sn = Math.sin(r.yaw)
      for (let i = 0; i < 4; ++i) {
        const side = i%2 ? 1 : -1, front = i < 2, axle = front ? base : -base
        const x = r.lateral + side*across*cs + axle*sn, along = d + axle*cs - side*across*sn
        const {position,forward,right} = track.at(along,frame)
        spot.copy(position).addScaledVector(right,x)
        const deep = fordDepth(track,along,x)
        spot.y += depth*deep
        splash!.wheel(id+i,spot,forward,right,side,r.speed,r.sideSpeed,dt,deep,front,r === race.player ? 1 : .6)
      }
    }
    splash!.flush()
  }
  function update(dt: number, race: SceneState, animate: boolean) {
    if (animate && dt > 0) {
      seconds.value += dt
      if (splash) wet(dt,race)
    }
    motion.value = +animate
    let count = 0
    for (let i = 0; i < race.racers.length && count < localGridSize; ++i) {
      const r = race.racers[i]
      if (race.countdown > 0 || r.speed < 1 || (r.finished !== null && race.time-r.finished > 3)) continue
      const delta = r.distance - race.player.distance
      if (Math.abs(delta - Math.round(delta/track.length)*track.length) > 126) continue
      const d = r.distance % track.length
      for (const {start,end} of fords) {
        const tail = Math.max(5,maxFlight*r.speed)
        if (d < start-margin || d > end+margin+tail || Math.abs(r.lateral) >= half+2+maxFlight*Math.abs(r.sideSpeed)) continue
        const {position,forward,right,curvature} = track.at(d,frame)
        position.addScaledVector(right,r.lateral)
        // Fit the grade at the tail too. Store the small vertical
        // correction in the unused fraction of the integer phase.
        const sag = track.at(d-gradeSpan,behind).position.y - (position.y-gradeSpan*forward.y)
        const phase = phaseByCar.get(r.car.id) ?? 0
        origin.setXYZW(count,position.x,position.y,position.z,phase+T.MathUtils.clamp(sag,-.49,.49))
        ahead.setXYZW(count,forward.x,forward.y,forward.z,curvature)
        const bike = r.car.id === 'motorbike'
        wheel.setXYZW(count,bike ? 0 : r.halfWidth*.81,bike ? .735 : r.halfLength*.58,r.yaw,r.sideSpeed/Math.max(6,r.speed))
        wash.setXYZW(count,d-start,end-d,r.lateral,r.speed)
        ++count
        break
      }
    }
    g.instanceCount = count
    wake.visible = count > 0
    if (count) origin.needsUpdate = ahead.needsUpdate = wheel.needsUpdate = wash.needsUpdate = true
  }
  return {root,update,reset}
}
