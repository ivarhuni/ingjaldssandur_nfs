import * as T from 'three'
import type { FieldContext } from './field'

// A small sign over the dog, as large on the screen far away as near, so that
// whoever plays it finds it again behind eighty sheep.

export function pawSign(ctx: FieldContext) {
  if (typeof Image === 'undefined' || typeof HTMLCanvasElement === 'undefined') return
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')
  if (!c) return
  canvas.width = 128
  canvas.height = 160
  const dot = (x: number, y: number, rx: number, ry: number, turn = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); c.fill() }
  // A drop that points down at it.
  for (const [grow, colour] of [[0, '#132a45'], [-7, '#ff8a3c']] as const) {
    c.fillStyle = colour
    c.beginPath()
    c.arc(64, 62, 58 + grow, Math.PI * .82, Math.PI * 2.18)
    c.lineTo(64, 154 + grow * 1.8)
    c.closePath()
    c.fill()
  }
  c.fillStyle = '#fffaf0'
  dot(64, 77, 22, 18)
  for (const [x, y, turn] of [[34, 57, -.5], [52, 38, -.15], [76, 38, .15], [94, 57, .5]] as const) dot(x, y, 9.5, 13, turn)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sign = new T.Sprite(new T.SpriteMaterial({ name: 'Paw sign', map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }))
  sign.name = 'Paw sign'
  sign.center.set(.5, 0)
  sign.renderOrder = 6
  sign.material.opacity = 0
  ctx.root.add(sign)
  let seen = 0, time = 0
  /** high: how far over the ground it points. */
  return (dt: number, x: number, z: number, high: number, eye: T.Vector3, on: boolean) => {
    time += dt
    seen += ((on ? 1 : 0) - seen) * Math.min(1, dt * 6)
    sign.visible = seen > .01
    if (!sign.visible) return
    const y = ctx.ground(x, z) + high, far = Math.hypot(eye.x - x, eye.y - y, eye.z - z), size = Math.max(.42, far * .050)
    sign.position.set(x, y + size * .10 * (1 + Math.sin(time * 5)), z)
    sign.scale.set(size * .8, size, 1)
    sign.material.opacity = seen * Math.min(1, Math.max(0, (far - 2) / 2))
  }
}
