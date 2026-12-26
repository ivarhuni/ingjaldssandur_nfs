import { aheadSteps } from './ahead'
import type { Steps } from './steps'

// The big steel of a course is built whole by whoever puts it up. While a menu
// is on the screen it is built a step at a time instead and laid down here, and
// the builder takes it. Whatever is asked for and does not lie here is built then.
const shelf = new WeakMap<object, Map<string, unknown>>()

export const ahead = (owner: object, name: string, steps: Steps<unknown>) => aheadSteps('set pieces', lay(owner, name, steps), name)
function* lay(owner: object, name: string, steps: Steps<unknown>): Steps<void> {
  const made = yield* steps
  const things = shelf.get(owner) ?? new Map<string, unknown>()
  shelf.set(owner, things.set(name, made))
}

/** Takes it, or builds it now. It is there once: who takes it may change it. */
export function taken<T>(owner: object, name: string, build: () => T): T {
  const things = shelf.get(owner)
  if (!things?.has(name)) return build()
  const made = things.get(name) as T
  things.delete(name)
  return made
}
