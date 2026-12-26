import { drain, type Steps } from './steps'

// Whatever is done before anybody needs it, so that nobody waits for it later:
// built behind the menu, handed to the driver, sent to the card. It may never
// stop a race. All of it goes through here: a failure is written down, that
// thing is left to whoever needs it, who makes it in the ordinary way, and what
// comes after it goes on.

/** Everything that is done ahead. test/first-race.ts breaks each of these, one after the other. */
export const aheadParts = [
  // Built behind the menu.
  'valley', 'rivals', 'blasts', 'skins', 'dirt', 'grass', 'mist', 'podium', 'weapons', 'toys', 'materials', 'garage',
  // Made inside a valley before the builder that takes it.
  'prints', 'set pieces', 'stand-ins', 'short shapes',
  // While the menu is open, whatever race comes.
  'hay', 'maps', 'sounds',
  // Sent to the card, and programs for the driver.
  'yard', 'card', 'shapes', 'pictures', 'programs', 'shadow programs', 'grid programs', 'warm-up',
] as const
export type AheadPart = typeof aheadParts[number]

let watching: ((part: AheadPart) => void) | undefined
/** For tests: asked before every step of any of them. What it throws, that step has thrown. */
export const watchAhead = (watch?: (part: AheadPart) => void) => { watching = watch }

/** Says that something could not be made ahead of its time. For those who catch it themselves, because they have to begin again. */
export function notAhead(what: string, error: unknown) {
  console.error('Could not be made ahead of its time: ' + what, error)
}
/** The steps of such a thing, for whoever keeps them and goes on now and then: his is the catch. */
export function* begun<T>(part: AheadPart, steps: Steps<T>): Steps<T> {
  try {
    for (;;) {
      watching?.(part)
      const step = steps.next()
      if (step.done) return step.value
      yield
    }
  } finally { steps.return(undefined as never) }
}
/** Whoever needs it now: finishes what was begun ahead. If that cannot be done, or nobody has begun, it is made from the beginning. */
export function finished<T>(ahead: Steps<T> | undefined, anew: () => Steps<T>, what: string): T {
  if (ahead) try { return drain(ahead) } catch (error) { notAhead(what, error) }
  return drain(anew())
}
/** Does it a step at a time. The answer says whether it was done. */
export function* aheadSteps(part: AheadPart, steps: Steps<unknown>, what: string = part): Steps<boolean> {
  try {
    yield* begun(part, steps)
    return true
  } catch (error) {
    notAhead(what, error)
    return false
  }
}
/** Does it at one go. The answer says whether it was done. */
export function aheadNow(part: AheadPart, work: () => void, what: string = part) {
  try {
    watching?.(part)
    work()
    return true
  } catch (error) {
    notAhead(what, error)
    return false
  }
}
/** The same for what the driver or the browser answers later. */
export async function aheadLater(part: AheadPart, work: () => Promise<unknown>, what: string = part) {
  try {
    watching?.(part)
    await work()
    return true
  } catch (error) {
    notAhead(what, error)
    return false
  }
}
