// Hay that comes down over a place: a bale has burst, a stack has been driven
// through. Whoever stands there wears it home (meadow-wig.ts). Everybody may
// call it, also where nobody wears anything.
//
//   hayFall.shower(x, z, much)     0 to 1

class HayFall {
  private readonly showers: { readonly x: number, readonly z: number, readonly much: number }[] = []
  shower(x: number, z: number, much = .6) { if (this.showers.length < 16) this.showers.push({ x, z, much }) }
  /** All that has come down since the last call. */
  take() { return this.showers.splice(0) }
}
export const hayFall = new HayFall()
