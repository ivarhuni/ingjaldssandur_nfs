import type { SplitChoice } from './split-layout'

// The split screen setting's three pictures, for a child who cannot read:
// side by side, top and bottom, and together and apart. One drawing serves
// the settings row, the two-player setup and the player-count card.
//
// Structure for the settings row's animation (the menu lane owns the turn):
// the two seat halves and the glowing divider sit in one `.split-turn` group,
// rotated by splitTurn[choice]; the two cars (`.seat-car`) stay upright
// outside it. At 0 the group is top and bottom with seat one on top.

const ink='#06162d', paper='#f4fbff', ice='#5de8ee', gold='#ffca47'
export const seatColour = [ice, gold] as const

/** The group's rotation in degrees for each layout. */
export const splitTurn = {side:-90, stack:0, dynamic:-55} as const

// Each car seen from behind, in its own seat's colour, where the layout puts it.
const seats:Record<SplitChoice,[number,number,number][]>={
  side:[[-17,7,1],[17,7,1]],
  stack:[[0,-10,.78],[0,12,.78]],
  dynamic:[[-15,-4,.92],[15,8,.92]],
}
function car(seat:0|1,[x,y,scale]:[number,number,number]) {
  return `<g class="seat-car" data-seat="${seat+1}" transform="translate(${x} ${y}) scale(${scale})">
    <path fill="${seat ? gold : ice}" stroke="${ink}" stroke-width="2" d="M-9 6v-5l3.4-7h11.2L9 1v5Z"/>
    <path fill="${ink}" d="M-4.6-4.4h9.2l1.8 3.6H-6.4Z"/>
    <path fill="${paper}" d="M-7.4 2.2h3.2v1.8h-3.2ZM4.2 2.2h3.2v1.8H4.2Z"/>
    <rect fill="${ink}" x="-9.4" y="5.6" width="4.4" height="3.2" rx="1"/><rect fill="${ink}" x="5" y="5.6" width="4.4" height="3.2" rx="1"/>
  </g>`
}

/**
 * The screen itself, as a nested picture at (x, y) of the given size in the
 * caller's units. Seat one is cyan, seat two amber, the divider a lit seam.
 */
export function splitScreen(choice:SplitChoice, x:number, y:number, width:number, height:number) {
  const apart=choice==='dynamic'
  return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="-35 -22 70 44" overflow="hidden" data-layout="${choice}">
    <g class="split-turn" style="rotate:${splitTurn[choice]}deg">
      <path fill="${ice}" d="M-60-60h120v60h-120Z"/>
      <path fill="${gold}" d="M-60 0h120v60h-120Z"/>
      <path class="divider-glow" stroke="${apart ? paper : ink}" stroke-opacity="${apart ? .45 : .5}" stroke-width="${apart ? 7 : 4.5}" d="M-60 0h120"/>
      <path class="divider" stroke="${apart ? paper : ink}" stroke-width="${apart ? 2.6 : 2.2}" d="M-60 0h120"/>
    </g>
    ${car(0,seats[choice][0])}${car(1,seats[choice][1])}
    ${apart ? `<path class="split-spark" fill="${paper}" stroke="${ink}" stroke-width="1.2" d="M0-6l1.8 4.2L6 0l-4.2 1.8L0 6l-1.8-4.2L-6 0l4.2-1.8Z"/>` : ''}
  </svg>`
}

/** The settings row's picture: the inner markup of an 88 x 72 illustration. */
export function splitLayoutArt(choice:SplitChoice) {
  return `<rect fill="#14304b" stroke="${ink}" stroke-width="3" x="5" y="8" width="78" height="52" rx="6"/>
    ${splitScreen(choice,9,12,70,44)}
    <path fill="#779bb5" stroke="${ink}" stroke-width="3" d="M35 61h18l2 5H33Z"/>`
}

/** The same picture as a standalone image, for the two-player setup screen. */
export function splitLayoutPicture(choice:SplitChoice) {
  return `<svg class="split-layout-picture" data-layout="${choice}" viewBox="0 0 88 72" aria-hidden="true" focusable="false">${splitLayoutArt(choice)}</svg>`
}
