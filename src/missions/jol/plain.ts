import * as T from 'three'
import { cabinFor } from '../../vehicle-finish'
import type { VehicleModel } from '../../types'

// Their own car, as it stands at home: dark red all over, its plate and its
// name on the back. No number on the doors, no stripes, no name on the
// windscreen. Grandfather is at the wheel.

/** Paints over what the racing car wears, on the sheet itself (src/body-livery.ts), so that no material changes its program. */
export function plain(model: VehicleModel, paint: string) {
  const cabin = cabinFor.get(model.lamps.frame)
  if (cabin) {
    cabin.driver = 'joi'
    // Somebody in a dark car, not a lit head: he is half gone from the glass.
    ;(cabin.away ??= { value: 0 }).value = .5
  }
  const done = new Set<T.Texture>()
  model.root.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    for (const { name, map } of [node.material].flat() as T.MeshStandardMaterial[]) {
      const c = ['Motorsport wrap', 'Lettering'].includes(name) && map && !done.has(map) ? (map.image as HTMLCanvasElement | undefined)?.getContext?.('2d') : undefined
      if (!c || !map) continue
      done.add(map)
      c.fillStyle = paint
      // The two sides, and the bonnet with the roof.
      c.fillRect(0, 0, 1536, 768)
      c.fillRect(1536, 0, 512, 1024)
      // The word for its kit beside the lamp at the back.
      c.fillRect(996, 902, 529, 122)
      // The strip over the windscreen.
      c.clearRect(522, 776, 1006, 125)
      map.needsUpdate = true
    }
  })
}
