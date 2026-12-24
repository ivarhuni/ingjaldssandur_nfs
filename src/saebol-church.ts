import { fastNormals } from './fast-normals'
import * as T from 'three'
import { farmGrain } from './farm-grain'
import type { Frame } from './farm-kit'
import { stand } from './farm-things'
import type { SkyLight } from './sky'

const lime = 0xf3f6fa, oxide = 0xb63429, claret = 0x7e2c2d, iron = 0x606365
const sides = [-1, 1]
const pi = Math.PI
type Outline = T.Vector2[]
const xy = (x: number, y: number) => new T.Vector2(x,y)

function arc(x: number, y: number, radius: number, circle = false) {
  return Array.from({length: circle ? 32 : 17}, (_, i) =>
    xy(x + radius * Math.cos(i*pi/16), y + radius * Math.sin(i*pi/16)))
}

function finish(sky: SkyLight) {
  const material = new T.MeshLambertMaterial({vertexColors:true, map:farmGrain(3791)})
  material.customProgramCacheKey = () => 'saebolskirkja'
  material.onBeforeCompile = shader => {
    shader.uniforms.interior = {value: sky === 'day' ? 0 : sky === 'sunset' ? .48 : sky === 'rain' ? .65 : 1}
    shader.uniforms.rain = {value: Number(sky === 'rain')}
    shader.uniforms.skyGlass = {value: new T.Color(sky === 'day' ? 0xb4d6ee : sky === 'sunset'
      ? 0xffb280 : sky === 'rain' ? 0x9dbbcf : 0x759ad3)}
    shader.vertexShader = 'attribute float surface; varying float kind;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nkind = surface;')
    shader.fragmentShader = 'uniform float interior, rain; uniform vec3 skyGlass; varying float kind;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '')
        .replace('#include <opaque_fragment>', paint + '\n#include <opaque_fragment>')
  }
  return material
}

const paint = /* glsl */ `
  vec2 st = vMapUv;
  vec3 eye = normalize(vViewPosition);
  float grazing = 1. - abs(dot(eye,normal));
  float grain = texture2D(map,st*.35).r-.5;
  float streak = texture2D(map,st*vec2(.087,.009)).r-.5;
  float wash = texture2D(map,st*.015).r-.5;
  if (kind < .5) {
    // Plaster under the verges, contact with damp grass and the porch lamp.
    float under = smoothstep(2.78,3.29,st.y - (kind < -.5 ? 3.25-abs(st.x) : 0.));
    float soil = 1. - smoothstep(.05,.6 + wash*.26 + streak*.18,st.y);
    outgoingLight *= 1. + .136*grain + .102*wash + (.095 + .06*rain)*streak - .38*under - .29*soil;
    if (kind < -1.5) {
      vec2 delta = st - vec2(0.,4.11);
      outgoingLight += interior * vec3(.82,.43,.14) / (1. + 19.*dot(delta,delta));
    }
  } else if (kind < 1.5) {
    // Fine corrugated sheets. Filter the glints before the ribs become subpixel.
    float pixel = length(vec2(dFdx(st.x),dFdy(st.x)));
    float rib = sin(st.x*74.) * (1. - smoothstep(.023,.056,pixel));
    float sheet = texture2D(map, vec2((floor(st.x/.81)+.5)/128.,.34)).r-.5;
    float edge = smoothstep(4.24,4.72,abs(st.x));
    outgoingLight *= 1. + .46*rib + .11*sheet + .12*grain + .27*streak + .17*wash - .38*edge;
    outgoingLight += skyGlass * (.025 + .29*rain) * (.75 + .6*rib + .42*streak) * grazing;
  } else if (kind < 3.5) {
    vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float sky = smoothstep(-.09,.23,ray.y + .13*wash);
    float haze = texture2D(map,ray.xy * .19 + .13*ray.zz).r;
    vec3 tint = vec3(1.);
    if (kind > 2.5 && st.y > 0.)
      tint = length(st) < .104 ? vec3(.19,.85,.45) : vec3(1.,.69,.21);
    // Dark edges behind the recessed sash, brighter towards the lamp.
    float radius = diffuseColor.r;
    float edge = radius - length(vec2(st.x, diffuseColor.g > .5 ? st.y : max(0.,st.y)));
    float reveal = smoothstep(.0,.135,edge);
    float warm = (.73 + .16*st.y + .26*wash + .08*grain) * interior;
    outgoingLight = (vec3(.012,.024,.035) + vec3(1.,.53,.16)*warm) * tint
      + skyGlass * (.026 + .34*sky + .19*grazing*grazing) * (.51+.58*haze+.18*rain);
    outgoingLight *= .51 + .49*reveal;
  } else if (kind < 4.5) {
    outgoingLight *= 1. + .11*grain + .1*wash + .12*streak;
  } else if (kind < 5.5) {
    outgoingLight += vec3(1.5,1.,.47)*interior;
  } else if (kind < 6.5) {
    // Exposed aggregate in the treads.
    float stone = texture2D(map,st*.19).r-.5;
    outgoingLight *= .94 + .73*grain + .44*stone + .2*wash;
    outgoingLight += skyGlass * (.025 + .063*rain) * grazing * (.86 + .55*stone);
  } else {
    outgoingLight *= 1. + .11*grain + .28*streak + .15*wash;
    outgoingLight += interior * vec3(.16,.046,.008) * smoothstep(.42,3.5,st.y);
  }
`

// Cut real openings through the four walls. The inset glass, curved returns,
// stepped trim and roof all share this one mesh, including in the shadow pass.
class Shell {
  private positions: number[] = []
  private uv: number[] = []
  private colors: number[] = []
  private surfaces: number[] = []
  private indices: number[] = []
  private tint = new T.Color()

  private vertex(p: Frame, v: T.Vector2, z: number, kind: number, color: number | T.Color) {
    const q = p.point(v.x,v.y,z)
    this.positions.push(q.x,q.y,q.z)
    this.surfaces.push(kind)
    if (kind === 6) this.uv.push(v.x+z*.63,v.y+z)
    else this.uv.push(v.x,v.y)
    this.tint.set(color)
    this.colors.push(this.tint.r,this.tint.g,this.tint.b)
  }

  face(p: Frame, outline: Outline, z: number, kind: number, color: number | T.Color, cuts: Outline[] = []) {
    const base = this.surfaces.length
    const triangles = T.ShapeUtils.triangulateShape(outline,cuts)
    for (const loop of [outline,...cuts]) for (const v of loop) this.vertex(p,v,z,kind,color)
    for (const [a,b,c] of triangles) this.indices.push(base+a,base+b,base+c)
  }

  rim(p: Frame, a: Outline, za: number, b: Outline, zb: number, color: number, open = false, kind = 4) {
    for (let i=0; i<a.length-Number(open); i++) {
      const j = (i+1)%a.length, k = this.surfaces.length
      this.vertex(p,a[i],za,kind,color)
      this.vertex(p,a[j],za,kind,color)
      this.vertex(p,b[j],zb,kind,color)
      this.vertex(p,b[i],zb,kind,color)
      this.indices.push(k,k+1,k+2,k,k+2,k+3)
    }
  }

  slope(p: Frame) {
    const k = this.surfaces.length
    // y + z stays constant along the pitch. Run the ribs down to the gutter.
    for (const v of [xy(-4.755,0),xy(4.755,0),xy(4.755,3.455),xy(-4.755,3.455)])
      this.vertex(p,v,-v.y,1,oxide)
    this.indices.push(k,k+1,k+2,k,k+2,k+3)
  }

  add(p: Frame) {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('surface',new T.Float32BufferAttribute(this.surfaces,1))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.indices)
    fastNormals(g)
    const mesh = new T.Mesh(g,finish(p.kit.light))
    mesh.name = 'Sæbólskirkja · concrete and glazing'
    p.kit.add(mesh)
  }
}

// The working origin is the centre of the semicircle above the sash.
function windowBay(shell: Shell, wall: Frame, x: number, y: number, r: number,
    drop: number, columns: 0|2|3, round = false) {
  const p = wall.at(x,y,0)
  const outline = (radius: number) => round ? arc(0,0,radius,true) :
    [xy(-radius,-drop+r-radius),xy(radius,-drop+r-radius),...arc(0,0,radius)]
  const opening = outline(r), frame = outline(r-.018), glass = outline(r-.059)
  shell.rim(p,opening,0,frame,-.087,0x989289)
  shell.rim(p,frame,-.087,glass,-.096,claret)
  const entry = !columns && !round
  // The glass shader uses the local radius and the roundel flag for edge shading.
  shell.face(p,entry ? glass.slice(2) : glass,-.096,columns===3 ? 3 : 2, new T.Color(r-.059,Number(round),0))
  const bar = columns ? .024 : .035
  p.box(claret,0,0,-.078,2*r-.067,bar,.043)
  if (round) {
    p.box(claret,0,0,-.079,bar,2*r-.073,.041)
  } else {
    const radius = columns ? r*.31 : r*.51
    shell.rim(p,arc(0,0,radius+bar/2),-.066,arc(0,0,radius-bar/2),-.066,claret,true)
    for (const a of [pi*.25,pi*.5,pi*.75]) {
      const from = entry ? 0 : radius-bar/2, to = r-.037
      const arm = (from+to)/2
      p.box(claret,arm*Math.cos(a),arm*Math.sin(a),-.076,to-from,bar,.033,a)
    }
    if (columns) {
      for (let i=1; i<columns; ++i)
        p.box(claret,(i/columns-.5)*(2*r-.09),-.5*drop+.018,-.076,bar,drop-.031,.036)
      for (let i=1; i<3; ++i) p.box(claret,0,-i*drop/3,-.077,2*r-.07,bar,.037)
    }
  }
  return opening.map(v => xy(x+v.x,y+v.y))
}

function entrance(shell: Shell, f: Frame) {
  const cuts = [windowBay(shell,f,0,2.95,.79,2.54,0), windowBay(shell,f,0,4.89,.412,0,0,true)]
  for (const s of sides) {
    cuts.push(windowBay(shell,f,s*2.04,2.52,.265,.86,2))
    const leaf = f.at(s*.372,0,0)
    const panels = [.97,1.69,2.41].map(y => {
      const panel = (r: number) => [xy(-r,y-r),xy(r,y-r),xy(r,y+r),xy(-r,y+r)]
      shell.rim(leaf,panel(.29),-.032,panel(.256),-.016,0xa74436)
      shell.rim(leaf,panel(.256),-.016,panel(.232),-.063,0x602021)
      shell.face(leaf,panel(.232),-.063,7,0x94312e)
      return panel(.29)
    })
    shell.face(leaf,[xy(-.37,.41),xy(.37,.41),xy(.37,2.95),xy(-.37,2.95)],-.032,7,claret,panels)
  }
  f.box(0x511d1b,0,1.677,-.092,1.53,2.543,.047)
  f.box(0x51312c,.074,1.65,-.006,.066,.234,.061)
  f.box(0xae9062,.151,1.675,.063,.21,.032,.091)
  f.shape('drum',iron,0,4.11,.035,.323,.087,.323,0,pi/2)
  shell.face(f,arc(0,4.11,.144,true),.085,5,0xffefc9)
  f.box(0xb4ad91,0,4.11,.11,.343,.026,.079)
  for (const [r,base,top,z,tint] of [[1.085,-.38,.13,1.54,0x6f5a55],[.91,.13,.309,1.16,0x76635e]]) {
    const edge = [xy(-r,base),xy(r,base),xy(r,top),xy(-r,top)]
    shell.rim(f,edge,-.02,edge,z,tint,false,6)
    shell.face(f,edge,z,6,tint)
  }
  f.box(0xa69b8a,0,.36,.038,1.62,.114,.30)
  f.at(0,0,.65).shade(3.31,2.7,.54)
  f.at(0,0,1.63).pool(3.8,3.1,.15)
  return cuts
}

function cross(shell: Shell, p: Frame) {
  const ring = arc(0,0,.512,true), hole = arc(0,0,.351,true)
  shell.rim(p,ring,.093,hole,.093,lime)
  shell.rim(p,hole,-.093,ring,-.093,lime)
  shell.rim(p,ring,-.093,ring,.093,lime)
  shell.rim(p,hole,.093,hole,-.093,0xdddcd1)
  p.box(lime,0,-.132,0,.237,1.702,.26)
  p.box(lime,0,0,0,1.281,.233,.274)
}

export function saebolChurch(p: Frame) {
  const shell = new Shell()
  p.shade(9.45,12.57,.65)
  p.box(0xe5e4db,0,-.33,0,6.598,1.32,9.698)
  p.box(lime,0,.352,0,6.556,.051,9.656)
  for (const s of sides) {
    const f = p.at(0,0,s*4.8,s<0 ? pi : 0)
    const cuts = s>0 ? entrance(shell,f) : []
    shell.face(f,[xy(-3.25,.32),xy(3.25,.32),xy(3.25,3.25),xy(0,6.5),xy(-3.25,3.25)],
      0,s>0 ? -2 : -1,lime,cuts)
    // A stepped concrete verge caps the red sheet metal at each gable.
    for (const side of sides) {
      f.box(0xe2e0d7,side*1.666,4.797,.048,4.76,.165,.14,-side*pi/4)
      f.box(lime,side*1.69,4.939,.03,4.896,.219,.313,-side*pi/4)
    }
    f.box(lime,0,6.775,.039,.403,.537,.417)
    if (s>0) cross(shell,f.at(0,8,.04))

    const wall = p.at(s*3.25,0,0,s*pi/2)
    const lights = [-2.3,0,2.3].map(x=>windowBay(shell,wall,x,2.375,.347,.961,3))
    shell.face(wall,[xy(-4.8,.31),xy(4.8,.31),xy(4.8,3.25),xy(-4.8,3.25)],0,0,lime,lights)
    const x = s*4.44
    wall.shape('drum',iron,x,1.496,.053,.078,2.704,.078)
    wall.box(iron,x,2.854,.104,.08,.084,.192)
    wall.shape('drum',iron,x,3.007,.179,.08,.322,.08)
    if (s<0) wall.shape('drum',0xa7a69d,-s*2.79,.585,.012,.109,.033,.109,0,pi/2)
    wall.box(0x87877a,0,3.137,.12,9.57,.085,.245)
    wall.box(0x443a35,0,3.177,.18,9.57,.052,.14)
    p.box(0x938577,s*1.68,4.891,0,4.74,.106,9.582,-s*pi/4)
    shell.slope(wall.at(0,3.204,.205))
  }
  p.box(0xac352a,0,6.645,0,.177,.104,9.56)
  p.box(0xe3e0d6,-1.38,5.34,-4.372,.674,1.22,.802)
  p.box(lime,-1.38,6.603,-4.395,.524,1.383,.503)
  p.box(0xc7c4b6,-1.38,7.296,-4.395,.624,.092,.631)
  p.box(lime,-1.38,7.37,-4.395,.725,.093,.718)
  shell.add(p)
  if (p.kit.winter) stand('church snow', { p, id: 'church-snow', groups: ['snow'] })
}
