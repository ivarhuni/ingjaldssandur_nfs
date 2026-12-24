import * as T from 'three'
import { FarmKit } from './farm-kit'
import type { FieldContext } from './field'
import type { Drone } from './herd-drone'

// Aron Máni's drone, as one sees it: white shell, orange battery, four rotors.

const charcoal = 0x1b2534, shell = 0xff5a15, white = 0xf2f5ee, teal = 0x11ded5
const sides = [-1, 1]
export function droneView(ctx: FieldContext) {
  const kit = new FarmKit(() => 0, ctx.light), p = kit.world
  // Landing skids, belly camera and a stepped orange battery housing.
  p.box(charcoal, 0, 0, 0, .41, .13, .61)
  p.box(white, 0, .073, 0, .44, .095, .58)
  p.box(shell, 0, .13, .025, .375, .06, .465)
  p.box(shell, 0, .055, -.295, .34, .1, .105)
  p.box(charcoal, 0, .052, .307, .36, .107, .042)
  p.box(teal, 0, .058, .333, .26, .045, .014)
  p.box(charcoal, 0, -.11, -.23, .22, .14, .19)
  p.shape('drum', 0x60788a, 0, -.12, -.335, .152, .05, .152, 0, Math.PI / 2)
  p.shape('drum', charcoal, 0, -.12, -.368, .11, .034, .11, 0, Math.PI / 2)
  for (let i = 0; i < 4; i++) p.box(charcoal, 0, .162, .112 + .035 * i, .19, .006, .013)
  for (const x of sides) {
    p.box(white, x * .06, .162, -.073, .04, .01, .18, x * .02)
    p.beam(charcoal, [x * .19, -.227, -.27], [x * .19, -.227, .25], .034)
    for (const z of sides) {
      p.beam(white, [x * .12, -.042, z * .17], [x * .19, -.22, z * .17], .036)
      p.beam(charcoal, [x * .09, .013, z * .12], [x * .43, .025, z * .39], .069, .085)
      p.beam(shell, [x * .23, .062, z * .233], [x * .385, .071, z * .356], .044, .067)
      p.shape('drum', charcoal, x * .43, .051, z * .39, .14, .16, .14)
      p.shape('drum', z === 1 ? shell : teal, x * .43, .11, z * .39, .145, .039, .145)
      p.shape('ring', charcoal, x * .43, .13, z * .39, .637, .637, .155, 0, Math.PI / 2)
      p.shape('drum', white, x * .43, .162, z * .39, .067, .035, .067)
    }
  }
  const root = kit.finish()
  root.name = 'Brekka · quadcopter'
  const blades = new T.InstancedMesh(new T.BoxGeometry(.57, .012, .046), new T.MeshLambertMaterial({ color: 0x384151 }), 4)
  const disks = new T.InstancedMesh(new T.CircleGeometry(.285, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xc8f3ff, transparent: true, opacity: .2, depthWrite: false }), 4)
  // Two lamps, so that it is found again in the haze: green in front, red behind.
  const lamp = (color: number, z: number) => { const l = new T.Mesh(new T.SphereGeometry(.035, 10, 8), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(2.6) })); l.position.set(0, .06, z); root.add(l); return l }
  const lamps = [lamp(0x2bff8a, -.36), lamp(0xff3a2a, .35)]
  const matrix = new T.Matrix4()
  let time = 0
  function spin(t: number) {
    let i = 0
    for (const x of sides) for (const z of sides) {
      matrix.makeRotationY(x * z * t * 28 + i * 2).setPosition(x * .43, .147, z * .39)
      blades.setMatrixAt(i, matrix)
      if (!t) disks.setMatrixAt(i, matrix)
      i++
    }
    blades.instanceMatrix.needsUpdate = true
  }
  spin(0)
  root.add(blades, disks)
  const shade = new T.Mesh(new T.CircleGeometry(.53, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x162335, transparent: true, opacity: .34, depthWrite: false }))
  ctx.root.add(root, shade)
  return {
    root, shade,
    /** fly: metres over the ground at which it stands; 0 puts it away on the rack of the quad. */
    update(dt: number, d: Drone, on: boolean) {
      root.visible = shade.visible = on
      if (!on) return
      time += dt
      const y = ctx.ground(d.x, d.z), lean = .011
      root.position.set(d.x, y + d.altitude + Math.sin(time * 3) * .039, d.z)
      root.rotation.set((d.vz * Math.cos(d.yaw) - d.vx * Math.sin(d.yaw)) * lean, -d.yaw, -(d.vx * Math.cos(d.yaw) + d.vz * Math.sin(d.yaw)) * lean, 'YXZ')
      shade.position.set(d.x, y + .05, d.z)
      shade.rotation.set(ctx.ground(d.x, d.z - .5) - ctx.ground(d.x, d.z + .5), 0, ctx.ground(d.x + .5, d.z) - ctx.ground(d.x - .5, d.z))
      shade.material.opacity = Math.max(0, .36 - d.altitude * .014)
      lamps[1].visible = time % 1 < .5
      spin(time)
    },
  }
}
