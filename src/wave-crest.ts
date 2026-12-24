import * as T from 'three'
import { volumeSky } from './volume-atlas'

// The Alda on High: the bow wave of a car that rides the sea. Two sheets of
// water part at its nose, climb outwards beside it and break over to the
// outside, away from the driver. They are lit by the valley's own sun and sky:
// deep where the water is thick, bright green where the sun comes through the
// lip, white where it breaks. The spray round it is thrown by ford-splash.ts.

const stations = 56, across = 30

// x tells the sides apart, y goes from the inner foot over the crest to the
// tip of the lip, z from the bow to the tail. The shader gives them a place.
function sheets() {
  const position: number[] = [], index: number[] = []
  for (const side of [-1, 1]) {
    const first = position.length / 3
    for (let i = 0; i <= stations; i++) for (let j = 0; j <= across; j++) position.push(side, j / across, i / stations)
    for (let i = 0; i < stations; i++) for (let j = 0; j < across; j++) {
      const a = first + i * (across + 1) + j, b = a + across + 1
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, .8, 0), 8)
  return geometry
}

const vertexShader = /* glsl */`
  uniform float seconds;
  varying vec3 world, up;
  varying vec3 at;   // its side, and how far across and along the sheet
  varying float metres;
  vec3 sheet(float side, float t, float s) {
    float z = mix(-5.2,5.8,s), grow = smoothstep(0.,.44,s), fall = smoothstep(.58,1.,s);
    float h = (.20 + 1.30*grow)*(1. - .60*fall)*(1. + .07*sin(3.1*z - seconds*15. + side) + .05*sin(7.3*z - seconds*24.));
    float inner = .10 + 2.05*(1. - exp(-3.6*s)), wide = .40 + .95*s;
    float u = min(t/.58,1.), v = max(0.,(t - .58)/.42);
    vec2 p = vec2(wide*u,h*(.5 - .5*cos(3.14159*u)));
    // The lip bends over further the longer the water has stood.
    float curl = smoothstep(.08,.60,s)*(1. - .30*fall), a = v*(.45 + 3.2*curl), r = h*.42*(1. - .28*v);
    if (v > 0.) p = vec2(wide + r*sin(a),h*.58 + r*cos(a));
    return vec3(side*(inner + p.x),p.y + .015,z);
  }
  void main() {
    float t = position.y, s = position.z;
    vec3 p = sheet(position.x,t,s), over = sheet(position.x,t + .012,s) - p, back = sheet(position.x,t,s + .006) - p;
    up = normalize(mat3(modelMatrix)*cross(back,over)*position.x);
    vec4 w = modelMatrix*vec4(p,1.);
    world = w.xyz;
    at = position;
    metres = p.z;
    gl_Position = projectionMatrix*viewMatrix*w;
  }
`

const fragmentShader = /* glsl */`
  uniform float seconds;
  uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
  varying vec3 world, up, at;
  varying float metres;
  float lot(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3. - 2.*f);
    return mix(mix(lot(i),lot(i + vec2(1.,0.)),f.x),mix(lot(i + vec2(0.,1.)),lot(i + vec2(1.,1.)),f.x),f.y);
  }
  float rough(vec2 p) { return soft(p)*.50 + soft(p*2.13 + 7.1)*.27 + soft(p*4.41 + 3.7)*.15 + soft(p*9.07 + 1.3)*.08; }
  void main() {
    float t = at.y, s = at.z;
    // The water runs back along the car and up the slope, drawn out into strands.
    vec2 q = vec2((metres - seconds*13.)*.85 + at.x*9.,t*5.2 - seconds*2.1 + metres*.35);
    float n = rough(q), along = rough(q + vec2(.11,0.)) - n, over = rough(q + vec2(0.,.11)) - n;
    float fine = rough(q*vec2(1.6,3.1) + 11.);
    vec3 eye = normalize(cameraPosition - world), N = normalize(up);
    vec3 side = normalize(cross(N,vec3(0.,1.,.001))), rise = cross(side,N);
    N = normalize(N - side*along*3.2 - rise*over*2.4);
    if (dot(N,eye) < 0.) N = -N;
    float lip = smoothstep(.46,.86,t), breaking = smoothstep(.34,.60,t)*(1. - .30*smoothstep(.80,1.,t));
    float foam = smoothstep(.0,.24,n*.62 + fine*.38 - .70 + .30*breaking + .34*smoothstep(.13,.0,t) + .26*smoothstep(.50,1.,s) + .16*smoothstep(.16,.0,s));
    float facing = max(0.,dot(N,volumeSun)), look = max(0.,dot(N,eye)), sky = .5 + .5*N.y;
    // Thick water is deep and dark, the lip lets the sun through.
    float through = pow(max(0.,dot(-eye,volumeSun)),4.);
    vec3 body = mix(vec3(.010,.088,.118),vec3(.075,.52,.50),clamp(lip*.85 + .30*n + .18*(1. - look),0.,1.));
    vec3 light = body*(volumeDome*(.75 + .55*sky) + volumeKey*(.34 + .40*facing + 1.5*through*(.25 + lip)) + volumeGround*.25);
    float mirror = .02 + .98*pow(1. - look,5.);
    vec3 R = reflect(-eye,N);
    light = mix(light,mix(volumeGround,volumeDome*1.25,smoothstep(-.25,.35,R.y)),mirror);
    light += volumeKey*(pow(max(0.,dot(R,volumeSun)),180.)*5.);
    vec3 white = vec3(.86,.90,.92)*(volumeKey*(.22 + .62*facing + .35*through) + volumeDome*(.45 + .55*sky) + volumeGround*.22);
    light = mix(light,white*(.72 + .42*fine),foam);
    // It comes apart where it ends.
    float holes = n*.55 + fine*.45, cover = mix(.88,.97,foam)*smoothstep(.0,.05,t)*smoothstep(.0,.05,s);
    cover *= 1. - smoothstep(-.10,.16,smoothstep(.80,1.03,t) - holes*.92);
    cover *= 1. - smoothstep(-.12,.16,smoothstep(.62,1.02,s) - holes*.95);
    if (cover < .02) discard;
    gl_FragColor = vec4(light,cover);
    #include <colorspace_fragment>
  }
`

let water: T.ShaderMaterial | undefined
/** One material for every car, made with the first mount and so before the race. */
export function waveWater() {
  return water ??= Object.assign(new T.ShaderMaterial({ name: 'Wave water', vertexShader, fragmentShader, side: T.DoubleSide, transparent: true, toneMapped: false,
    uniforms: { ...volumeSky, seconds: { value: 0 } } }), { forceSinglePass: true })
}
export const waveSheets = sheets
