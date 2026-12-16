import { tr } from './i18n'

// The display name of the 'arena' mode. The mode ID, the 'airport' track and
// every save key stay language-independent; only this label is translated.
export const arenaName = () => tr('Karmageddon','Kassabíla Karmageddon')

// The words of the name, top line first, for headings and signs that stack them.
export const arenaNameLines = () => arenaName().split(' ')

// A two-word name stacks so the heading ends before the map beside it. A
// one-word name keeps one line and is capped by the viewport width instead.
export function arenaHeading() {
  const words=arenaNameLines()
  return words.length>1 ? '<span class="name-stack">'+words.map(w=>'<span>'+w+'</span>').join(' ')+'</span>'
    : '<span class="name-cap">'+words[0]+'</span>'
}

// A menu entry or a setting row keeps a two-word name on one line, scaled
// down only when its box is too narrow. A one-word name always fits.
export function arenaMenuName() {
  const name=arenaName()
  return name.includes(' ') ? '<span class="name-fit">'+name+'</span>' : name
}

// A start button names the mode where its label box is wide enough and falls
// back to a short verb where the full label would wrap.
export const arenaStart = () => '<span class="name-full">'+tr('Start '+arenaName(),'Hefja '+arenaName())+
  '</span><span class="name-short">'+tr('Play','Spila')+'</span>'
