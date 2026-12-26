import { AdditiveBlending, DataTexture, Group, LinearFilter, Sprite, SpriteMaterial } from 'three'
import { activeGraphics } from './graphics'
import type { P } from './body-mesh'

// Narrow lens streak plus a soft luminous falloff. One map per vehicle lets
// the renderer release the entire car without any persistent texture cache.
export function lampGlow(shell: Group) {
  const size = 64
  const pixels = new Uint8Array(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + .5) / size * 2 - 1, v = (y + .5) / size * 2 - 1
      const halo = Math.exp(-Math.hypot(u * 6, v * 4))
      const flare = Math.exp(-Math.abs(u * 2.85) - v * v * 330)
      pixels[(x + y * size) * 4 + 3] = Math.min(255, (halo + flare * .43) * 244)
    }
  }
  const map = new DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const common = { map, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }
  const headlights = new SpriteMaterial({ ...common, color: 0x9acaff, opacity: .74 })
  const taillights = new SpriteMaterial({ ...common, color: 0xff1522, opacity: .59 })
  // A tail lens is smaller than the projector and already has a bright
  // physical core. Keep the streak on the lens and the painted shoulder
  // visible through the halo, even with a fully energised filament.
  const focused = activeGraphics().shader === 'high'
  if (focused) taillights.color.setRGB(.69, .007, .016)
  // The glow is in the eye of whoever looks into the lamp. From behind and from
  // beside there is none: it would shine through the body and stand in the air.
  for (const [mat, way] of [[headlights, '-1.'], [taillights, '1.']] as const) {
    mat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `
        vec3 lampWay = ${way} * normalize( modelViewMatrix[ 2 ].xyz ), lampEye = normalize( - modelViewMatrix[ 3 ].xyz );
        mvPosition.xy = mix( modelViewMatrix[ 3 ].xy, mvPosition.xy, smoothstep( .02, .3, dot( lampWay, lampEye ) ) );
        gl_Position = projectionMatrix * mvPosition;`)
    }
    mat.customProgramCacheKey = () => 'lamp-glow' + way
  }
  function add(front: P, rear: P) {
    for (const [i, mat] of [headlights, taillights].entries()) {
      const sprite = new Sprite(mat)
      sprite.name = i === 0 ? 'Headlight glow' : 'Taillight glow'
      sprite.position.fromArray(i === 0 ? front : rear)
      if (focused && i === 1) sprite.scale.set(1.01, .53, 1)
      else sprite.scale.set(i === 0 ? 1.48 : 1.29, .772, 1)
      shell.add(sprite)
    }
  }
  return { add, headlights, taillights }
}
