import { EASE_IN, EASE_OUT, POP } from './flow'
import type { MenuCue } from './menu-sound'

const back = new URL('./art/cup/present-back.webp', import.meta.url).href
const front = new URL('./art/cup/present-front.webp', import.meta.url).href
const lid = new URL('./art/cup/present-lid.webp', import.meta.url).href

// What a race gave is a present. A box drops in, the lid flies off and the new
// plate rises out of it. A stamp on the way there leaves the box shut and lets
// one more of its five flowers bloom.

/** How the presents are heard and felt, and whether they may move. Set once by the game. */
export const presentVoice: { cue?(name: MenuCue, value?: number): void, thump?(strong: number): void, moving(): boolean } = { moving: () => false }

const flower = '<svg viewBox="-12 -12 24 24">' + Array.from({ length: 6 }, (_, i) => `<ellipse rx="3.7" ry="5.6" cy="-5.8" transform="rotate(${i * 60})"/>`).join('') + '<circle r="3.3"/></svg>'
export const flowersFull = 5
export function flowers(stamps: number) {
  const open = Math.min(flowersFull, stamps)
  return `<i class="present-flowers" aria-hidden="true">${Array.from({ length: flowersFull }, (_, i) => `<span class="${i < open ? 'on' : ''}${i === open - 1 ? ' new' : ''}">${flower}</span>`).join('')}</i>`
}
export const presentBox = (inside = '') =>
  `<i class="present-box" aria-hidden="true"><img src="${back}" alt="">${inside}<img src="${front}" alt=""><img class="present-lid" src="${lid}" alt=""></i>`

/** When the box lands, opens, and is taken away again. */
export const presentTimes = { opens: 1050, stays: 6200 }

/** Hand it over: `after` ms from now, over a page that is already there. Resolves when the box has been opened long enough. */
export function openPresent(notice: HTMLElement, after: number, leaves: boolean) {
  const { cue, thump } = presentVoice, motion = presentVoice.moving(), gift = notice.dataset.kind === 'plates'
  const at = (ms: number, fn: () => void) => setTimeout(() => { if (notice.isConnected) fn() }, after + ms)
  const box = notice.querySelector<HTMLElement>('.present-box')!, top = notice.querySelector<HTMLElement>('.present-lid')!
  if (gift) notice.dataset.open = ''
  if (!motion) {
    if (leaves) setTimeout(() => notice.remove(), 5200)
    return
  }
  const opens = after + presentTimes.opens
  box.animate([{ translate: '0 -120vh', rotate: '-9deg' }, { translate: '0 0', rotate: '0deg' }], { duration: 360, delay: after, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'backwards' })
  // It gives when it lands, and something in it wants to come out.
  box.animate([{ scale: '1' }, { scale: '1.13 .84' }, { scale: '.95 1.07' }, { scale: '1' }], { duration: 300, delay: after + 360, easing: EASE_OUT })
  box.animate([0, -4, 4, -5, 5, 0].map(turn => ({ rotate: turn + 'deg' })), { duration: 380, delay: after + (gift ? 670 : 1700), iterations: gift ? 1 : 2 })
  at(360, () => { cue?.('land'); thump?.(.5) })
  for (const word of notice.querySelectorAll('strong,.present-note')) word.animate([{ opacity: 0, translate: '0 2vh' }, { opacity: 1, translate: '0 0' }], { duration: 260, delay: gift ? opens + 240 : after + 420, easing: EASE_OUT, fill: 'backwards' })
  if (gift) {
    top.animate([{ translate: '0 0', rotate: '0deg', opacity: 1 }, { opacity: 1, offset: .6 }, { translate: '-46% -150%', rotate: '-64deg', opacity: 0 }], { duration: 520, delay: opens, easing: EASE_OUT, fill: 'both' })
    const plates = [...notice.querySelectorAll<HTMLElement>('.present-plates canvas')]
    plates.forEach((plate, i) => plate.animate([{ translate: '0 27vh', scale: '.42', opacity: 0 }, { translate: '0 20vh', scale: '.5', opacity: 1, offset: .16 }, { translate: '0 0', scale: '1', opacity: 1 }],
      { duration: 460, delay: opens + 60 + i * 130, easing: POP, fill: 'backwards' }))
    burst(box, opens)
    at(presentTimes.opens, () => { cue?.('plate'); thump?.(.75) })
  } else {
    const open = notice.querySelector<HTMLElement>('.present-flowers .new')
    open?.animate([{ scale: '0', rotate: '-120deg' }, { scale: '1', rotate: '0deg' }], { duration: 380, delay: after + 900, easing: POP, fill: 'backwards' })
    at(900, () => { cue?.('tick'); thump?.(.3) })
  }
  // The page under it never moves: it lies over the picture and goes by itself.
  if (leaves) at(presentTimes.stays, () => {
    void notice.animate([{ translate: '0 0', opacity: 1 }, { translate: '0 9vh', opacity: 0 }], { duration: 180, easing: EASE_IN, fill: 'forwards' }).finished.then(() => notice.remove(), () => {})
  })
}

/** Spring flowers out of the box, each on its own way. */
function burst(box: HTMLElement, delay: number) {
  for (let i = 0; i < 16; i++) {
    const petal = document.createElement('span'), side = (i / 15 - .5) * 2, high = 18 + (i * 7 % 5) * 5
    petal.className = 'present-petal'
    petal.innerHTML = flower
    petal.style.setProperty('--tone', ['#ffca47', '#5de8ee', '#ff6a45', '#fff4e4'][i % 4])
    box.append(petal)
    void petal.animate([
      { translate: '0 0', rotate: '0deg', scale: '.3', opacity: 1, easing: EASE_OUT },
      { translate: side * 24 + 'vh ' + -high + 'vh', rotate: side * 200 + 'deg', scale: '1', opacity: 1, offset: .42, easing: 'cubic-bezier(.4,0,1,.7)' },
      { translate: side * 31 + 'vh ' + (14 - high * .3) + 'vh', rotate: side * 420 + 'deg', scale: '.8', opacity: 0 },
    ], { duration: 1150 + i * 23, delay: delay + (i % 4) * 25, fill: 'both' }).finished.then(() => petal.remove(), () => {})
  }
}
