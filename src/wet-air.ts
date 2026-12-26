import * as T from 'three'
import { aerialUniforms } from './aerial-fog'
import { AirShells, dice, lampGLSL, overWorld, placeGLSL, shutter } from './air-shells'
import { addedLight, drawnLate, laidSmoke, lateUniforms } from './late-light'
import type { makeRain } from './rain'
import { showers } from './sky-mood'

// A shower on High. The drops fall in shells of air (air-shells.ts) and light up
// in the beams. Where they land they burst: on the road, and on the roof and
// bonnet of the car in front of the lens. Some hit the lens itself, sit there
// with the world upside down in them, and run off. Takes the place of the drawn
// streaks (speed-streaks.ts).

const fall = new T.Vector3(-3.1, -8.4, -1.35)
const ground = 60, cell = .40, roofX = 24, roofZ = 52, roofCell = .078
const bursts = ground * ground + roofX * roofZ
const lensDrops = 40

const burstVertex = /* glsl */`
  uniform highp sampler2D relief;
  uniform vec3 lens;
  uniform float time, level;
  uniform bool apart;
  varying vec2 q;
  varying vec3 drop; // life, lot, strength
  varying vec3 glow;
  ${placeGLSL}
  ${lampGLSL}
  ${dice}
  // What the lens sees in the direction of a place.
  bool look(vec3 p, out vec3 found) {
    vec4 clip = projectionMatrix*viewMatrix*vec4(p,1.);
    if (clip.w < .4) return false;
    vec2 n = clip.xy/clip.w;
    if (abs(n.x) > 1.04 || abs(n.y) > 1.04) return false;
    ivec2 at = ivec2(pane.xy + clamp(n*.5 + .5,0.,.9995)*pane.zw);
    found = cameraPosition + wayAt(n)*metres(texelFetch(relief,at,0).r,projectionMatrix);
    return true;
  }
  void main() {
    q = position.xy;
    drop = vec3(0.);
    glow = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (!apart) return;
    int id = gl_InstanceID;
    bool onCar = id >= ${ground * ground};
    vec3 p, up = vec3(0.,1.,0.), h;
    float life;
    if (onCar) {
      if (front[0].w == 0.) return;
      id -= ${ground * ground};
      vec2 at = vec2(id % ${roofX},id / ${roofX});
      h = lot(vec3(at,5.));
      float turn = time*(2.2 + 1.7*h.x) + h.y*9.;
      vec3 k = lot(vec3(at,floor(turn)));
      life = fract(turn)*2.6;
      if (life > 1. || k.z > .82) return;
      vec2 on = (at + k.xy - vec2(${roofX / 2},.5))*${roofCell};
      up = cross(right[0],forward[0]);
      p = front[0].xyz + right[0]*on.x - forward[0]*(on.y - .12) + up*.55;
      h = k;
    } else {
      vec3 ahead = -vec3(viewMatrix[0].z,0.,viewMatrix[2].z);
      ahead /= max(.2,length(ahead));
      vec2 at = floor((cameraPosition.xz + ahead.xz*${(ground * cell * .44).toFixed(2)})/${cell.toFixed(2)}) + vec2(id % ${ground},id / ${ground}) - ${(ground / 2).toFixed(1)};
      h = lot(vec3(mod(at,997.),3.));
      float turn = time*(1.6 + 1.3*h.x) + h.y*9.;
      vec3 k = lot(vec3(mod(at,997.),mod(floor(turn),913.)));
      life = fract(turn)*3.0;
      if (life > 1.) return;
      p = vec3((at.x + k.x)*${cell.toFixed(2)},cameraPosition.y - 1.8,(at.y + k.y)*${cell.toFixed(2)});
      h = k;
    }
    // The surface it falls on is whatever the lens sees there: ask, stand on the answer, ask again.
    vec3 found;
    for (int i=0;i<4;i++) {
      if (!look(p,found)) return;
      p += up*clamp(dot(found - p,up),-14.,14.);
    }
    if (!look(p,found)) return;
    float far = distance(p,cameraPosition);
    if (distance(found,p) > .05 + .012*far || far > 26.) return;
    vec4 a = projectionMatrix*viewMatrix*vec4(p,1.);
    vec4 b = projectionMatrix*viewMatrix*vec4(p + (onCar ? vec3(0.) : lens)*${(shutter * .8).toFixed(5)},1.);
    if (min(a.w,b.w) < .5) return;
    vec2 screen = pane.zw*.5, middle = a.xy/a.w*screen, path = middle - b.xy/b.w*screen;
    float size = (onCar ? .020 : .036)*(.6 + .9*h.z*h.z), px = max(size*projectionMatrix[1][1]*screen.y/a.w,.8), reach = length(path);
    // Leaves the ground as a small crown. At speed the road carries it away under the shutter.
    vec2 corner = vec2(q.x*px*1.25,(q.y*.5 + .5)*px*1.7 - px*.2);
    corner += path*(dot(corner,path)/max(reach*px*1.6,1e-3))*.5;
    gl_Position = vec4((middle + corner)/screen,0.,1.);
    float sunward = max(0.,dot(normalize(p - cameraPosition),normalize(vec3(-.38,.1,-.915))));
    glow = vec3(.52,.61,.71)*(.85 + .8*sunward) + lamps(p + up*.05)*3.;
    float seen = min(1.,size*projectionMatrix[1][1]*screen.y/a.w/.8);
    drop = vec3(life,h.x,level*seen*mix(.80,.26,min(1.,reach/(px*2. + 1.)))*(px/(px + reach*.55))*smoothstep(1.2,3.,far)*(1. - smoothstep(17.,26.,far)));
  }
`
const burstFragment = /* glsl */`
  varying vec2 q;
  varying vec3 drop, glow;
  uniform vec4 divide;
  void main() {
    if ((dot(gl_FragCoord.xy,divide.xy) + divide.z)*divide.w < 0.) discard;
    vec2 p = vec2(q.x*1.25,(q.y*.5 + .5)*1.7 - .2);
    float f = drop.x, sum = 0.;
    // The flash where it hits, and five beads it throws up in an arc.
    sum += exp(-(p.x*p.x*7. + p.y*p.y*60.)/(.15 + f))*max(0.,1. - f*1.6);
    for (int i=0;i<5;i++) {
      float n = float(i), a = (n - 2.)*.5 + .25*sin(drop.y*40. + n*9.);
      float high = 1. + .45*sin(drop.y*71. + n*5.);
      vec2 at = vec2(a*(.25 + 1.1*f),high*3.6*f*(1. - .92*f)*(1. - .25*abs(a)));
      vec2 d = p - at;
      sum += exp(-dot(d,d)*(90. + 60.*f))*1.25*(1. - f*f);
    }
    gl_FragColor = vec4(glow*min(sum,1.6)*drop.z,1.);
    #include <colorspace_fragment>
  }
`

const beadVertex = /* glsl */`
  uniform float time, much, seat, speed;
  varying vec2 q;
  varying vec4 bead; // its middle on the pane, its life, its lot
  varying float cover;
  ${placeGLSL}
  ${dice}
  void main() {
    q = position.xy;
    float id = float(gl_InstanceID) + seat*131.;
    vec3 h = lot(vec3(id,3.,7.));
    float turn = time/(2.4 + 4.6*h.x) + h.y*17.;
    vec3 k = lot(vec3(id,mod(floor(turn),911.),19.)), m = lot(vec3(id,mod(floor(turn),911.),41.));
    float life = fract(turn);
    bead = vec4(0.); cover = 0.;
    gl_Position = vec4(2.,2.,2.,1.);
    if (k.z > much) return;
    float aspect = pane.z/pane.w, big = .007 + .024*m.x*m.x*m.x;
    vec2 at = vec2(k.x*2. - 1.,k.y*2. - 1.);
    // On a chase the middle of the picture stays clear: that is where the road is.
    float r = length(at);
    at *= (r + .52*(1. - smoothstep(0.,.85,r)))/max(r,.05);
    // The heavy ones let go: down the lens at a walk, out over it at speed.
    float loose = step(.62,m.y)*smoothstep(.30,1.,life), run = loose*loose*(.35 + 1.1*m.z);
    vec2 wind = normalize(at + vec2(.001))*.9 + vec2(0.,.25);
    vec2 way = mix(vec2(.03*sin(life*21. + m.z*9.),-1.),wind,clamp(speed*1.25 - .15,0.,1.));
    at += way*run;
    float born = smoothstep(0.,.018,life), gone = 1. - smoothstep(.72,1.,life);
    big *= mix(1.5,1.,smoothstep(0.,.05,life))*mix(.55,1.,gone);
    vec2 stretch = vec2(1.,1. + 1.1*loose*run);
    vec2 ahead = normalize(way + vec2(1e-4)), corner = vec2(q.x*stretch.x,q.y*stretch.y)*big*1.25;
    corner = loose > 0. ? ahead*corner.y + vec2(ahead.y,-ahead.x)*corner.x : corner;
    bead = vec4(at,life,m.z);
    cover = born*gone;
    gl_Position = vec4(at + corner*vec2(1./aspect,1.)*2.,0.,1.);
  }
`
const beadFragment = /* glsl */`
  varying vec2 q;
  varying vec4 bead;
  varying float cover;
  uniform sampler2D blurred;
  uniform vec4 pane, whole;
  uniform vec4 divide;
  void main() {
    if ((dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;
    float angle = atan(q.y,q.x), wobble = 1. + .10*sin(angle*2. + bead.w*31.) + .07*sin(angle*3. + bead.w*57.);
    float r = length(q)*1.18*wobble;
    float edge = 1. - smoothstep(.74,1.,r);
    if (edge <= 0.) discard;
    // It is a small, strong lens: the whole view stands on its head in it, a little out of focus.
    vec2 bend = q*(.45 + .55*r*r), at = pane.xy + (bead.xy*.5 + .5 - bend*vec2(.13,.26))*pane.zw;
    vec2 low = pane.xy + 2., high = pane.xy + pane.zw - 2.;
    vec3 light = textureLod(blurred,clamp(at,low,high)*whole.zw,0.).rgb*1.55;
    light = min(light,vec3(.80));
    float rim = smoothstep(.45,.98,r);
    light *= 1.12 - .62*rim*(.60 - .40*q.y);
    light += vec3(.85,.93,1.)*.10*smoothstep(.26,.0,length(q - vec2(-.26,.42)))*dot(light,vec3(.5));
    float c = edge*cover*.62;
    gl_FragColor = vec4(light*c,c);
  }
`

export class WetAir {
  readonly mesh = new T.Group()
  /** The lens sits in the driver's seat, behind the windscreen. */
  behindGlass = false
  private readonly shells: AirShells

  constructor(private readonly rain: ReturnType<typeof makeRain>) {
    const { front, warm, right, forward } = rain.beams
    const shells = this.shells = new AirShells('Falling rain', { fall, ambient: new T.Color(.50, .60, .72), thin: .50, open: .62, near: '.62' }, rain.beams)
    const still = new T.Vector3()
    const shared = { time: shells.time, pane: shells.pane, level: shells.level, ...lateUniforms }
    const burst = { ...shared, front, warm, right, forward, lens: { value: still } }
    const bead = { ...shared, much: { value: -1 }, seat: { value: 0 }, speed: { value: 0 }, whole: { value: new T.Vector4(1, 1, 1, 1) } }
    const splashes = overWorld('Bursting drops', bursts, burst, burstVertex, burstFragment, 'light', addedLight)
    const beads = overWorld('Drops on the lens', lensDrops, bead, beadVertex, beadFragment, 'smoke', laidSmoke)
    // Side by side, not one below the other: the late pass lists each of them for itself.
    this.mesh.add(shells.mesh, splashes, beads)
    this.mesh.visible = false
    splashes.onBeforeRender = (renderer, _scene, camera) => {
      burst.lens.value = shells.aim(renderer, camera)?.speed ?? still
      splashes.material.uniformsNeedUpdate = true
    }
    beads.onBeforeRender = (renderer, _scene, camera) => {
      const eye = shells.aim(renderer, camera), target = renderer.getRenderTarget(), w = target?.width ?? 1, h = target?.height ?? 1
      const pace = eye?.speed.length() ?? 0
      bead.whole.value.set(w, h, 1 / w, 1 / h)
      bead.seat.value = eye?.seat ?? 0
      bead.speed.value = Math.min(1, pace / 45)
      // In the driver's seat the windscreen keeps the lens dry, and has drops of its own.
      bead.much.value = lateUniforms.blurred.value && eye?.level && !this.behindGlass ? (.38 + .30 * Math.min(1, pace / 50)) * eye.level * showers.lens : -1
      beads.material.uniformsNeedUpdate = true
    }
  }

  get drawn() { return this.mesh.visible ? 1 : 0 }

  update(cam: T.PerspectiveCamera, _level: number, dt: number, motion: boolean, _warm = false, seat: 0 | 1 = 0, _frame?: readonly number[]) {
    // The last of a shower is a few drops in the sun.
    const falling = aerialUniforms.aerialVeil.value.y
    this.shells.move(cam, dt, (motion ? 1 : .8) * falling, seat)
    this.mesh.visible = falling > .02
    this.rain.root.visible = !drawnLate()
  }

  hide() {
    this.mesh.visible = false
    this.rain.root.visible = true
  }
  reset() {
    this.shells.time.value = 0
    this.hide()
  }
}
