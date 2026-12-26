import { notAhead } from './ahead'

// Work for the moments a frame has left over, such as drawing the sounds while
// the menu is open. All of it waits in one line: several jobs that each took a
// few milliseconds of the same frame cost the menu that frame.
type Job = (budgetMs: number) => boolean

const line: Job[] = []
let waiting = false

const turn = (left?: IdleDeadline) => {
  waiting = false
  // A millisecond stays free, since the last step may run a little long.
  const budget = left ? Math.min(8, left.timeRemaining() - 1) : 4
  if (budget > 0 && line.length) {
    let more = false
    // One that fails is out of the line, and the others go on.
    try { more = line[0](budget) } catch (error) { notAhead('work of an idle moment', error) }
    if (!more) line.shift()
  }
  if (line.length) ask()
}
const ask = () => {
  if (waiting) return
  waiting = true
  if (typeof requestIdleCallback === 'function') requestIdleCallback(turn)
  else setTimeout(turn, 0)
}

/** The job runs again and again, each time for about its budget, until it says that nothing is left. */
export function whenIdle(job: Job) { line.push(job); ask() }
