import * as T from 'three'

// Three draws solid objects in the order their materials were made, so a car
// part, a fence and the next car's part alternate between shader programs.
// Every change of program sends all its lights, shadow matrices and fog again.
// Group shaders within each explicit order. A depth tie can change which
// surface wins, so thin overlays such as sign faces must declare an order
// after their backing. Materials with depthWrite off need similar care.

// The typings leave out a material's number and the renderer's own records.
type Keyed = T.Material & { id: number, drawKey?: number }
type Programs = { get(material: T.Material): unknown }

// Keys below this belong to known programs, in the order they were linked.
const unknown = 2 ** 40, last = 2 ** 41

/** Draw this material after every other solid one. The ground fills most of
 *  the picture with its costliest pixels. Let cars, grass and buildings cover
 *  it first. */
export function drawLast(material: T.Material) {
  const keyed = material as Keyed
  keyed.drawKey = last + keyed.id
}

export function solidOrder(programs: Programs) {
  function key(material: Keyed) {
    const known = material.drawKey
    if (known !== undefined) return known
    const program = (programs.get(material) as { currentProgram?: { id: number } }).currentProgram
    // Before its first draw a material has no program yet. Three's own order
    // serves until then.
    if (!program) return unknown + material.id
    return material.drawKey = program.id * 2 ** 20 + material.id
  }
  return (a: T.RenderItem, b: T.RenderItem) =>
    a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder ||
    (a.material === b.material ? 0 : key(a.material as Keyed) - key(b.material as Keyed)) || a.z - b.z || a.id - b.id
}
