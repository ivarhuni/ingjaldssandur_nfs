// The button that is lit on a page. A click beside the buttons, or a page that
// hides them for a while, takes the focus away without choosing anything. The
// next press must not fall on whichever button happens to come first, which is
// the way out on most pages: it lights the same button again.

let last: HTMLElement | undefined
/** Somebody or something lit this. */
export function noteLit(target: EventTarget | null) { last = target as HTMLElement }
/** Nothing on the page is lit, and now the button from before is. False when one was lit all along, or none can be. */
export function lightAgain(page: HTMLElement) {
  const at = document.activeElement
  if (at && at !== page && page.contains(at) || !last || !page.contains(last)) return false
  last.focus({ preventScroll: true })
  return document.activeElement === last
}
/** A page of text has one button, and the arrows turn the text: a pad has no wheel. */
export function readOn(text: HTMLElement, down: boolean) { text.scrollTop += (down ? 1 : -1) * text.clientHeight * .4 }
