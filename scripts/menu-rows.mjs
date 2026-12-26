// Where the rows and buttons of the menus stand, for every check that goes through them as a player does. The old pages
// (#ui, [data-act]) and the land beside the sea (#shore, [data-row]) are asked in one breath: whichever is open answers.
// When a page moves from the one to the other, this file knows it and the checks do not change.
const land = 'body[data-shore=open] #shore .sl-page:not([inert]) '

/** The selector of a row or a button by its name. 'back' is the way up a page. */
export const rowOf = id => id === 'back' ? '[data-act="back"], ' + land + '[data-back]' : '[data-act="' + id + '"], ' + land + '[data-row="' + id + '"]'

/** For page.evaluate: the name of what is in hand. */
export const inHand = () => {
  const el = document.activeElement, row = el?.closest?.('#shore [data-row]')
  return row ? row.dataset.row : el?.dataset?.act
}

/** Presses a row or a button with the mouse as a player does: a long page on the land is wheeled until the row is in sight, and a locked row can be pressed too. */
export async function pressRow(page, id) {
  const row = page.locator(rowOf(id)).first()
  await row.waitFor()
  if (await row.getAttribute('data-row') === null) return row.click()
  let was
  for (let n = 0; n < 100; n++) {
    const at = await row.evaluate(el => {
      const b = el.getBoundingClientRect(), x = b.x + Math.min(b.width / 2, 40), y = b.y + b.height / 2, list = el.closest('.sl-long')?.getBoundingClientRect()
      // A row that is still coming in cannot be read yet, and the game does not take an answer from it.
      let seen = 1
      for (let up = el; up; up = up.parentElement) seen *= Number(getComputedStyle(up).opacity)
      return {x, y, free:seen > .9 && el.contains(document.elementFromPoint(x, y)), list:list && {x:list.x + 60, y:innerHeight / 2}}
    })
    const rests = was && Math.abs(was.x - at.x) < .5 && Math.abs(was.y - at.y) < .5
    was = at
    if (rests && at.free) return page.mouse.click(at.x, at.y)
    if (rests && at.list) {
      await page.mouse.move(at.list.x, at.list.y)
      await page.mouse.wheel(0, Math.max(-160, Math.min(160, at.y - at.list.y)))
    }
    await page.waitForTimeout(40)
  }
  throw Error('the row ' + id + ' cannot be pressed: ' + JSON.stringify(was))
}

export function menuRows(page) {
  const action = id => page.locator(rowOf(id)).first(), key = k => page.keyboard.press(k)
  const focused = () => page.evaluate(inHand)
  const rows = () => page.evaluate(land => [...document.querySelectorAll(land + '[data-row]')].map(row => row.dataset.row), land)
  /** Waits until this is in hand. The game reads its hands once a frame. */
  const focus = async (id, timeout) => {
    try {
      await page.waitForFunction(id => {
        const el = document.activeElement, row = el?.closest?.('#shore [data-row]')
        return (row ? row.dataset.row : el?.dataset?.act) === id
      }, id, timeout && {timeout})
    } catch (cause) { throw Error('expected ' + id + ' in hand, found ' + await focused() + ' among ' + (await rows()).join(' '), {cause}) }
  }
  /** Puts a row in hand and lets a picture go by: a press on the land counts for the row that was seen in hand. */
  const take = async id => {
    await action(id).focus()
    await page.evaluate(() => new Promise(seen => requestAnimationFrame(() => requestAnimationFrame(seen))))
  }
  /** One of the pages on the land is open, and nothing else is. */
  const page_ = id => page.waitForFunction(([land, id]) => document.querySelector(land)?.dataset.page === id, [land.trim(), id])
  /** What a row says as its value, in either menu. */
  const value = id => action(id).evaluate(row => (row.querySelector('.sl-value b') ?? row.querySelector('strong, b') ?? row).textContent.replace('›', '').trim())
  /** Everything a row says: its name, its value and why it is locked. */
  const says = id => action(id).evaluate(row => [...row.querySelectorAll('.sl-name, .sl-value b, .sl-value small')].map(el => el.textContent.trim()).filter(Boolean).join(' · ') || row.textContent.trim())
  /** Until nothing on the land moves any more. */
  const still = () => page.evaluate(async () => {
    const root = document.getElementById('shore')
    let was = '', same = 0
    for (const end = performance.now() + 4000; same < 6 && performance.now() < end;) {
      await new Promise(requestAnimationFrame)
      const now = root.innerHTML
      same = now === was ? same + 1 : 0
      was = now
    }
    await document.fonts.ready
  })
  /** The marker walks to a row with the arrows, one row at a time. */
  const walk = async (id, up = 'ArrowUp', down = 'ArrowDown') => {
    const all = await rows(), from = all.indexOf(await focused()), to = all.indexOf(id)
    if (to < 0) throw Error('no row ' + id + ' among ' + all.join(' '))
    for (let at = from; at !== to;) {
      at += Math.sign(to - at)
      await key(to > from ? down : up)
      await focus(all[at])
    }
  }
  /** The mouse on the arrow beside a value. On the land it is only there for the row in hand. */
  const turn = async (id, d = 1) => {
    const row = action(id)
    if (await row.getAttribute('data-act')) await row.locator('[data-delta="' + d + '"]').click()
    else {
      await row.hover()
      await focus(id)
      await row.locator('.sl-step[data-d="' + d + '"]').click()
    }
  }
  /** One door after another: go('settings', 'quality'). */
  const go = async (...ids) => { for (const id of ids) await pressRow(page, id) }
  return {action, focused, focus, take, rows, on:page_, value, says, still, walk, turn, go}
}
