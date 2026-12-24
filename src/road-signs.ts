import * as THREE from 'three'
import { paintWord } from './wordmark'

type Ink = CanvasRenderingContext2D

function canvas(width: number, height: number, print: (ctx: Ink) => void) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  const ctx = surface.getContext('2d')!
  print(ctx)
  const map = new THREE.CanvasTexture(surface)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function polygon(ctx: Ink, fill: string, points: number[]) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

const red = '#ff3c13', white = '#f0fbfa', ink = '#07121f'

export function gantryFace() {
  return canvas(2048, 256, ctx => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 2048, 256)
    for (const side of [1, -1]) {
      ctx.save()
      if (side === -1) { ctx.translate(2048, 256); ctx.rotate(Math.PI) }
      ctx.scale(.46,1)
      polygon(ctx, '#a02112', [0, 0, 425, 0, 332, 256, 0, 256])
      polygon(ctx, red, [0, 0, 368, 0, 270, 256, 0, 256])
      // Stepped basalt rim and the opposing valley slope.
      polygon(ctx, ink, [16,35,82,44,98,71,143,77,160,101,210,113,
        227,153,254,168,278,194,292,256,16,256])
      polygon(ctx, '#47616c', [16,117,76,136,93,156,165,179,212,211,
        257,226,271,256,16,256])
      ctx.fillStyle = white
      ctx.fillRect(0, 0, 16, 256)
      ctx.fillStyle = '#5ff1ec'
      ctx.fillRect(56, 233, 121, 5)
      ctx.restore()
    }
    for (let i = 0; i < 109; ++i) {
      ctx.fillStyle = i % 5 ? '#314355' : '#627182'
      ctx.fillRect(214 + 15 * i, 19, 3, i % 5 ? 4 : 10)
      ctx.fillRect(214 + 15 * i, 232, 3, i % 5 ? 4 : 10)
    }
    // One long line keeps the lettering clear of the starting lights below.
    paintWord(ctx, 'NEED', 220, 58, 253, 140, white)
    paintWord(ctx, 'FOR', 477, 81, 160, 117, white)
    paintWord(ctx, 'SPEED:', 643, 58, 349, 140, white)
    paintWord(ctx, 'INGJALDSSANDUR', 1010, 50, 823, 156, '#ff6038')
  })
}

export function bannerFace() {
  return canvas(1024, 256, ctx => {
    ctx.fillStyle = red
    ctx.fillRect(0, 0, 1024, 256)
    ctx.fillStyle = '#c42316'
    ctx.fillRect(0, 0, 1024, 22)
    polygon(ctx, ink, [0, 0, 238, 0, 152, 256, 0, 256])
    for (let x = 70; x < 207; x += 46) {
      polygon(ctx, white, [x, 55, x + 27, 55, x - 17, 201, x - 44, 201])
    }
    paintWord(ctx, 'INGJALDSSANDUR', 238, 63, 728, 142, ink)
    ctx.fillStyle = white
    ctx.fillRect(989, 0, 10, 256)
  })
}

// A thin rolled edge, gasket and washers on the race equipment. The arrow
// panels turn through 180 degrees on left bends, so keep the fixings paired.
function racePanel(ctx: Ink, kind: 'circuit' | 'stage' | 'distance') {
  const width = kind === 'stage' ? 256 : 512
  const rim = kind === 'distance' ? 9 : 6
  const glint = ctx.createRadialGradient(width * .45, 96, 16, width / 2, 128, Math.hypot(width / 2, 128))
  glint.addColorStop(0, kind === 'distance' ? '#ffffff23' : '#ffffea0a')
  glint.addColorStop(.66, 'rgba(255,255,255,0)')
  glint.addColorStop(1, 'rgba(5,13,23,.16)')
  ctx.fillStyle = glint
  ctx.fillRect(rim, rim, width - 2 * rim, 256 - 2 * rim)

  // Sparse glass beads in the print. An irregular pattern avoids forming
  // stripes when the sign is only a few dozen pixels across.
  let seed = 947
  for (const color of ['#f4fcff2b', '#1b253527']) {
    ctx.fillStyle = color
    for (let i = 0; i < width / 2; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      ctx.fillRect(10 + seed % (width - 20), 10 + (seed >>> 16) % 236, i % 5 ? 1 : 2, 1)
    }
  }

  ctx.strokeStyle = kind === 'circuit' ? '#b2bec1' : '#364352'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, width - 2, 254)
  ctx.strokeStyle = '#020914b3'
  ctx.lineWidth = 3
  ctx.strokeRect(rim + 1.5, rim + 1.5, width - 2 * rim - 3, 253 - 2 * rim)
  ctx.strokeStyle = '#c7d1d54d'
  ctx.lineWidth = 1
  ctx.strokeRect(rim + 3.5, rim + 3.5, width - 2 * rim - 7, 249 - 2 * rim)

  // Line up the removable distance boards' fasteners with the two uprights.
  const dx = kind === 'distance' ? 92 : 21, dy = kind === 'distance' ? 26 : 36
  for (const x of [dx, width - dx]) {
    for (const y of [dy, 256 - dy]) {
      for (const [r, fill] of [[7, '#050e1c96'], [5.6, '#a9b6bc'], [4, '#374555']] as const) {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = fill
        ctx.fill()
      }
      polygon(ctx, '#e9eeed', [x-3,y, x-1.5,y-3, x+1.5,y-3, x+3,y, x+1.5,y+2, x-1.5,y+2])
    }
  }
}

/** From this curvature on arrow boards stand along the outside of a bend, so many metres from the edge of the road and up to so many over it. */
export const turnBoard = {gravel: .0049, paved: .004, out: 1.77, top: 2.1} as const

// Let each panel, post and flare resolve together on the approach.
// Keep the full 160 m approach (over three seconds at 185 km/h).
export function fadeTurnBoards(material: THREE.Material, firstTurn: number) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-turn-boards'
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer)
    shader.uniforms.firstTurn = { value: firstTurn }
    shader.vertexShader = 'uniform float firstTurn;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', /* glsl */ `
        if (float(gl_InstanceID) >= firstTurn) {
          float rangeToTurn = length((modelViewMatrix * instanceMatrix[3]).xyz);
          float clarity = 1. - smoothstep(160.,290.,rangeToTurn);
          #ifdef USE_MAP
            vColor.rgb *= clarity * clarity;
          #endif
          // Shrink the entire sign after dimming to avoid a flashing pinprick.
          transformed *= smoothstep(0.,.56,clarity);
        }
        #include <project_vertex>
      `)
  }
}

export function chevronFace(stage = false) {
  return canvas(512, 256, ctx => {
    // The stage uses one yellow arrow on a square. Stretch its print here
    // so the slot and mip chain stay the same as on the wider circuit signs.
    if (stage) ctx.scale(2, 1)
    const width = stage ? 256 : 512
    ctx.fillStyle = stage ? ink : white
    ctx.fillRect(0, 0, width, 256)
    ctx.fillStyle = ink
    ctx.fillRect(6, 6, width - 12, 244)
    const top = stage ? 10 : 21, bottom = 256 - top
    const arm = stage ? 105 : 80, rake = stage ? 114 : 67
    for (const x of stage ? [17] : [26, 178, 330]) {
      const heel = x + arm, tip = heel + rake
      polygon(ctx, stage ? '#ffbf19' : '#ff5317',
        [x,top, heel,top, tip,128, heel,bottom, x,bottom, x+rake,128])
      polygon(ctx, stage ? '#ffdf61' : '#ff8239',
        [x,top, heel,top, tip,128, tip-5,128, heel-2,top+4, x+4,top+4])
      polygon(ctx, stage ? '#c6840f' : '#cb390e',
        [tip,128, heel,bottom, x,bottom, x+4,bottom-4, heel-2,bottom-4, tip-5,128])
    }
    ctx.fillStyle = '#0109127a'
    ctx.fillRect(6, 127, width - 12, 2)
    ctx.fillStyle = '#d2d9d433'
    ctx.fillRect(6, 129, width - 12, 1)
    racePanel(ctx, stage ? 'stage' : 'circuit')
  })
}

// A single atlas for the three removable braking boards beside the strip.
export function brakingFaces() {
  return canvas(512, 768, ctx => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 512, 768)
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 201px Arial, sans-serif'
    for (let i = 3; i >= 1; --i) {
      ctx.fillStyle = white
      ctx.fillRect(9, 9, 494, 238)
      polygon(ctx, red, [9, 9, 147, 9, 73, 247, 9, 247])
      polygon(ctx, '#b32b14', [141,9, 147,9, 73,247, 67,247])
      polygon(ctx, '#b7c2c7', [147,9, 150,9, 76,247, 73,247])
      racePanel(ctx, 'distance')
      // Keep the opaque number and count marks clear of the reflective grain.
      ctx.fillStyle = ink
      ctx.fillText(String(i * 50), 305, 201, 326)
      for (let j = 0; j < i; j++) {
        const x = 89 - j * 20, y = 52 + j * 65
        polygon(ctx, ink, [x, y, x + 29, y, x + 13, y + 47, x - 16, y + 47])
      }
      ctx.translate(0, 256)
    }
  })
}

// Each race-made locality board identifies the type of place without
// introducing another arrow at the edge of the racing line.
export function localityFace(name: string, symbol: 'roof' | 'ridge' | 'river' | 'airfield') {
  const river = symbol === 'river'
  const foreground = river ? '#f2fbff' : '#ffdf61'
  return canvas(1024, 256, ctx => {
    ctx.fillStyle = river ? '#126396' : '#094583'
    ctx.fillRect(0, 0, 1024, 256)
    ctx.strokeStyle = ctx.fillStyle = foreground
    ctx.lineWidth = 9
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.roundRect(14, 14, 996, 228, 17)
    ctx.stroke()
    ctx.save()
    ctx.translate(137, 130)
    if (symbol === 'river') {
      ctx.lineWidth = 14
      for (const y of [-30, 10, 50]) {
        ctx.beginPath()
        ctx.moveTo(-72, y)
        ctx.bezierCurveTo(-51, y - 45, 8, y + 33, 72, y - 18)
        ctx.stroke()
      }
    } else if (symbol === 'airfield') {
      // Overhead view of a small, straight-wing propeller aircraft.
      ctx.rotate(Math.PI / 5)
      polygon(ctx, foreground, [-9,-69, 9,-69, 14,-60, 14,-33, 81,-24, 86,-17, 86,0,
        13,-3, 6,51, 34,57, 38,69, 3,68, 0,77, -3,68, -38,69, -34,57, -6,51,
        -13,-3, -86,0, -86,-17, -81,-24, -14,-33, -14,-60])
      ctx.fillRect(-33, -79, 66, 6)
      ctx.fillRect(-4, -83, 8, 15)
    } else if (symbol === 'roof') {
      polygon(ctx, foreground, [-83,-8, 0,-68, 44,-36, 44,-54, 60,-54, 60,-25,
        83,-8, 83,4, 0,-52, -83,4])
      polygon(ctx, foreground, [-60,-3, 0,-43, 60,-3, 60,59, 15,59, 15,12, -15,12, -15,59, -60,59])
    } else {
      polygon(ctx, foreground, [-90,48, -34,-43, 1,-5, 34,-56, 90,48])
      ctx.fillRect(-90, 57, 180, 9)
    }
    ctx.restore()
    ctx.fillRect(246, 50, 5, 156)
    ctx.font = (river ? 'italic ' : '') + 'bold 148px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, 622, 136, 672)
    paintBolts(ctx)
  })
}

function paintBolts(ctx: Ink) {
  for (const x of [36, 988]) {
    ctx.fillStyle = '#232a37'
    ctx.beginPath()
    ctx.arc(x, 129, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#d4d5ce'
    ctx.fillRect(x - 2, 125, 4, 3)
  }
}

export function glare() {
  return canvas(128, 128, ctx => {
    const falloff = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [r, a] of [[0, 1], [0.06, 0.74], [0.24, 0.22], [0.54, 0.055], [1, 0]]) {
      falloff.addColorStop(r, 'rgba(255,255,255,' + a + ')')
    }
    ctx.fillStyle = falloff
    ctx.fillRect(0, 0, 128, 128)
  })
}
