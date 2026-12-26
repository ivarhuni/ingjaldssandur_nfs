// Guðnabúð. See production/sandsheidi.md for the photo and why the real
// shelter, beyond the end of the simulated approach, moves to the grid.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ranged } from './descent-scenery'
import { FarmKit } from './farm-kit'
import { activeGraphics } from './graphics'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'
import type { Track } from './types'

// One opaque atlas for the uneven timber paint, enamel nameboard and trim.
// Only the procedural brush marks vary. The name is a physical inscription.
function paint() {
  if (typeof document === 'undefined') return null
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,512,512)
  ctx.fillStyle = '#252322'
  ctx.font = 'bold 72px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText('GUÐNABÚÐ',256,79,433)
  let state = 22921
  const random = () => (state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296
  for (let i=0; i<2200; i++) {
    ctx.fillStyle = i%3 ? 'rgba(108,78,59,.09)' : 'rgba(82,89,98,.16)'
    ctx.fillRect(4+random()*504,128+random()*384,1+random()*2,2+random()**3*81)
  }
  const map = new T.CanvasTexture(tile)
  map.colorSpace = T.SRGBColorSpace
  return map
}

/** Low has no map of the lamps (lamp-field.ts): there the wall itself is told of the one light that may stand in the hut's window,
    and gives it back in its own colour. xyz is where it stands, w how strongly it burns. */
export const candleOn = (scene: T.Object3D | null | undefined) =>
  ((scene?.getObjectByName('Guðnabúð') as T.Mesh | undefined)?.material as T.Material | undefined)?.userData.candle as { value: T.Vector4 } | undefined
function byCandle(material: T.Material) {
  const candle = material.userData.candle = { value: new T.Vector4(0,0,0,0) }
  material.customProgramCacheKey = () => 'hut-candle'
  material.onBeforeCompile = shader => {
    shader.uniforms.candle = candle
    shader.fragmentShader = 'uniform vec4 candle;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      vec3 candleWay = candle.xyz - cameraPosition + vViewPosition * mat3(viewMatrix);
      float candleFacing = dot(normalize(candleWay),normal * mat3(viewMatrix));
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.54,.20) * candle.w * (.2 + .8 * max(0.,candleFacing)) / (1. + 1.7 * dot(candleWay,candleWay));`)
  }
}

function cabin(afterDark: boolean) {
  const parts: T.BufferGeometry[] = []
  const tint = new T.Color()
  function add(part: T.BufferGeometry, color: number, face?: 'wall' | 'sign') {
    const { uv, position } = part.attributes
    const rgb = new Float32Array(3*position.count)
    for (let i=0; i<position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      if (face === 'wall') uv.setXY(i,.01+.98*u,.025+.7*v)
      else if (face === 'sign') uv.setXY(i,.01+.98*u,.79+.2*v)
      else uv.setXY(i,.02,.88)
      // Keep the windward side chalkier and a dark edge under the eaves.
      tint.setHex(color)
      if (face === 'wall') {
        tint.lerp(new T.Color(0xb9a994),part.attributes.normal.getX(i)<-.5 ? .26 : .02)
        tint.multiplyScalar(.73+.45*Math.sin(Math.PI*v))
      }
      tint.toArray(rgb,i*3)
    }
    part.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts.push(part)
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),color)
  }
  const trim = 0xe7e4d4, tin = 0x939993, dark = 0x35383b
  // Small raised timber box with a shallow corrugated cap. Local +Z faces the road.
  for (const x of [-1,1]) for (const z of [-1,1]) {
    box(0x555250,x*1.18,-.03,z*1.49,.18,.54,.18)
    box(trim,x*1.31,1.43,z*1.64,.068,2.44,.075)
  }
  box(dark,0,.19,0,2.66,.13,3.32)
  add(new T.BoxGeometry(2.62,2.4,3.28,1,4,1).translate(0,1.45,0),0xff5a16,'wall')
  for (const side of [-1,1]) {
    for (let i=-7; i<=7; i++) box(0xd85921,i*.164,1.44,side*1.64,.012,2.36,.02)
    for (let i=-9; i<=9; i++) box(0xd76429,side*1.31,1.44,i*.164,.02,2.36,.012)
  }
  box(tin,0,2.67,0,2.83,.15,3.47)
  box(dark,0,2.76,0,2.91,.06,3.53)
  for (let i=-16; i<=16; i++) box(0x676e73,i*.088,2.798,0,.034,.027,3.52)

  // Left-hand panel door and three narrow panes beneath the nameboard.
  box(0x78726b,-.69,.14,1.83,1.08,.14,.48)
  box(trim,-.69,1.27,1.68,.75,2.04,.08)
  for (let i=0; i<3; i++) box(0xc84c1c,-.69,.61+i*.64,1.72,.6,.54,.026)
  box(dark,-.4,1.25,1.77,.2,.033,.1)
  box(trim,.17,1.59,1.69,.96,1.02,.1)
  for (let i=-1; i<=1; ++i) box(0x283c49,.17+i*.3,1.59,1.74,.25,.9,.03)
  box(tin,.17,1.07,1.73,1.04,.052,.19)
  box(trim,.17,2.25,1.69,.94,.24,.09)
  add(new T.PlaneGeometry(.94,.24).translate(.17,2.25,1.743),trim,'sign')

  // The small blue plaque and its red and white cross are rendered in relief.
  box(tin,.98,1.63,1.69,.42,.54,.08)
  box(0x405ea3,.98,1.63,1.737,.32,.36,.02)
  for (const edge of [true,false]) {
    const width = edge ? .118 : .07, color = edge ? trim : 0xbf2c2d, z = edge ? 1.75 : 1.76
    box(color,.98,1.63,z,width,.34,.012)
    box(color,.98,1.63,z,.3,width,.012)
  }
  // Side vent with a mushroom cap, and the round orange roof marker.
  box(tin,-1.44,2.39,.25,.27,.12,.13)
  add(new T.CylinderGeometry(.071,.071,.72,10).translate(-1.53,2.72,.25),tin)
  add(new T.CylinderGeometry(.052,.14,.072,10).translate(-1.53,3.11,.25),0xffa429)
  add(new T.CylinderGeometry(.114,.05,.16,10).translate(-1.16,2.86,1.46),0xbd3e12)
  add(new T.SphereGeometry(.235,16,10).scale(1,1.12,1).translate(-1.16,3.13,1.46),0xff9d32)
  const mesh = new T.Mesh(mergeGeometries(parts),new T.MeshLambertMaterial({vertexColors:true,map:paint()}))
  mesh.name = 'Guðnabúð'
  if (afterDark && activeGraphics().shader === 'low') byCandle(mesh.material)
  return mesh
}

export function shelterSite(track: Track) {
  const {position: {x, z}, right} = track.at(37)
  return {x: x-8.3*right.x, z: z-8.3*right.z, yaw: Math.atan2(right.x,right.z)-.59}
}

export function sandsheidiShelter(land: ReturnType<typeof terrainFor>, light: SkyLight) {
  const {x, z, yaw} = shelterSite(land.track)
  const kit = new FarmKit(land.height,light,land.time)
  const site = kit.world.ground(x,z,yaw)
  const hut = cabin(light !== 'day')
  hut.position.copy(site.origin)
  hut.rotation.y = site.yaw
  site.shade(4.1,4.76,.72)
  kit.add(hut)
  const sector = ranged(kit.finish(),380)
  sector.name = 'Sandsheiði · Neyðarskýli'
  return sector
}
