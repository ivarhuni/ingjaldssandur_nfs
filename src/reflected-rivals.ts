import type { Object3D } from 'three'

type Rival = { car: { root: Object3D }, close: Object3D, distant: Object3D }

// A 256-pixel cube face sees a car six metres away as about forty pixels
// across, and paint bends and tints what is nearer. Every rival wears its
// one-piece model there. Leave players and the choice of detail for each main
// lens alone.
export class ReflectedRivals {
  private readonly changed: Rival[] = []

  draw(entries: readonly Rival[], paint: () => void) {
    const { changed } = this
    const start = changed.length
    try {
      for (const entry of entries) {
        const { car, close, distant } = entry
        if (!car.root.visible || !close.visible || distant.visible) continue
        changed.push(entry)
        close.visible = false
        distant.visible = true
      }
      paint()
    } finally {
      while (changed.length > start) {
        const { close, distant } = changed.pop()!
        close.visible = true
        distant.visible = false
      }
    }
  }
}
