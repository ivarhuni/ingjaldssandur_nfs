import type { SkyLight } from '../sky'

// The shapes a photograph can have, and the paper round it. What lies over
// the picture while somebody aims and what ends up on the disk are drawn by
// the same lines, so nobody is surprised.

export const papers = ['full', 'cinema', 'print', 'postcard', 'tall'] as const
export type Paper = typeof papers[number]
type Box = { x: number, y: number, w: number, h: number }
/** hole: where the picture is, on the screen. sheet: the paper round it. */
export type Layout = { kind: Paper, hole: Box, sheet: Box }

const middle = (w: number, h: number, screenW: number, screenH: number, up = 0): Box => ({ x: (screenW - w) / 2, y: (screenH - h) / 2 - up, w, h })

export function layoutOf(kind: Paper, w: number, h: number): Layout {
  if (kind === 'cinema') {
    const tall = Math.min(h, w / 2.39), hole = middle(Math.min(w, tall * 2.39), tall, w, h)
    return { kind, hole, sheet: hole }
  }
  if (kind === 'print') {
    // A square with room to hold it by.
    const side = Math.min(h * .61, w * .8), hole = middle(side, side, w, h, h * .065), edge = side * .055
    return { kind, hole, sheet: { x: hole.x - edge, y: hole.y - edge, w: side + 2 * edge, h: side * 1.2 + edge } }
  }
  if (kind === 'postcard') {
    const tall = Math.min(h * .68, w * .86 / 1.5), hole = middle(tall * 1.5, tall, w, h, h * .025), edge = tall * .04
    return { kind, hole, sheet: { x: hole.x - edge, y: hole.y - edge, w: hole.w + 2 * edge, h: tall + 2 * edge } }
  }
  if (kind === 'tall') {
    const hole = middle(Math.min(w, h * .8), Math.min(h, w * 1.25), w, h)
    return { kind, hole, sheet: hole }
  }
  const all = { x: 0, y: 0, w, h }
  return { kind, hole: all, sheet: all }
}

export type Words = { place: string, greeting: string, valley: string, date: string }
export type Pen = Pick<CanvasRenderingContext2D, 'save' | 'restore' | 'beginPath' | 'moveTo' | 'lineTo' | 'rect' | 'arc' | 'closePath' | 'fill' | 'stroke' | 'fillText' | 'fillRect' | 'translate' | 'rotate' | 'scale' | 'bezierCurveTo'
  | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'font' | 'textAlign' | 'textBaseline' | 'globalAlpha' | 'shadowColor' | 'shadowBlur' | 'lineJoin' | 'measureText'>

const lights: Record<SkyLight, readonly [string, string, string]> = {
  day: ['#7cc4ee', '#fff6d8', '#3d7a4a'], sunset: ['#ff8a4c', '#ffe08a', '#5b3350'], aurora: ['#0e2350', '#5cf0b8', '#16324a'], rain: ['#8fa6b5', '#dfe9ee', '#46645a'],
}

// The post office of the valley: a mountain, a light and a sheep that is not impressed.
function stamp(pen: Pen, size: number, light: SkyLight, valley: string) {
  const w = size, h = size * 1.24, [sky, sun, land] = lights[light], n = 8
  // Torn off a sheet of stamps: a row of half holes on every side.
  pen.beginPath()
  pen.moveTo(0, 0)
  const bite = (x: number, y: number, dx: number, dy: number, length: number) => {
    const pitch = length / n, r = pitch * .26, from = Math.atan2(-dy, -dx)
    for (let i = 0; i < n; i++) { const at = (i + .5) * pitch; pen.arc(x + dx * at, y + dy * at, r, from, from + Math.PI, true) }
    pen.lineTo(x + dx * length, y + dy * length)
  }
  bite(0, 0, 1, 0, w); bite(w, 0, 0, 1, h); bite(w, h, -1, 0, w); bite(0, h, 0, -1, h)
  pen.closePath()
  pen.fillStyle = '#fbf7ec'
  pen.shadowColor = '#0006'
  pen.shadowBlur = size * .06
  pen.fill()
  pen.shadowBlur = 0
  const e = size * .1, iw = w - 2 * e, ih = h - 2 * e - size * .13
  pen.save()
  pen.translate(e, e)
  pen.fillStyle = sky
  pen.fillRect(0, 0, iw, ih)
  pen.fillStyle = sun
  pen.beginPath()
  pen.arc(iw * .7, ih * .3, size * .13, 0, 7)
  pen.fill()
  pen.fillStyle = land
  pen.beginPath()
  pen.moveTo(0, ih * .62); pen.lineTo(iw * .2, ih * .4); pen.lineTo(iw * .46, ih * .38); pen.lineTo(iw * .58, ih * .6); pen.lineTo(iw * .74, ih * .5); pen.lineTo(iw, ih * .66); pen.lineTo(iw, ih); pen.lineTo(0, ih)
  pen.closePath()
  pen.fill()
  // The sheep.
  pen.fillStyle = '#fffdf6'
  for (const [x, y, r] of [[.36, .78, .1], [.46, .75, .11], [.55, .79, .1], [.45, .83, .1]]) { pen.beginPath(); pen.arc(iw * x, ih * y, size * r, 0, 7); pen.fill() }
  pen.fillStyle = '#231d1b'
  pen.beginPath(); pen.arc(iw * .3, ih * .77, size * .055, 0, 7); pen.fill()
  pen.fillRect(iw * .4, ih * .9, size * .025, size * .075)
  pen.fillRect(iw * .53, ih * .9, size * .025, size * .075)
  pen.restore()
  pen.fillStyle = '#28303a'
  pen.font = '700 ' + size * .098 + 'px "Barlow Condensed", sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'alphabetic'
  pen.fillText(valley.toUpperCase(), w / 2, h - e * .82)
}

function postmark(pen: Pen, r: number, date: string) {
  pen.strokeStyle = '#10182299'
  pen.fillStyle = '#101822b0'
  pen.lineWidth = r * .055
  for (const k of [1, .68]) { pen.beginPath(); pen.arc(0, 0, r * k, 0, 7); pen.stroke() }
  pen.font = '700 ' + r * .36 + 'px "Barlow Condensed", sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(date, 0, 0)
  for (let i = -2; i <= 2; i++) {
    pen.beginPath()
    for (let k = 0; k <= 24; k++) { const x = -r * 1.1 - k * r * .14, y = i * r * .34 + Math.sin(k * .8) * r * .08; if (k) pen.lineTo(x, y); else pen.moveTo(x, y) }
    pen.stroke()
  }
}

/** Everything round the picture, in the measures of the screen. The picture itself stays open. */
export function drawPaper(pen: Pen, { kind, hole, sheet }: Layout, light: SkyLight, words: Words) {
  if (kind !== 'print' && kind !== 'postcard') return
  pen.save()
  pen.beginPath()
  pen.rect(sheet.x, sheet.y, sheet.w, sheet.h)
  // Round the hole the other way: that leaves it open.
  pen.moveTo(hole.x, hole.y); pen.lineTo(hole.x, hole.y + hole.h); pen.lineTo(hole.x + hole.w, hole.y + hole.h); pen.lineTo(hole.x + hole.w, hole.y)
  pen.closePath()
  pen.fillStyle = kind === 'print' ? '#f6f3ea' : '#fbf8f0'
  pen.fill()
  pen.beginPath()
  pen.rect(hole.x, hole.y, hole.w, hole.h)
  pen.strokeStyle = '#0002'
  pen.lineWidth = Math.max(1, hole.h * .0016)
  pen.stroke()
  if (kind === 'print') {
    pen.fillStyle = '#27303b'
    pen.font = 'italic 700 ' + hole.h * .082 + 'px "Barlow Condensed", sans-serif'
    pen.textAlign = 'left'
    pen.textBaseline = 'middle'
    const y = hole.y + hole.h + (sheet.y + sheet.h - hole.y - hole.h) * .5
    pen.fillText(words.place, hole.x + hole.w * .02, y, hole.w * .7)
    pen.fillStyle = '#27303b99'
    pen.font = '600 ' + hole.h * .046 + 'px "Barlow Condensed", sans-serif'
    pen.textAlign = 'right'
    pen.fillText(words.date, hole.x + hole.w * .98, y, hole.w * .26)
  } else {
    const size = hole.h * .2
    pen.save()
    pen.translate(hole.x + hole.w - size * 1.22, hole.y + size * .24)
    pen.rotate(.045)
    stamp(pen, size, light, words.valley)
    pen.restore()
    pen.save()
    pen.translate(hole.x + hole.w - size * 1.24, hole.y + size * 1.02)
    pen.rotate(-.16)
    postmark(pen, size * .44, words.date.replace(/ ?\d{4}$/, ''))
    pen.restore()
    pen.textAlign = 'left'
    pen.textBaseline = 'alphabetic'
    pen.shadowColor = '#0009'
    pen.shadowBlur = hole.h * .03
    pen.fillStyle = '#fff'
    pen.font = '600 ' + hole.h * .052 + 'px "Barlow Condensed", sans-serif'
    pen.fillText(words.greeting, hole.x + hole.h * .055, hole.y + hole.h * .86)
    pen.font = 'italic 800 ' + hole.h * .125 + 'px "Barlow Condensed", sans-serif'
    pen.fillText(words.place.toUpperCase(), hole.x + hole.h * .05, hole.y + hole.h * .955, hole.w * .9)
  }
  pen.restore()
}

/** The finished photograph: cut out of the whole picture, on its paper. screen: how wide the picture was while somebody aimed. */
export function develop(picture: HTMLCanvasElement, layout: Layout, screen: number, light: SkyLight, words: Words) {
  const scale = picture.width / screen, { hole, sheet } = layout, out = document.createElement('canvas'), pen = out.getContext('2d')!
  if (layout.kind === 'full') return picture
  out.width = Math.round(sheet.w * scale)
  out.height = Math.round(sheet.h * scale)
  pen.drawImage(picture, hole.x * scale, hole.y * scale, hole.w * scale, hole.h * scale, (hole.x - sheet.x) * scale, (hole.y - sheet.y) * scale, hole.w * scale, hole.h * scale)
  pen.scale(scale, scale)
  pen.translate(-sheet.x, -sheet.y)
  drawPaper(pen, layout, light, words)
  return out
}
