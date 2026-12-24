import { fastNormals } from './fast-normals'
import * as T from 'three'
import { farmGrain } from './farm-grain'
import type { FarmKit, Frame } from './farm-kit'
import { buildingModel, standBarn } from './farm-stand'
import type { SkyLight } from './sky'

type Site = 'astun' | 'hraun'
type Vertex = [x: number, y: number, z: number, u: number, v: number]
const sides = [-1, 1]

// The folded sheets, glass and limewash share a single filtered noise tile.
// Coordinates follow each face in metres except on the individual panes.
function finish(light: SkyLight) {
  const map = farmGrain(3791)
  const material = new T.MeshLambertMaterial({ map, vertexColors: true })
  material.customProgramCacheKey = () => 'barn-sheets'
  material.onBeforeCompile = shader => {
    shader.uniforms.rain = { value: light === 'rain' ? 1 : 0 }
    shader.uniforms.skyGlass = { value: new T.Color(light === 'day' ? 0xa6ceec : light === 'sunset' ? 0xffbf9e
      : light === 'rain' ? 0x94acbc : 0x6889b6) }
    shader.vertexShader = 'attribute vec2 panel; varying vec2 vPanel;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPanel = panel;')
    shader.fragmentShader = 'uniform float rain; uniform vec3 skyGlass; varying vec2 vPanel;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <opaque_fragment>', paint + '\n#include <opaque_fragment>')
  }
  return material
}

const paint = /* glsl */ `
  vec2 st = vMapUv;
  float fleck = texture2D(map, st * .31).r - .5;
  float streak = texture2D(map, st * vec2(.078,.005)).r - .5;
  float wash = texture2D(map, st * vec2(.008,.011)).r - .5;
  vec3 eye = normalize(vViewPosition);
  float grazing = 1. - abs(dot(normal,eye));
  float pixel = max(.003, fwidth(st.x));
  if (vPanel.x < .5) {
    // Soft rain tracks below the eaves and darker, splashed plaster at grade.
    float foot = 1. - smoothstep(.0, .63 + .48 * wash + .27 * streak, st.y);
    float soffit = smoothstep(vPanel.y-.6, vPanel.y+.02, st.y);
    float rough = texture2D(map,st * .036).r - .5;
    float scuff = smoothstep(.13,.39, wash * .49 - rough * .29 + fleck * .38);
    float damp = smoothstep(.3,.58,.36*rough + .64*wash + .41*streak + .36*foot);
    outgoingLight *= max(.22,1. + .16 * wash + (.113 + .064 * rain) * streak + .09 * rough + .1 * fleck
      - .34 * foot - .31 * soffit - .27 * scuff - .16 * damp);
    outgoingLight *= mix(vec3(1.),vec3(.9,.89,.74),foot);
  } else if (vPanel.x < 1.5) {
    // Fine corrugation fades first. At road distance the overlap, bleached
    // sheet edges and broader variations in the oxide paint still read.
    float p = st.x / .91;
    float seam = abs(fract(p+.5)-.5);
    float rib = sin(62.83185*p) * (1.-smoothstep(.012,.054,pixel));
    float join = (1.-smoothstep(.0,.031+pixel,seam)) * min(1.,.05/pixel);
    float sheet = texture2D(map,vec2((floor(p)+.5)/128.,.31)).r - .5;
    float fade = smoothstep(.19,.57,.76*wash + .29*streak + .23*fleck);
    // Local wear near the eastern end of the southern slope at Hraun.
    vec2 wear = abs(st - vec2(7.77,3.4)) * vec2(1.86,.65);
    fade += vPanel.y * (1.-smoothstep(.58,1.18,max(wear.x,wear.y) + .4*fleck + .4*streak));
    float shine = (.048+.18*rain) * grazing * grazing * (.94+.57*sheet+.62*rib);
    outgoingLight *= 1. + .17*sheet + .1*streak + .15*wash + .09*fleck + .19*rib;
    outgoingLight += skyGlass*shine + vec3(.16,.158,.149)*fade;
    outgoingLight *= 1. - .33*join;
  } else if (vPanel.x < 2.5) {
    vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float cloud = texture2D(map,ray.xy*.19 + .09*ray.zz).r;
    float sky = smoothstep(-.14,.31,ray.y + .09*cloud);
    vec2 edge = min(st,1.-st);
    float reveal = smoothstep(.0,.13,min(edge.x,edge.y));
    outgoingLight = vec3(.006,.012,.014) + skyGlass * (.026 + .19*sky + .18*grazing*grazing)
      * (.62 + .43*cloud + .13*fleck + rain*.22*streak);
    outgoingLight *= (.54+.46*reveal) * (1.-.62*(1.-smoothstep(0.,.032+pixel,abs(st.x-.5)))*min(1.,.042/pixel));
  } else if (vPanel.x < 3.5) {
    float joint = abs(fract(st.x/.17+.5)-.5);
    float planks = (1.-smoothstep(.0,.08+pixel,joint)) * (1.-smoothstep(.015,.1,pixel));
    float dry = smoothstep(.0,.55,st.y);
    outgoingLight *= (.68+.32*dry)*(1.+.36*streak+.16*wash+.12*fleck-.36*planks);
    outgoingLight += skyGlass * (.005 + .012 * rain) * (dry + .33*streak - .42*planks);
  } else {
    // Recess in the tall end bay. Soft indirect light reaches the threshold.
    outgoingLight = vec3(.007,.011,.014) * (1. + .16*wash + .22*streak)
      + skyGlass * .055 * (1. - smoothstep(.0,.37,st.y));
  }
`

// Assemble the neighbouring Hraun roofs into one local draw. All structural
// parts remain in FarmKit's shared batches and its distant valley silhouettes.
class Skin {
  private points: number[] = []
  private colors: number[] = []
  private panels: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  private geometry = new T.BufferGeometry()
  private tint = new T.Color()

  constructor(p: Frame, site: Site) {
    const skin = new T.Mesh(this.geometry, finish(p.kit.light))
    skin.name = site === 'astun' ? 'Ástún · barn' : 'Hraun · barn'
    const lod = new T.LOD()
    lod.position.copy(p.origin)
    skin.position.copy(p.origin).negate()
    lod.addLevel(skin, 0)
    lod.addLevel(new T.Object3D(), 190, .08)
    p.kit.add(lod)
  }

  face(p: Frame, tint: number, kind: 0|1|2|3|4, h: number, ...corners: Vertex[]) {
    const base = this.points.length/3
    this.tint.setHex(tint)
    for (const [x,y,z,u,v] of corners) {
      const q = p.point(x,y,z)
      this.points.push(q.x,q.y,q.z)
      this.colors.push(this.tint.r,this.tint.g,this.tint.b)
      this.panels.push(kind,h)
      // Offset the limewash pattern independently on each wall.
      this.uv.push(kind === 0 ? u + base * .713 : u, v)
    }
    this.indices.push(base,base+1,base+2)
    if (corners.length === 4) this.indices.push(base,base+2,base+3)
  }

  update() {
    this.geometry.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
    this.geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    this.geometry.setAttribute('panel',new T.Float32BufferAttribute(this.panels,2))
    this.geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    this.geometry.setIndex(this.indices)
    this.geometry.deleteAttribute('normal')
    fastNormals(this.geometry)
  }
}

const batches = new WeakMap<FarmKit, Partial<Record<Site,Skin>>>()

// From the south the taller wing shows a dark opening flanked by grey panels
// in a pale lintel and jambs. The depth and exact door widths are estimates.
function endBay(end: Frame, skin: Skin, w: number, h: number) {
  const bay = .2 * w, high = h - .87, sidePanel = w/2 - bay - .43
  const white = 0xe5e6dc
  end.box(0x15202a,0,high/2,.043,2*bay+.2,high,.12)
  skin.face(end,0x15202a,4,0,
    [-bay,0,.123,0,0],[bay,0,.123,1,0],[bay,high,.123,1,1],[-bay,high,.123,0,1])
  end.box(0x888884,0,.053,.17,2*bay,.106,.17)
  end.box(white,0,high+.13,.114,w,.29,.267)
  end.box(0x576363,0,high-.04,.139,w-.4,.105,.212)
  for (const s of sides) {
    const f = end.at(s * (bay + sidePanel/2 + .16),0,0)
    const x = sidePanel/2
    f.box(0x898987,0,high/2,.069,sidePanel,high,.172)
    skin.face(f,0x898987,3,high,[-x,0,.175,0,0],[x,0,.175,sidePanel,0],
      [x,high,.175,sidePanel,high],[-x,high,.175,0,high])
    end.box(white,s*(bay+.08),high/2,.12,.165,high,.246)
    end.box(white,s*(w/2-.135),high/2,.112,.27,high,.235)
  }
}

// The low, broad red barn runs east–west. The adjoining, taller cross-wing
// has its own mapped north–south footprint, with paler sheets to the west.
export function barn(p: Frame, w: number, d: number, h: number, site: Site) {
  if (standBarn(p, buildingModel(site + 'Barn', w, d), w, d, w < 10 && site === 'hraun' ? [1.4, d / 2 + 2, 6, 6, .18] : [1.6, d / 2 + 2.2, 6.4, 6, .2])) return
  const astun = site === 'astun'
  const wing = !astun && w < 10
  const main = !astun && !wing
  // Its relative height is estimated from the southern view. The original
  // parcel handles the grade and horizontal placement for each wing.
  if (wing) h = 5.75
  let batch = batches.get(p.kit)
  if (!batch) {
    batch = {}
    batches.set(p.kit, batch)
  }
  const skin = batch[site] ??= new Skin(p,site)

  const wall = astun ? 0xe0dbca : 0xe8e7dc
  const oxide = astun ? 0xd88778 : wing ? 0xbd6854 : 0xa44840
  const edge = 0x6c7779, trim = 0xc2c6bf
  const rise = Math.min(2.5,w*.24)
  const angle = Math.atan2(rise,w/2), span = w/2+.22, slope = span/Math.cos(angle)
  const gable = main ? 0x596054 : wing ? 0x5d4237 : wall
  p.shade(w+4,d+4)
  p.box(wall, 0,h/2-.22,0, w,h+.44,d)
  p.shape('gable', gable, 0,h,0, w,rise,d)
  p.box(oxide, 0,h+rise+.145,0, .32,.14,d+.49)

  function opening(f: Frame, width: number, height: number, glass: boolean) {
    const x = width/2, y = height/2
    const color = glass ? 0x17232d : astun ? 0x78483f : 0x242c2c
    const u = glass ? 1 : width, v = glass ? 1 : height
    f.box(edge, 0,0,.033, width+.14,height+.15,.087)
    f.box(color, 0,0,.09, width,height,.064)
    skin.face(f,color,glass ? 2 : 3,height,
      [-x,-y,.142,0,0],[x,-y,.142,u,0],[x,y,.142,u,v],[-x,y,.142,0,v])
    if (glass) {
      f.box(trim, 0,-y-.06,.091, width+.22,.083,.23)
    } else {
      f.box(edge, 0,y+.063,.103, width+.27,.11,.26)
      if (width > 2) f.box(0x474641, 0,0,.155, .064,height,.048)
      f.box(0x9e9d91, width > 2 ? .11 : x-.1,.02,.16, .049,.27,.057)
    }
  }

  for (const s of sides) {
    const roof = wing && s > 0 ? 0xb0b7b5 : oxide
    const flank = p.at(s*w/2,0,0,s*Math.PI/2)
    const end = p.at(0,0,s*d/2,s > 0 ? 0 : Math.PI)
    const m = d/2+.23, eave = h-.22*Math.tan(angle)
    p.box(roof,s*span/2,(h+rise+eave)/2+.04,0,slope,.145,2*m,-s*angle)
    p.box(edge,s*(span-.065),eave-.045,0,.127,.15,2*m)
    end.box(trim,0,h-.02,.052,w+.08,.13,.115)
    const top = h+rise+.04+.0725/Math.cos(angle)+.018
    const low = top-rise-.22*Math.tan(angle)
    skin.face(flank,roof,1,main && s < 0 ? 1 : 0,
      [-m,low,.22,-m,0],[m,low,.22,m,0],[m,top,-w/2,m,slope],[-m,top,-w/2,-m,slope])
    skin.face(flank,wall,0,h,
      [-d/2,-.22,.018,-d/2,-.22],[d/2,-.22,.018,d/2,-.22],[d/2,h,.018,d/2,h],[-d/2,h,.018,-d/2,h])
    skin.face(end,wall,0,h,
      [-w/2,-.22,.018,-w/2,-.22],[w/2,-.22,.018,w/2,-.22],[w/2,h,.018,w/2,h],[-w/2,h,.018,-w/2,h])
    skin.face(end,gable,3,rise,[-w/2,h,.018,0,0],[w/2,h,.018,w,0],[0,h+rise,.018,w/2,rise])
    if (wing) {
      if (s < 0) endBay(end,skin,w,h)
    } else if (main) {
      // Five small high lights at the west of the south wall. The less
      // documented rear repeats the same rhythm as a visual approximation.
      for (let i = 0; i < 5; i++) opening(flank.at(-s*d*(.116+.103*i-.5),h-.78,0),1.08,.72,true)
      for (const j of sides) opening(flank.at(j*(d/2-.93),1.23,0),1.12,2.51,false)
    } else {
      // Retain the earlier model's opening layout where only the roof is known.
      if (s > 0) opening(end.at(0,1.3,0),3.2,2.65,false)
      for (let i = 0; i < 4; i++) opening(flank.at((i-1.5)*d/4,h*.65,0),1.42,.55,true)
    }
  }
  if (main) {
    p.box(0x573532,0,h+rise+.31,0,1.21,.54,3.28)
    p.box(0xb55342,0,h+rise+.61,0,1.49,.14,3.59)
  }
  skin.update()
}
