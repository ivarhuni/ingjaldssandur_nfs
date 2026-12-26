/**
 * What is wrong with the page that is open on the land, as the player sees it. Runs in the page.
 * A text is wrong when it is smaller than 14 px, too weak against the land, cut off, off the land or on top of another.
 */
export function shoreAudit() {
  const root = document.getElementById('shore'), wrong = []
  // Only the lab says where the coast runs; in the game itself the window is the edge.
  const coastAt = y => window.lab ? window.lab.coast(y) : innerWidth
  const colour = words => { const n = words.match(/[\d.]+/g).map(Number);return {rgb:n.slice(0, 3), a:n[3] ?? 1} }
  const light = rgb => { const [r, g, b] = rgb.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);return .2126 * r + .7152 * g + .0722 * b }
  // The lightest place of the land under the words. Where the coast runs is told by the page itself (src/shore/land.ts).
  const land = [10, 32, 56], tall = root.classList.contains('sl-tall')
  // A list that is too long is cut off above the keys.
  const long = root.querySelector('.sl-page:not([inert]) .sl-long'), whole = long?.getBoundingClientRect()
  const inset = long ? getComputedStyle(long).clipPath.match(/-?[\d.]+(?=px| |\))/g).map(Number) : [], cut = long && {top:whole.top + inset[0], bottom:whole.bottom - (inset[2] ?? inset[0])}
  const texts = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let t; (t = walk.nextNode());) {
    const el = t.parentElement, words = t.textContent.trim()
    if (!words) continue
    let seen = 1, off = false, scale = 1
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      const s = getComputedStyle(up)
      seen *= Number(s.opacity)
      if (s.transform !== 'none') scale *= new DOMMatrix(s.transform).a
      // A drawing is as large as its box lets it be, and its letters with it.
      if (up.localName === 'svg') { const box = up.getBoundingClientRect(), view = up.viewBox.baseVal;if (view.width) scale *= Math.min(box.width / view.width, box.height / view.height) }
      off ||= s.display === 'none' || s.visibility === 'hidden'
    }
    if (off || seen < .05 || el.closest('[inert]') || el.closest('.sl-status')) continue
    const range = document.createRange()
    range.selectNodeContents(t)
    // What is cut off with three dots ends where its box ends; and a large title has air above and under its letters.
    let shut = innerWidth * 9, air = 0
    for (let up = el; up && up !== root; up = up.parentElement) if (getComputedStyle(up).overflowX === 'hidden') shut = Math.min(shut, up.getBoundingClientRect().right)
    if (el.closest('h1')) air = .16
    const boxes = [...range.getClientRects()].filter(b => b.width > .5).map(b => new DOMRect(b.left, b.top + b.height * air, Math.max(0, Math.min(b.right, shut) - b.left), b.height * (1 - 2 * air))), style = getComputedStyle(el), size = parseFloat(style.fontSize)
    const name = (el.closest('[data-row]')?.dataset.row ?? el.className) + ' "' + words.slice(0, 40) + '"'
    if (size * scale < 13.95) wrong.push(name + ' is ' + (size * scale).toFixed(1) + ' px')
    const ink = colour(style.color), over = colour(getComputedStyle(el.closest('.sl-plate') ?? root).backgroundColor), ground = over.a ? over.rgb : land
    if (seen > .9) {
      const mixed = ink.rgb.map((v, i) => v * ink.a + ground[i] * (1 - ink.a)), [a, b] = [light(mixed), light(ground)].sort((a, b) => b - a), ratio = (a + .05) / (b + .05)
      if (ratio < 4.5) wrong.push(name + ' has a contrast of ' + ratio.toFixed(2))
    }
    const list = cut && el.closest('.sl-list') ? cut : undefined
    for (const b of boxes) {
      // A list that is too long goes on under its edge; the row in hand must be whole.
      const lit = el.closest('.sl-lit')
      if (list && !lit && (b.bottom < list.top + 1 || b.top > list.bottom - 1 || b.top < list.top || b.bottom > list.bottom)) continue
      if (list && lit && (b.top < list.top - 1 || b.bottom > list.bottom + 1)) wrong.push(name + ' is in hand and not whole')
      if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) wrong.push(name + ' leaves the picture')
      const coast = tall ? innerWidth : coastAt((b.top + b.bottom) / 2)
      // In a window that is hardly larger than a telephone the letters cannot shrink with the land: an arrow may touch the edge there.
      if (b.right > coast + (innerWidth < 900 ? 6 : -4)) wrong.push(name + ' stands in the sea: ' + Math.round(b.right) + ' of ' + Math.round(coast))
      texts.push({b, name, el})
    }
  }
  for (let i = 0; i < texts.length; i++) for (let k = i + 1; k < texts.length; k++) {
    const {b:p, name:one, el:a} = texts[i], {b:q, name:two, el:b} = texts[k]
    if (a === b) continue
    const wide = Math.min(p.right, q.right) - Math.max(p.left, q.left), tall = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top)
    if (wide > 2 && tall > Math.min(p.height, q.height) * .3) wrong.push(one + ' lies on ' + two)
  }
  // Whose turn it is must be seen from the sofa: a player's plate is never lower than 44 px, whole, and on no words and no other plate.
  const plates = [...root.querySelectorAll('.sl-plate')].filter(el => !el.hidden && el.textContent && getComputedStyle(el).display !== 'none').map(el => [el.getBoundingClientRect(), 'the plate ' + el.textContent])
  for (const el of root.querySelectorAll('.sl-page:not([inert]) .sl-say[data-tag]')) {
    const s = getComputedStyle(el, '::before'), b = el.getBoundingClientRect(), w = parseFloat(s.width), h = parseFloat(s.height), right = b.right - parseFloat(s.right)
    plates.push([new DOMRect(right - w, b.top + parseFloat(s.top), w, h), 'the plate of who waits'])
  }
  for (const [i, [p, name]] of plates.entries()) {
    if (p.height < 43.5) wrong.push(name + ' is only ' + p.height.toFixed(0) + ' px high')
    if (p.left < -.5 || p.top < 0 || p.right > innerWidth || p.bottom > innerHeight) wrong.push(name + ' leaves the picture')
    for (const [q, two] of [...plates.slice(i + 1), ...texts.filter(t => !t.el.closest('.sl-plate')).map(t => [t.b, t.name])])
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) wrong.push(name + ' lies on ' + two)
  }
  // Whether the last line of a long page is in the picture now.
  function lastSeen() {
    const last = cut && [...long.querySelectorAll('.sl-text > :not([hidden]), .sl-notes p, .sl-row')].map(e => e.getBoundingClientRect().bottom)
    return !last || Math.max(...last) <= cut.bottom + 1
  }
  // The browser moves whatever can be scrolled when it wants to show a row: the land lies still and moves its own lists.
  for (const el of [root, ...root.querySelectorAll('.sl-page:not([inert]), .sl-page:not([inert]) .sl-list')]) {
    const {scrollTop, scrollLeft} = el
    el.scrollTop = el.scrollLeft = 99
    if (el.scrollTop || el.scrollLeft) wrong.push('the browser can scroll ' + (el.className || el.id))
    Object.assign(el, {scrollTop, scrollLeft})
  }
  const over = root.querySelector('.sl-page:not([inert]) .sl-over span')
  if (over && over.scrollWidth > over.clientWidth + 1) wrong.push('the line over the title is cut short: ' + over.textContent)
  let out = 0
  if (!tall) for (let y = 0; y <= innerHeight; y += 8) out = Math.max(out, coastAt(y))
  return {wrong:[...new Set(wrong)], coast:out / innerWidth, long:long ? 1 : 0, end:lastSeen(), focus:document.activeElement?.closest?.('[data-row]')?.dataset.row}
}
