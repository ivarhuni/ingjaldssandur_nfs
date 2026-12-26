// The small drawings that the map and the shelf share.
export const ink='#0b243c'
export const star = '<path d="M0 -15 4 -5 15 -4 7 3 9 14 0 9 -9 14 -7 3 -15 -4 -4 -5Z" fill="#ffcb38" stroke="#4e301e" stroke-width="2"/><path d="M0 -10 2 -4 -7 -2 -3 -5Z" fill="#fff5a4"/>'
export function wheel(x:number,y:number,r:number) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}" stroke="#f9f6d8" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="${r*.46}" fill="#b2d5dd" stroke="none"/>`
}
export const stamp=`<svg aria-hidden="true" viewBox="-17 -17 34 34">${star}</svg>`
export const back=`<svg aria-hidden="true" viewBox="0 0 28 24" stroke="currentColor" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M12 3L3 12L12 21M4 12H26"/></svg>`
export const go='<svg aria-hidden="true" viewBox="0 0 30 32"><path fill="currentColor" d="M4 4Q4 1 7 3L27 14Q30 16 27 18L7 29Q4 31 4 28Z"/></svg>'
export const pickup=`<svg aria-hidden="true" viewBox="0 0 85 54" stroke-width="3" stroke="${ink}" stroke-linejoin="round">
  <path fill="#f35732" d="M4 22H30L34 6H55L66 22L79 25L81 40H4Z"/>
  <path fill="#b3f4fb" d="M37 11H53L61 22H35Z"/>
  <path d="M5 28H29M69 29H78" stroke="#ffdb7a" stroke-width="4"/>
  ${wheel(19,40,10)}${wheel(64,40,10)}
</svg>`
/** The yellow digger, and the snowmobile with its skis and handlebar in the colour that shows on the ground it stands on. */
export const digger=`<path fill="#ffbb2e" d="M36 39L46 9L54 12L65 39L61 43L49 22L44 41Z"/>
    <path fill="#ef7e1b" d="M59 37L67 36L66 51L49 51Z"/>
    <rect x="5" y="44" width="43" height="16" rx="8" fill="#13344a"/>
    <path stroke="#92b4bf" stroke-dasharray="1 5" d="M12 52H40"/>
    <path fill="#ffd133" d="M6 44V32H16L19 15H36L43 35V44Z"/><path fill="#91e3e7" d="M22 21H32L36 32H22Z"/>`
export const sledge=(ski=ink,bar=ski===ink?'#dff0fa':ski)=>`<path fill="#1b3242" d="M11 41H42L35 56H15Q5 53 11 41Z"/>
    <path stroke="#9ec3c9" d="M16 50H31"/><path fill="none" stroke="${ski}" d="M47 42L55 55M44 55H63Q68 55 68 50"/><path fill="none" stroke="${bar}" d="M37 33L31 20H24"/>
    <path fill="#92edf6" d="M43 28L42 10L58 32Z"/>
    <path fill="#fd4328" d="M6 27L32 32L42 24L59 30L66 42L42 45L7 38Z"/>
    <path d="M48 32L57 35" stroke="#ffe99a"/>`
