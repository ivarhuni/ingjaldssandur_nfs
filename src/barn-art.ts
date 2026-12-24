import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'

// What hangs on the walls of the workshop at Brekka, painted on one sheet when
// the garage is first opened: the sign over the door, two flags, a child's
// drawings, a plan of a cart, number plates, last year's calendar and the
// marks on the door post that show how tall everybody was.

const side = 2048
type Box = readonly [x: number, y: number, w: number, h: number]
const spots: Record<string, Box> = {
  sign: [0, 0, 1408, 350], flag: [1424, 0, 616, 442], poster: [0, 366, 560, 800], plan: [576, 366, 800, 560],
  drawing1: [1392, 458, 480, 343], drawing2: [1392, 817, 480, 343], drawing3: [896, 942, 480, 343], calendar: [0, 1182, 400, 600],
  '624': [416, 1300, 420, 420], clock: [576, 942, 304, 304], radio: [852, 1300, 480, 264], drum: [1348, 1176, 560, 293],
  plate1: [852, 1580, 368, 104], plate2: [852, 1700, 368, 104], plate3: [852, 1820, 368, 104],
  photo1: [416, 1736, 320, 240], photo2: [1236, 1580, 320, 240], heights: [1932, 458, 104, 1560], flagsmall: [1572, 1580, 344, 248],
  can1: [1236, 1836, 320, 130], can2: [1572, 1836, 320, 130], can3: [852, 1940, 368, 100], can4: [416, 1984, 420, 60], can5: [0, 1790, 400, 160],
  box1: [0, 1960, 200, 84], box2: [204, 1960, 200, 84],
}
/** Where on the sheet a point of a picture lies. u runs to the right and v up, 0 to 1. */
export function onSheet(name: string, u: number, v: number): [number, number] {
  const [x, y, w, h] = spots[name] ?? spots.sign
  // Half a pixel in, so that no neighbour shows at the rim.
  return [(x + 1 + u * (w - 2)) / side, 1 - (y + 1 + (1 - v) * (h - 2)) / side]
}

const ink = '#1d2a31', cream = '#efe3c6', oxide = '#8f2f22', chalk = '#f2efe4'
export function barnArt() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const c = canvas.getContext('2d')!
  let seed = 1964
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
  const between = (a: number, b: number) => a + (b - a) * random()
  const box = (paint: string | CanvasGradient, x: number, y: number, w: number, h: number) => { c.fillStyle = paint; c.fillRect(x, y, w, h) }
  const words = (text: string, paint: string, x: number, y: number, size: number, width?: number, weight = 900) => {
    c.fillStyle = paint
    c.textAlign = 'center'
    c.font = weight + ' ' + size + 'px "Barlow Condensed", "Arial Narrow", sans-serif'
    c.fillText(text, x, y, width)
  }
  const line = (paint: string, wide: number, points: readonly (readonly [number, number])[], close = false, fill?: string) => {
    c.beginPath()
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    if (close) c.closePath()
    if (fill) { c.fillStyle = fill; c.fill() }
    c.strokeStyle = paint
    c.lineWidth = wide
    c.lineCap = c.lineJoin = 'round'
    c.stroke()
  }
  const disc = (paint: string, x: number, y: number, r: number, ry = r) => { c.fillStyle = paint; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2); c.fill() }
  /** Draws in the box of a picture with the corner of it at 0. */
  const inside = (name: string, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = spots[name]
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    c.translate(x, y)
    draw(w, h)
    c.restore()
    c.globalAlpha = 1
  }
  /** Sixty years: rubbed edges, thin scratches, brown spots. */
  const age = (w: number, h: number, under: string, much = 1) => {
    for (let i = 0; i < 260 * much; i++) {
      const edge = random() < .7, x = random() * w, y = edge ? (random() < .5 ? 0 : h) + between(-14, 14) : random() * h
      c.globalAlpha = between(.1, .75)
      disc(under, random() < .3 && edge ? (random() < .5 ? 0 : w) + between(-10, 10) : x, y, between(.6, edge ? 9 : 3.2), between(.6, 4))
    }
    for (let i = 0; i < 26 * much; i++) {
      const x = random() * w, y = random() * h
      c.globalAlpha = between(.08, .3)
      line(under, between(.6, 1.6), [[x, y], [x + between(-60, 60), y + between(-12, 12)]])
    }
    c.globalAlpha = 1
  }
  const paper = (w: number, h: number, colour: string) => {
    box(colour, 0, 0, w, h)
    for (let i = 0; i < 40; i++) { c.globalAlpha = between(.01, .035); disc(random() < .5 ? '#6f5a35' : '#ffffff', random() * w, random() * h, between(20, 120)) }
    c.globalAlpha = 1
    const g = c.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, 'rgba(255,255,255,.10)')
    g.addColorStop(.5, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(70,48,20,.18)')
    box(g, 0, 0, w, h)
  }

  box('#777', 0, 0, side, side)
  inside('sign', (w, h) => {
    box('#1c4a3a', 0, 0, w, h)
    for (let i = 0; i < 700; i++) { c.globalAlpha = between(.02, .09); box(random() < .5 ? '#000' : '#8fd0b0', random() * w, random() * h, between(40, 300), between(.6, 2)) }
    c.globalAlpha = 1
    c.strokeStyle = cream
    c.lineWidth = 9
    c.strokeRect(24, 24, w - 48, h - 48)
    c.lineWidth = 3
    c.strokeRect(40, 40, w - 80, h - 80)
    c.letterSpacing = '34px'
    words('BREKKA', '#0c2019', w / 2 + 22, 254, 232)
    words('BREKKA', cream, w / 2 + 16, 247, 232)
    c.letterSpacing = '0px'
    // The house on one side, the ridge behind it on the other.
    for (const s of [0, 1]) {
      const x = s ? w - 214 : 74
      line(cream, 7, [[x, 236], [x, 170], [x + 28, 132], [x + 112, 132], [x + 140, 170], [x + 140, 236], [x, 236]])
      line(cream, 7, [[x - 10, 170], [x + 150, 170]])
      for (let i = 0; i < 3; i++) box(cream, x + 24 + i * 38, 188, 18, 26)
    }
    words('S Í Ð A N   1 9 6 4', cream, w / 2, 304, 40, undefined, 700)
    age(w, h, '#5d5340', 2.2)
  })
  const flag = (w: number, h: number) => {
    // 7+1+2+1+14 by 7+1+2+1+7.
    const u = w / 25, v = h / 18
    box('#0d3a86', 0, 0, w, h)
    box('#f4f1ea', 7 * u, 0, 4 * u, h)
    box('#f4f1ea', 0, 7 * v, w, 4 * v)
    box('#c8202f', 8 * u, 0, 2 * u, h)
    box('#c8202f', 0, 8 * v, w, 2 * v)
    for (let i = 0; i < 7; i++) {
      const x = (i + .5) * w / 7, g = c.createLinearGradient(x - 40, 0, x + 40, 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(.5, i % 2 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.12)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      box(g, x - 40, 0, 80, h)
    }
  }
  inside('flag', flag)
  inside('flagsmall', flag)
  inside('poster', (w, h) => {
    paper(w, h, '#ead9b4')
    const g = c.createLinearGradient(0, 40, 0, 560)
    g.addColorStop(0, '#1d4b78')
    g.addColorStop(.55, '#e98a4c')
    g.addColorStop(1, '#f6cf86')
    box(g, 34, 34, w - 68, 530)
    disc('#fff0c0', 390, 372, 52)
    line('#28405c', 1, [[34, 420], [120, 330], [210, 322], [300, 402], [420, 436], [526, 402], [526, 564], [34, 564]], true, '#28405c')
    line('#1b2c3d', 1, [[34, 470], [190, 432], [360, 486], [526, 452], [526, 564], [34, 564]], true, '#1b2c3d')
    line('#c9b48b', 1, [[180, 564], [262, 478], [282, 478], [380, 564]], true, '#c9b48b')
    // A small red tractor in a great hurry.
    box('#b3231c', 236, 486, 92, 34); box('#b3231c', 292, 452, 40, 40); box('#1a2229', 298, 458, 28, 22)
    disc('#15181b', 316, 528, 27); disc('#e4d9b8', 316, 528, 10); disc('#15181b', 250, 534, 17); disc('#e4d9b8', 250, 534, 6)
    words('SUMARMÓT', ink, w / 2, 664, 122, w - 80)
    words('INGJALDSSANDUR', oxide, w / 2, 722, 50, w - 90)
    words('Kaffi · kappakstur · kvöldsól', ink, w / 2, 764, 32, w - 90, 700)
    age(w, h, '#a58c5a')
  })
  inside('plan', (w, h) => {
    box('#17467c', 0, 0, w, h)
    for (let x = 0; x < w; x += 20) { c.globalAlpha = x % 100 ? .12 : .28; box('#cfe6ff', x, 0, 1, h) }
    for (let y = 0; y < h; y += 20) { c.globalAlpha = y % 100 ? .12 : .28; box('#cfe6ff', 0, y, w, 1) }
    c.globalAlpha = .92
    const pen = '#e3f1ff'
    const ring = (x: number, y: number, r: number) => { c.strokeStyle = pen; c.lineWidth = 2.6; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke() }
    // A racing cart from the side and from above, with a sail nobody has tried yet.
    line(pen, 3, [[90, 236], [150, 236], [180, 200], [300, 186], [356, 140], [440, 140], [470, 190], [560, 206], [590, 236], [90, 236]])
    line(pen, 2, [[356, 140], [380, 186], [470, 190]])
    for (const x of [170, 500]) { ring(x, 240, 44); ring(x, 240, 30); ring(x, 240, 8); for (let i = 0; i < 6; i++) line(pen, 1.6, [[x + 8 * Math.cos(i), 240 + 8 * Math.sin(i)], [x + 30 * Math.cos(i), 240 + 30 * Math.sin(i)]]) }
    line(pen, 2, [[410, 140], [410, 40], [330, 118], [410, 118]])
    line(pen, 1.4, [[90, 306], [590, 306]]); line(pen, 1.4, [[90, 296], [90, 316]]); line(pen, 1.4, [[590, 296], [590, 316]])
    words('2,40 m', pen, 340, 334, 26, undefined, 700)
    line(pen, 2.4, [[110, 400], [190, 380], [540, 380], [590, 420], [590, 450], [540, 490], [190, 490], [110, 470], [110, 400]])
    for (const [x, y] of [[170, 362], [500, 362], [170, 508], [500, 508]]) { c.strokeStyle = pen; c.lineWidth = 2.4; c.strokeRect(x - 44, y - 11, 88, 22) }
    line(pen, 1.4, [[640, 60], [640, 520]])
    words('ELDFLAUG 2', pen, 716, 96, 38, 140)
    for (let i = 0; i < 9; i++) line(pen, 1.3, [[656, 130 + i * 24], [656 + between(60, 118), 130 + i * 24]])
    ring(716, 430, 52); ring(716, 430, 20); line(pen, 1.4, [[656, 430], [776, 430]]); line(pen, 1.4, [[716, 370], [716, 490]])
    c.globalAlpha = 1
    // Somebody put a mug down.
    c.strokeStyle = 'rgba(70,40,15,.38)'; c.lineWidth = 7; c.beginPath(); c.arc(596, 90, 46, .4, 5.9); c.stroke()
    age(w, h, '#7d9bbd', .5)
  })
  const crayon = (colour: string, wide: number, points: readonly (readonly [number, number])[], close = false) => {
    for (let k = 0; k < 3; k++) { c.globalAlpha = .45; line(colour, wide * between(.6, 1), points.map(([x, y]) => [x + between(-2.6, 2.6), y + between(-2.6, 2.6)] as const), close) }
    c.globalAlpha = 1
  }
  const scribble = (colour: string, x: number, y: number, w: number, h: number, step = 7) => {
    const path: [number, number][] = []
    for (let i = 0; i * step < w; i++) path.push([x + i * step + between(-2, 2), y + (i % 2 ? h : 0) + between(-5, 5)])
    c.globalAlpha = .62
    line(colour, 6, path)
    c.globalAlpha = 1
  }
  const round = (x: number, y: number, r: number) => Array.from({ length: 22 }, (_, i) => [x + r * Math.cos(i / 21 * 6.4), y + r * Math.sin(i / 21 * 6.4)] as const)
  inside('drawing1', (w, h) => {
    // A red tractor with a very happy sun.
    paper(w, h, '#f6f2e6')
    scribble('#4d9b3c', 10, 268, 460, 40)
    scribble('#d22b25', 130, 150, 170, 66)
    crayon('#a81612', 5, [[128, 146], [304, 146], [304, 222], [128, 222]], true)
    crayon('#223a8c', 5, [[214, 146], [222, 82], [300, 82], [304, 146]])
    for (const [x, y, r] of [[156, 238, 30], [282, 226, 46]]) { scribble('#26262b', x - r * .8, y - r * .6, r * 1.6, r * 1.2, 6); crayon('#111', 7, round(x, y, r)) }
    scribble('#f3b51d', 372, 32, 60, 52, 6); crayon('#e59a12', 6, round(400, 58, 36))
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; crayon('#e59a12', 5, [[400 + 46 * Math.cos(a), 58 + 46 * Math.sin(a)], [400 + 68 * Math.cos(a), 58 + 68 * Math.sin(a)]]) }
    crayon('#7a7a80', 5, [[150, 146], [150, 104], [140, 92], [156, 78], [142, 62]])
  })
  inside('drawing2', (w, h) => {
    // A red car, flames behind it, and a sheep that watches.
    paper(w, h, '#f1ede0')
    scribble('#8a8f96', 6, 250, 468, 34, 9)
    scribble('#c01f2c', 120, 176, 230, 56)
    crayon('#8c0f1c', 6, [[112, 232], [118, 184], [176, 172], [214, 128], [300, 128], [330, 172], [372, 188], [374, 232]], true)
    crayon('#3f7fd0', 5, [[196, 168], [222, 138], [292, 138], [312, 168]], true)
    for (const x of [174, 316]) { scribble('#222', x - 24, 216, 48, 40, 6); crayon('#111', 7, round(x, 236, 28)) }
    for (const [colour, long] of [['#f08a1c', 92], ['#f6d02c', 58]] as const) crayon(colour, 9, [[110, 196], [110 - long, 184], [110 - long * .6, 206], [110 - long * 1.1, 222], [110, 224]])
    crayon('#777', 6, round(420, 204, 26)); crayon('#777', 6, round(408, 196, 20)); crayon('#222', 9, round(446, 194, 9))
    crayon('#222', 5, [[408, 228], [408, 250]]); crayon('#222', 5, [[430, 228], [430, 250]])
    for (let i = 0; i < 5; i++) crayon('#5a93d8', 5, [[40 + i * 90, 40 + (i % 2) * 16], [70 + i * 90, 30 + (i % 2) * 16], [100 + i * 90, 42 + (i % 2) * 16]])
  })
  inside('drawing3', (w, h) => {
    // The house under its green roof, and the northern lights.
    paper(w, h, '#e9e6dc')
    scribble('#1c2c5e', 4, 6, 476, 150, 8)
    for (const [colour, y] of [['#3fc67a', 54], ['#8b5fd0', 84], ['#59d98f', 110]] as const) crayon(colour, 12, Array.from({ length: 14 }, (_, i) => [i * 38, y + 20 * Math.sin(i * .9 + y)] as const))
    scribble('#4b9440', 4, 262, 476, 60, 8)
    box('#fbfaf5', 150, 176, 180, 92)
    crayon('#444', 5, [[150, 176], [330, 176], [330, 268], [150, 268]], true)
    scribble('#3f8f45', 146, 134, 188, 40, 6)
    crayon('#246b2f', 6, [[136, 178], [176, 128], [304, 128], [344, 178]], true)
    for (const x of [170, 214, 284]) { box('#f7cf3d', x, 194, 26, 26); crayon('#444', 4, [[x, 194], [x + 26, 194], [x + 26, 220], [x, 220]], true) }
    crayon('#5b3418', 6, [[232, 268], [232, 228], [260, 228], [260, 268]])
  })
  inside('calendar', (w, h) => {
    paper(w, h, chalk)
    const g = c.createLinearGradient(0, 0, 0, 250)
    g.addColorStop(0, '#7fb2d8'); g.addColorStop(.6, '#dfeaf0'); g.addColorStop(1, '#6e8f4c')
    box(g, 16, 16, w - 32, 236)
    line('#4d5f6f', 1, [[16, 190], [90, 104], [150, 98], [230, 176], [300, 150], [384, 196], [384, 252], [16, 252]], true, '#4d5f6f')
    box('#6f8f45', 16, 204, w - 32, 48)
    box('#fbfaf5', 210, 184, 70, 30); line('#2f7a45', 1, [[204, 184], [222, 166], [268, 166], [286, 184]], true, '#2f7a45')
    words('JÚNÍ', oxide, w / 2, 314, 62)
    for (let i = 0; i < 30; i++) {
      const x = 46 + (i + 2) % 7 * 51, y = 362 + Math.floor((i + 2) / 7) * 48
      words(String(i + 1), (i + 2) % 7 === 6 ? oxide : ink, x, y, 30, undefined, 700)
      if (i < 16) line('rgba(40,70,140,.75)', 3, [[x - 14, y - 22], [x + 14, y + 2]])
      if (i === 16) { c.strokeStyle = '#c8202f'; c.lineWidth = 4; c.beginPath(); c.ellipse(x, y - 10, 24, 20, .2, 0, 6.5); c.stroke() }
    }
    age(w, h, '#8a7446', .4)
  })
  inside('624', (w, h) => {
    box('#d9a62a', 0, 0, w, h)
    c.strokeStyle = '#191b1d'; c.lineWidth = 16; c.strokeRect(20, 20, w - 40, h - 40)
    words('624', '#191b1d', w / 2, 296, 252, w - 70)
    age(w, h, '#8a4a2a', 2)
    for (const [x, y] of [[42, 42], [w - 42, 42], [42, h - 42], [w - 42, h - 42]]) disc('#6b6358', x, y, 8)
  })
  inside('clock', (w, h) => {
    box('#efe9d8', 0, 0, w, h)
    const x = w / 2, y = h / 2
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2, r = i % 5 ? 132 : 122
      line(ink, i % 5 ? 2 : 7, [[x + Math.sin(a) * r, y - Math.cos(a) * r], [x + Math.sin(a) * 140, y - Math.cos(a) * 140]])
    }
    for (let i = 1; i <= 12; i++) words(String(i), ink, x + Math.sin(i / 6 * Math.PI) * 98, y - Math.cos(i / 6 * Math.PI) * 98 + 13, 36)
    // Ten to ten: the sun is still up, and nobody has gone to bed.
    line(ink, 10, [[x + 12, y + 8], [x - 58, y - 38]])
    line(ink, 7, [[x - 14, y + 12], [x + 92, y - 60]])
    disc(oxide, x, y, 9)
  })
  inside('radio', (w, h) => {
    box('#3b2415', 0, 0, w, h)
    box('#c7b58c', 14, 14, 300, h - 28)
    for (let i = 0; i < 40; i++) for (let j = 0; j < 30; j++) { c.globalAlpha = .55; disc('#5b4a2c', 20 + i * 7.4, 20 + j * 7.8, 2.1) }
    c.globalAlpha = 1
    const g = c.createLinearGradient(330, 0, 466, 0)
    g.addColorStop(0, '#ffd98a'); g.addColorStop(1, '#f2a945')
    box(g, 330, 22, 136, 110)
    for (let i = 0; i < 14; i++) box('#5a2c10', 340 + i * 9, 36, 2, i % 3 ? 12 : 24)
    box('#c8202f', 392, 28, 4, 98)
    words('MHz', '#5a2c10', 398, 104, 26)
  })
  inside('drum', (w, h) => {
    box('#d8cda8', 0, 0, w, h)
    box('#20303a', 0, 0, w, 70); box('#20303a', 0, h - 46, w, 46)
    words('GÍROLÍA', '#20303a', w / 2, 196, 128, w - 50)
    words('BREKKA  ·  200 L', '#d8cda8', w / 2, 52, 42)
    disc('#c8202f', 62, 120, 30)
    age(w, h, '#7a5a34', 1.6)
  })
  for (const [name, text] of [['plate1', 'Í 624'], ['plate2', 'Í 1964'], ['plate3', 'Í 17']] as const) inside(name, (w, h) => {
    box('#17191b', 0, 0, w, h)
    c.strokeStyle = '#d9d6cd'; c.lineWidth = 5; c.strokeRect(9, 9, w - 18, h - 18)
    words(text, '#e8e5dc', w / 2, 84, 92, w - 50)
    age(w, h, '#7b4a2b', .7)
  })
  const label = (name: string, ground: string, band: string, text: string, tone: string) => inside(name, (w, h) => {
    box(ground, 0, 0, w, h)
    box(band, 0, h * .12, w, h * .14)
    box(band, 0, h * .80, w, h * .08)
    words(text, tone, w / 2, h * .70, h * .46, w - 30)
    age(w, h, '#6b5a40', .5)
  })
  label('can1', '#efe3c6', '#c8202f', 'LAKK', '#8c1520')
  label('can2', '#f1ede0', '#23527c', 'GRUNNUR', '#1d3c5c')
  label('can3', '#e9c13c', '#1d2327', 'SMURNING', '#1d2327')
  label('can4', '#dfe5e2', '#2f7a52', 'TJARA', '#20332a')
  label('can5', '#26303a', '#e08a2c', 'MÁLNING', '#f0dcb0')
  for (const [name, text] of [['box1', 'SKRÚFUR'], ['box2', 'PERUR']] as const) inside(name, (w, h) => {
    box('#f3efe3', 0, 0, w, h)
    box('#c8202f', 0, 0, w, 16)
    words(text, ink, w / 2, 66, 48, w - 20)
  })
  inside('photo1', (w, h) => {
    // The first tractor of the farm, before anybody owned a film with colours in it.
    box('#efe8d6', 0, 0, w, h)
    const g = c.createLinearGradient(0, 14, 0, 226)
    g.addColorStop(0, '#d9d2c0'); g.addColorStop(.62, '#b4ab96'); g.addColorStop(.63, '#7d7562'); g.addColorStop(1, '#5e5747')
    box(g, 14, 14, w - 28, h - 28)
    line('#8b8370', 1, [[14, 140], [80, 80], [150, 76], [230, 132], [306, 112], [306, 150], [14, 150]], true, '#8b8370')
    box('#332e25', 110, 134, 96, 28); box('#332e25', 178, 104, 32, 40)
    disc('#1d1914', 194, 168, 27); disc('#8b8370', 194, 168, 9); disc('#1d1914', 122, 174, 16); disc('#8b8370', 122, 174, 5)
  })
  inside('photo2', (w, h) => {
    box('#f2ecdf', 0, 0, w, h)
    const g = c.createLinearGradient(0, 14, 0, 200)
    g.addColorStop(0, '#6fa3cc'); g.addColorStop(1, '#e8d9b8')
    box(g, 14, 14, w - 28, h - 28)
    box('#3d6e93', 14, 128, w - 28, 40); box('#8a8d62', 14, 164, w - 28, 62)
    // The boat, freshly tarred.
    line('#27201a', 1, [[70, 150], [250, 150], [226, 190], [96, 190]], true, '#7c2a20')
    line('#e8e2d2', 6, [[68, 152], [252, 152]]); line('#4a3b2c', 6, [[160, 150], [160, 56]]); line('#4a3b2c', 1, [[160, 60], [160, 138], [222, 138]], true, '#efe6cf')
  })
  inside('heights', (w, h) => {
    paper(w, h, '#a78560')
    for (let y = 0; y < h; y += 3) { c.globalAlpha = between(.02, .1); box('#4d3118', 0, y, w, 1.4) }
    c.globalAlpha = 1
    // Three children of three generations, one pencil line for every summer.
    const marks: readonly (readonly [number, string])[] = [[.24, '2'], [.30, '3'], [.355, '4'], [.45, '6'], [.54, '8'], [.62, '10'], [.72, '12'], [.86, '15']]
    for (const [up, age] of marks) {
      const y = h * (1 - up * .97)
      line(age === '4' ? '#c8202f' : '#241a12', age === '4' ? 6 : 3.5, [[10, y], [66, y + between(-3, 3)]])
      words(age, age === '4' ? '#c8202f' : '#241a12', 84, y + 11, 32, 36, 700)
    }
  })

  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  map.name = 'Pictures on the workshop walls'
  return map
}
