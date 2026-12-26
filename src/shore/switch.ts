/** Settings and pause open on the shoreline. False brings the old pages back for everybody; they stand behind ?shore=0 until they are taken out. */
export const shoreReady = true

/** The main menu, the seats and the driver page on the shoreline. Off until they are whole: ?front=1 opens them, and only where the shoreline is. */
export const frontReady = false
export function frontOn(search: string, ready: boolean = frontReady) {
  const asked = new URLSearchParams(search).get('front')
  return shoreOn(search) && (asked === '1' || asked !== '0' && ready)
}

/** ?shore=1 opens the new menus in any build, ?shore=0 the old ones. Anything else asks for nothing. */
export function shoreOn(search: string, ready: boolean = shoreReady) {
  const asked = new URLSearchParams(search).get('shore')
  return asked === '1' || asked !== '0' && ready
}
