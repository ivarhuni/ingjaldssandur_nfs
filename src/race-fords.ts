import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { ValleySky } from './galvanized'
import { particleDetail } from './particle-detail'
import { localGridSize } from './race'
import { fordLip as lip, fordShore as shore, shoreReach, shoreShader } from './race-ford-depth'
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

// One instanced draw for the field. The template contains paired front
// and rear sheets, diverging foam trails and the seeds of individual drops.
// No per-frame particle allocations and no trail history to bridge a reset.
function wakeShape() {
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
    for (let i = 0; i < 194*density; ++i) {
      const phase = random(), speed = random(), lift = random(), size = random()
      quad(p.length/3,2)
      for (let j = 0; j < 4; ++j) {
        p.push(j%2, j>>1, side*(i%2+1))
        seeds.push(phase,speed,lift,size)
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
    float time = seconds + origin.w + side*1.7;
    float run, rise, spread, age, opacity;
    float light = 1.;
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
      // A new bead starts on the tyre. Drag slows its horizontal travel
      // and gravity folds the high, bright grains back over the water.
      float f = fract(time*(1.63 + .57*droplet.y) + droplet.x);
      age = f*(.29 + .32*droplet.y);
      #ifdef BREAKERS
        // A handful of the existing drops burst from the entry bank.
        // Vary the launch depth; rejoin the steady spray only after fading.
        bool breaker = front && motion>.5 && droplet.x<.32;
        if (breaker && since<.32) {
          age = max(0.,since-(.77+3.9*droplet.x)/speed);
          f = age/.26;
        }
      #endif
      float drag = (1. - exp(-3.8*age))/3.8;
      spread = power*(.16 + (6. + 10.*droplet.y)*drag);
      run = speed*max(0.,age - (.57 + .41*droplet.y)*drag);
      rise = (2.2 + 7.4*droplet.z)*power*age - 4.905*age*age;
      opacity = motion*(1.-smoothstep(.52,1.,f))*smoothstep(.0,.13,rise);
      #ifdef BREAKERS
        if (breaker && since<.32) {
          spread *= 1.25;
          rise *= 1.24;
          opacity *= 1.52*(1.-smoothstep(.23,.32,since));
        } else if (breaker) {
          opacity *= smoothstep(.32,.42,since);
        }
      #endif
      light = .89 + 1.61*droplet.z;
    } else if (trail) {
      // Two foamy, low V arms recede from the rear contact patches.
      run = v*(2.6 + 10.*power);
      age = run/max(3.,speed);
      spread = (.17 + .16*run + q.x*(.48 + .083*run) + .075*sin(28.*v-11.*time))*power;
      rise = .032 + .13*power*(1.-v)*(1.-q.x*q.x);
      opacity = .91*(1.-smoothstep(.13,1.,v));
    } else {
      // The foot is tight to the tyre. A broader curling lip pulls away
      // behind it and breaks into individual strands at the crest.
      float t = .27*power + .73;
      float bow = sqrt(max(0.,v*(1.-v)));
      float curl = sin(19.*v - 9.*time + u) + .44*sin(46.*v - 17.*time);
      float fan = (front ? 1. : .84)*power;
      run = (v*(front ? 4.45 : 5.8) - .95)*t;
      age = max(0.,run)/max(3.,speed);
      spread = (.07 + 1.21*v + sqrt(u)*(2.83*bow + .13*curl))*fan;
      rise = .021 + fan*bow*(.045 + u*(.62+.38*u)*(3.26 - .48*v + .61*curl));
      opacity = (1. - smoothstep(.42,1.,v))*smoothstep(0.,.11,v);
      light = .6 + .56*u;
    }
    // Follow the tyre back to where it threw this water, before adding
    // the fan's outward spread. A sliding rear tyre crosses the diagonal
    // bank at a different station from the one under the nose.
    float travel = age*speed;
    float lane = wash.z + x - wheel.w*travel;
    float launch = along - travel - shore(lane);
    float wet = smoothstep(0.,${lip.toFixed(1)},min(wash.x+launch,wash.y-launch))
              * smoothstep(0.,.74,bankWidth-abs(lane));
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
    if (trail) opacity *= 1. - min(.72,1.7*abs(wheel.w))*v*v;
    along -= run;
    x += side*spread*sqrt(wet) - wheel.w*run + .5*ahead.w*along*along;
    vec3 right = normalize(vec3(-ahead.z,0.,ahead.x));
    vec3 point = origin.xyz + ahead.xyz*along + right*x;
    point.y += wet*(${depth.toFixed(2)} + rise);
    vec4 camera = modelViewMatrix * vec4(point,1.);
    if (bead) {
      float size = (.009 + .028*droplet.w*droplet.w)*grainScale;
      vec2 axis = normalize(vec2(side*(1.+droplet.y),.69 + droplet.z - 4.*age));
      camera.xy += size*(q.x*vec2(axis.y,-axis.x) + q.y*axis*(1.49 + 1.63*droplet.y));
    }
    opacity *= smoothstep(.63,2.46,-camera.z) * (1.-smoothstep(69.,108.,-camera.z));
    if (!bead && part<2.5) opacity *= smoothstep(.11,.74,wet);
    curtain = part < 2.5 ? 1. : 0.;
    spray = vec4(q,opacity*wet*sqrt(power),reflection ? 0. : bead ? -light : light);
    grainUV = vec2(.41*u - .24*time,.97*v - .83*time) + .27*part;
    gl_Position = projectionMatrix * camera;
  }
`

const sprayFragment = /* glsl */ `
  uniform sampler2D grain;
  uniform vec3 froth;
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
      alpha *= 1. - smoothstep(.02,.88,dot(spray.xy,spray.xy));
    } else {
      float eddy = texture2D(grain,grainUV).r - .5;
      vec4 bubbles = texture2D(grain,grainUV*vec2(2.9,2.1) + .13*eddy);
      float lace = smoothstep(.34,.8,bubbles.g + .46*eddy);
      // Keep the turbulence inside the tapered geometry. Otherwise the
      // wake can end on a ruler-straight edge whenever a crest passes it.
      float border = abs(spray.x);
      float contour = border + (1.-border)*(.58*(bubbles.r-.5) - 1.18*eddy);
      if (curtain > .5 && spray.x < 0.) contour *= .46;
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
  const {g,origin,ahead,wheel,wash} = wakeShape()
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
  const frame = makeTrackFrame()
  function reset() {
    g.instanceCount = seconds.value = 0
    wake.visible = false
  }
  function update(dt: number, race: SceneState, animate: boolean) {
    if (animate && dt > 0) seconds.value += dt
    motion.value = +animate
    let count = 0
    for (let i = 0; i < race.racers.length && count < localGridSize; ++i) {
      const r = race.racers[i]
      if (race.countdown > 0 || r.speed < 1 || (r.finished !== null && race.time-r.finished > 3)) continue
      const delta = r.distance - race.player.distance
      if (Math.abs(delta - Math.round(delta/track.length)*track.length) > 126) continue
      const d = r.distance % track.length
      for (const {start,end} of fords) {
        const tail = Math.max(5,.61*r.speed)
        if (d < start-margin || d > end+margin+tail || Math.abs(r.lateral) >= half+2+.61*Math.abs(r.sideSpeed)) continue
        const {position,forward,right,curvature} = track.at(d,frame)
        position.addScaledVector(right,r.lateral)
        origin.setXYZW(count,position.x,position.y,position.z,i*1.734)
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
