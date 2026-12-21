// Long builds pause at their yields, so the menu can run them a slice at a time.
// A start that cannot wait finishes the same build without starting over.
export type Steps<T> = Generator<void, T, void>

/** Run a build for about so many milliseconds. The next step is expected to take as long as the last. */
export function advance<T>(steps: Steps<T>, budgetMs: number): IteratorResult<void, T> {
  let now = performance.now()
  const end = now + budgetMs
  for (;;) {
    const before = now, step = steps.next()
    now = performance.now()
    if (step.done || 2 * now - before >= end) return step
  }
}

/** Finish a build now. */
export function drain<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}
