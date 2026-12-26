// The cards on Home by the date, the same rule as seasonFirst in src/menu-home.ts: the adventures first on every day, the
// drive home for Christmas after them from 1 to 26 December, then the Cup. Home reads the day each time it is drawn, so a check that runs over
// midnight asks for every drawing: homeShown(page) answers for the one that stands on the screen.

/** Its data-act, its data-home, and every door of Home in document order, on a day. */
export function homeOn(day) {
  const christmas = day.getMonth()===11 && day.getDate()<=26
  return {christmas, firstCard:'story', firstHome:'story',
    homeDoors:['story',...christmas?['mission-jol']:[],'cup','race','roam','garage','events','settings']}
}
// Runs in the page: notes the time whenever a new Home stands there, before anything else can happen.
function note() {
  if(window.homeDrawn) return
  const seen = window.homeDrawn = {home:undefined, at:undefined}
  const look = ()=>{
    const home = document.querySelector('#ui .home-menu')
    if(home && home!==seen.home) seen.at = Date.now()
    seen.home = home
  }
  look()
  new MutationObserver(look).observe(document,{childList:true,subtree:true})
}
/** Before the first load of a page; in a page that is open already it counts from now. */
export async function watchHome(page) {
  await page.addInitScript(note)
  await page.evaluate(note)
}
/** homeOn for the day on which the Home on the screen was drawn. */
export async function homeShown(page) {
  const at = await page.evaluate(()=>window.homeDrawn?.at)
  if(at===undefined) throw Error('no Home has been drawn, or nobody called watchHome before it')
  return homeOn(new Date(at))
}
