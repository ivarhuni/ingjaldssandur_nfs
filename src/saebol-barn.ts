import { fastNormals } from './fast-normals'
import * as T from 'three'
import { farmGrain } from './farm-grain'
import type { FarmKit, Frame } from './farm-kit'
import { buildingModel, standBarn } from './farm-stand'

const signs = [-1,1]
const reveal = 0x3e4445
type Surface = [plaster: 0, eaveHeight: number] | [metal: 1, oxidation: number] | [recess: 2, halfWidth: number]
type Point = [x:number, y:number, z:number, u:number, v:number]

// The 2020 seaward view shows a much cleaner silver roof on the long range
// than on the short wings. Keep the granular plaster and the broad runoff
// stains visible long after individual corrugations have fallen below a pixel.
function zinc(wet: boolean) {
  const material = new T.MeshLambertMaterial({map:farmGrain(8609),vertexColors:true})
  material.customProgramCacheKey = () => 'saebol-zinc'
  material.onBeforeCompile = shader => {
    shader.uniforms.wet = { value: wet ? 1 : 0 }
    shader.vertexShader = 'attribute vec2 surface; varying vec2 vSurface;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurface = surface;')
    shader.fragmentShader = 'uniform float wet; varying vec2 vSurface;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec2 st = vMapUv;
        float pixel = max(.004,fwidth(st.x));
        float speck = texture2D(map,st*.44).r-.5;
        float runs = texture2D(map,st*vec2(.094,.005)).r-.5;
        float scaleNoise = texture2D(map,st*vec2(.021,.029)).r-.5;
        float wash = texture2D(map,st*vec2(.004,.008)).r-.5;
        float rough = .48*runs+.62*wash+.32*scaleNoise+.25*speck;
        float foot = 1.-smoothstep(.08,.75+.26*rough,st.y);
        float eave = smoothstep(vSurface.y-.61,vSurface.y+.02,st.y);
        float sky = 1.-abs(dot(normalize(vViewPosition),normal));
        if(vSurface.x < .5) {
          float stain = smoothstep(.07,.46,.85*rough+.22*foot+.14*eave);
          outgoingLight *= .96+.18*speck+.27*scaleNoise+.15*runs+.28*wash-.34*foot-.36*eave;
          outgoingLight *= mix(vec3(1.),vec3(.53,.58,.56),stain);
        } else if (vSurface.x < 1.5) {
          float sheet = st.x/.915;
          float band = texture2D(map,vec2((floor(sheet)+.5)/128.,.64)).r-.5;
          float seam = abs(fract(sheet+.5)-.5);
          float cover = 1.-smoothstep(.15,.55,pixel);
          float rib = sin(sheet*62.83185)*(1.-smoothstep(.014,.051,pixel));
          float lap = (1.-smoothstep(0.,.026+pixel,seam))*min(1.,.043/pixel);
          float oxide = smoothstep(.23,.51,rough+.52*band*cover+.38*vSurface.y)*min(1.,vSurface.y*3.);
          outgoingLight *= 1.+.13*speck+.21*runs+.16*scaleNoise+.14*wash+.18*rib+(.24*band-.45*lap)*cover;
          outgoingLight *= mix(vec3(1.),vec3(.62,.29,.17),oxide);
          outgoingLight += vec3(.8,.91,1.)*(.043+.113*wet)*sky*sky*(1.+.54*rib-.67*oxide);
        } else {
          // Sunless recess with a small amount of bounced light at the sill.
          float side = smoothstep(.0,.19,vSurface.y-abs(st.x));
          float light = .26+.6*side+.16*wash+.11*scaleNoise+.06*speck;
          float spill = 1.-smoothstep(.04,.38+.17*rough,st.y);
          outgoingLight = (.1*outgoingLight+vec3(.006,.008,.011)+vec3(.018,.017,.013)*spill)*light;
        }
        #include <opaque_fragment>
      `)
  }
  return material
}

// The roofs, walls and dark openings share a single, range-limited pass.
// The silhouette, door reveals and flashings use the farm's shared batches.
class Sheets {
  private positions: number[] = []
  private tints: number[] = []
  private uv: number[] = []
  private surfaces: number[] = []
  private indices: number[] = []
  private geometry = new T.BufferGeometry()

  constructor(p: Frame) {
    const mesh = new T.Mesh(this.geometry,zinc(p.kit.light === 'rain'))
    mesh.name = 'Sæból · zinc'
    const lod = new T.LOD()
    lod.position.copy(p.origin)
    mesh.position.copy(p.origin).negate()
    lod.addLevel(mesh,0)
    lod.addLevel(new T.Object3D(),205,.07)
    p.kit.add(lod)
  }

  face(p: Frame, tint: number, surface: Surface, ...corners: Point[]) {
    const base = this.positions.length/3, color = new T.Color(tint)
    for (const [x,y,z,u,v] of corners) {
      const q = p.point(x,y,z)
      this.positions.push(q.x,q.y,q.z)
      this.tints.push(color.r,color.g,color.b)
      this.uv.push(surface[0] === 2 ? u : u+base*.915,v)
      this.surfaces.push(...surface)
    }
    this.indices.push(base,base+1,base+2)
    if (corners.length === 4) this.indices.push(base,base+2,base+3)
  }

  update() {
    const g = this.geometry
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.tints,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('surface',new T.Float32BufferAttribute(this.surfaces,2))
    g.setIndex(this.indices)
    g.deleteAttribute('normal')
    fastNormals(g)
  }
}
const batches = new WeakMap<FarmKit,Sheets>()

function wall(p: Frame, skin: Sheets, w: number, h: number, tint: number) {
  const x = w/2
  skin.face(p,tint,[0,h],[-x,-.32,.027,0,-.32],[x,-.32,.027,w,-.32],[x,h,.027,w,h],[-x,h,.027,0,h])
}

// Recesses are dark even in polar daylight. The broad yard opening has a
// raised sill, unlike the two bays under the main western gable.
function opening(skin: Sheets | null, p: Frame, w: number, h: number, tint: number, frame = 0xbebbb1) {
  p.box(tint,0,h/2,.06,w,h,.06)
  const x = w/2
  skin?.face(p,tint,[2,x],[-x,0,.108,-x,0],[x,0,.108,x,0],[x,h-.13,.108,x,h],[-x,h-.13,.108,-x,h])
  p.box(0x473f39,0,h-.065,.13,w,.13,.17)
  for (const s of signs) p.box(frame,s*(w/2+.069),h/2,.105,.14,h,.29)
  p.box(0x9b988d,0,.008,.15,w+.31,.11,.3)
}

// The narrow bay and larger double door have unequal widths. The pale door
// is closed here, as in the 2011 WNW photograph, with a dark inset wicket.
function doors(p: Frame, skin: Sheets, w: number, h: number) {
  const high = h-.26
  opening(skin,p.at(-w*.394,0,0),w*.15,high,0x302d2b)
  const x = w*.22, f = p.at(.039*w,0,.04)
  opening(null,f,2*x,high,0xb8aa99,0x5c4a42)
  skin.face(f,0xc0b2a3,[1,.33],[-x,0,.12,0,0],[x,0,.12,2*x,0],[x,high-.14,.12,2*x,high],[-x,high-.14,.12,0,high])
  f.box(0x716256,0,high/2,.149,.067,high,.055)
  opening(skin,f.at(x-.96,0,.112),1.02,1.95,0x302f2d,0x81634e)
  for (const s of signs) f.box(0x6d695e,s*(x+.84),high-.59,.075,1.12,.96,.099)
  p.box(0xb3b0a5,0,h-.1,.137,w,.24,.31)
}

function easternWall(p: Frame, skin: Sheets, h: number) {
  for (const x of [-6.53,1.86]) {
    p.box(0x4f5351,x,h-.91,.061,.91,1.44,.1)
    p.box(0x222827,x,h-.44,.137,.91,.47,.069)
    p.box(0xc6c4bb,x,h-1.61,.14,1.1,.114,.264)
  }
  opening(skin,p.at(6.46,0,0),1.31,h-.14,0x33312e,0xb5b4a8)
  p.box(0xa2917f,-1.32,h/2,.072,.81,h,.18)
  p.box(0xdbcab1,-1.32,h/2,.135,.59,h,.31)
  // Small hood over the dark throat that rises through the rusty roof.
  const vent = p.at(-1.37,0,-3.78)
  vent.box(0x938575,0,h+1.33,0,.96,2.35,.89)
  vent.box(0x413c36,0,h+2.24,.458,.62,.51,.081)
  vent.shape('gable',0x9d9b87,0,h+2.54,0,1.31,.62,1.23)
}

// The seaward eave breaks to a shallower pitch above a low side bay.
function leanTo(p: Frame, skin: Sheets, w: number, d: number, h: number) {
  const rise = .69, half = d/2, length = half+.22
  const roof = 0xbcc4c6, concrete = 0x939895
  const a = Math.atan(rise/w), width = w+.23
  p.box(concrete,0,(h-.35)/2,0,w,h+.35,d)
  p.box(roof,.115,h+rise/2+.052-.115*rise/w,0,width/Math.cos(a),.14,d+.44,-a)
  const flank = p.at(w/2,0,0,Math.PI/2)
  wall(flank,skin,d,h,concrete)
  skin.face(flank,roof,[1,0],
    [-length,h+.149-.23*rise/w,.23,0,0],[length,h+.149-.23*rise/w,.23,2*length,0],
    [length,h+rise+.149,-w,2*length,width],[-length,h+rise+.149,-w,0,width])
  flank.box(reveal,0,h-.07,.17,d+.44,.19,.16)
  for (const x of [-half+.09,-half*.43,half*.79,half-.09]) flank.box(0xaaaaa4,x,h/2,.053,.19,h,.16)
  for (const s of signs) {
    const end = p.at(0,0,s*half,s<0?Math.PI:0)
    wall(end,skin,w,h,concrete)
    skin.face(end,concrete,[0,h+rise],[-w/2,h,.038,0,h],[w/2,h,.038,w,h],[-s*w/2,h+rise,.038,(1-s)*w/2,h+rise])
    end.box(0x98a5a4,s*.115,h+rise/2+.024,.223,width/Math.cos(a),.18,.092,-s*a)
    if(s<0) opening(skin,end,w-.53,h-.17,0x373e3e)
  }
}

function range(p: Frame, skin: Sheets, w: number, d: number, h: number, rise: number, part: 'main'|'east'|'yard') {
  const main = part==='main', east = part==='east'
  const metal = east ? 0xaa6a55 : 0x996457
  const lime = main ? 0xb6b6ae : east ? 0xc8c5b9 : 0xc4c4be
  const slope = rise/(w/2), angle = Math.atan(slope), half = w/2+.23, length = d/2+.21
  const peak = h+rise, eave = h-.23*slope, top = peak+.05+.098/Math.cos(angle)
  p.box(lime,0,(h-.35)/2,0,w,h+.35,d)
  p.shape('gable',main ? 0x8c8c85 : lime,0,h,0,w,rise,d)
  for (const s of signs) {
    const flank = p.at(s*w/2,0,0,s*Math.PI/2)
    const end = p.at(0,0,s*d/2,s>0 ? 0 : Math.PI)
    wall(flank,skin,d,h,lime)
    wall(end,skin,w,h,lime)
    const x = w/2
    skin.face(end,main?0x959991:lime,[1,.4],[-x,h,.041,-x,0],[x,h,.041,x,0],[0,peak,.041,0,rise])
    end.box(reveal,0,h+.02,.068,w,.085,.1)
    for (const sign of signs) {
      end.box(0xc2c0b8,sign*(x-.083),h/2,.015,.21,h+.05,.15)
      end.box(0xaab0af,sign*half/2,(peak+eave)/2+.035,.21,half/Math.cos(angle),.235,.117,-sign*angle)
    }
    if (main && s<0) {
      doors(end,skin,w,h)
      skin.face(end,0x434644,[1,.19],[-.36*x,h+rise*.64,.058,0,0],[.36*x,h+rise*.64,.058,.72*x,0],[0,peak,.058,.36*x,rise*.36])
    }
    if (east && s<0) easternWall(flank,skin,h)
    if (east && s>0) {
      opening(skin,end.at(0,.017,0),.99,2.29,0x62645e)
      end.box(0x444545,0,h-.27,.089,1.17,.47,.14)
    }
    if (part==='yard' && s<0) opening(skin,flank.at(-1,.85,0),5.57,h-1.01,0x151718)

    const width = half/Math.cos(angle), silver = main || (east && s>0)
    const sheet = silver ? 0xbcc4c6 : metal
    p.box(sheet,s*half/2,(peak+eave)/2+.05,0,width,.14,length*2,-s*angle)
    skin.face(flank,sheet,[1,silver ? 0 : east ? .67 : .26],
      [-length,top-half*slope,.23,0,0],[length,top-half*slope,.23,length*2,0],
      [length,top,-x,length*2,width],[-length,top,-x,0,width])
    // Newer sheets stand out among the older oxide finish of the yard roof.
    if (east && s<0) for (const [u,size] of [[-5.92,.46],[-2.22,1.33],[4.39,2.11]]) {
      const x1 = u-size/2, x2 = u+size/2
      skin.face(flank,0xd1c8b5,[1,.43],[x1,top-half*slope+.026,.23,0,0],[x2,top-half*slope+.026,.23,size,0],
        [x2,top+.026,-x,size,width],[x1,top+.026,-x,0,width])
    }
    flank.box(reveal,0,eave-.05,.17,d+.43,.22,.155)
    flank.box(0x8a9494,0,eave+.044,.256,d+.45,.12,.074)
  }
  p.box(0x919b9d,0,top-.036,0,.38,.158,2*length+.08)
}

export function saebolBarn(p: Frame, w: number, d: number, h: number) {
  if (standBarn(p, buildingModel('zinc', w, d), w, d, ...d > w ? [[1, -d / 2 - 2.2, 7, 6.5, .2], [0, d / 2 + 2, 8, 5, .1]] as const : [[-.6, d / 2 + 2.2, 7.5, 6.5, .22]] as const)) return
  let skin = batches.get(p.kit)
  if (!skin) batches.set(p.kit,skin = new Sheets(p))
  p.shade(w+4,d+4)
  if (d>w) {
    // The lower cross ridge at the eastern end stays within the mapped block.
    const cross = 8.8, side = 4.26
    range(p.at(-side/2,0,-cross/2),skin,w-side,d-cross,h-.41,2.38,'main')
    leanTo(p.at((w-side)/2,0,-cross/2),skin,side,d-cross,h-1.1)
    range(p.at(0,0,(d-cross)/2,Math.PI/2),skin,cross,w,h-.49,1.19,'east')
  } else {
    // The short southern range runs perpendicular to the long roof.
    range(p.at(0,0,0,Math.PI/2),skin,d,w,h+1.95,1.45,'yard')
  }
  skin.update()
}
