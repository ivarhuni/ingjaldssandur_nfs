// Draw these once for each race. Changing stage only switches the visible
// group. The amber key and its arrow belong together even with text off.
export const driftAction=`<svg class="hud-drift-action" viewBox="0 0 56 56" aria-hidden="true"
    fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
  <g class="hud-press">
    <path d="M8 48H48" stroke="#ffc147" stroke-width="7"/>
    <path d="M21 6H35V24H46L28 41 10 24H21Z" fill="#fff7d8" stroke="#ffc147" stroke-width="3"/>
  </g>
  <g class="hud-lift">
    <path d="M9 49H47" stroke="#ffc147" stroke-width="7"/>
    <path d="M22 39H34V22H46L28 4 10 22H22Z" fill="#fff" stroke-width="3"/>
    <path d="M12 38V33M44 38V33" stroke-width="4"/>
  </g>
  <g class="hud-wheel">
    <circle cx="28" cy="33" r="19" stroke="#d9f5ff" stroke-width="6"/>
    <path d="M10 30 28 36 46 30M28 36V51" stroke="#d9f5ff"/>
    <circle cx="28" cy="35" r="7" fill="#0d263b" stroke-width="3"/>
    <path class="hud-drift-bend" d="M8 17Q28 -5 47 15L47 4M47 15L36 15" stroke="#ffcb4e" stroke-width="5"/>
    <path class="hud-drift-straight" d="M28 26V4M18 14L28 4 38 14" stroke-width="7"/>
  </g>
  <g class="hud-drift-go" stroke="none">
    <path d="M5 6H21L39 28 21 50H5L23 28Z" fill="currentColor"/>
    <path d="M25 6H37L55 28 37 50H25L43 28Z" fill="#fff"/>
    <path d="M0 19H11L15 24H5ZM0 37H11L15 32H5Z" fill="currentColor"/>
  </g>
  <g class="hud-throttle">
    <path d="M9 5H21V24H28L15 40 2 24H9Z" fill="#edfff7" stroke="#66ffc2" stroke-width="3"/>
    <path d="M5 49H20" stroke="#66ffc2" stroke-width="6"/>
    <path d="M35 12H53L45 50H26Z" fill="#66ffc2" stroke="#fff" stroke-width="3"/>
    <path d="M39 20L34 42M46 20L41 42" stroke="#164444" stroke-width="3"/>
  </g>
  <g class="hud-recover">
    <path d="M13 4 4 52M43 4 52 52" stroke="#fff" stroke-width="4"/>
    <path d="M28 45V14M18 24L28 14 38 24" stroke="#ffcd58" stroke-width="7"/>
  </g>
  <path class="hud-pad-flags" d="M6 49V7L23 15 6 23M50 49V7L33 15 50 23"/>
  <path class="hud-pad-arc" d="M4 40Q22 -20 48 38M32 35L49 40 51 24"/>
  <path class="hud-pad-star" d="M28 2 36 20 54 28 36 36 28 54 20 36 2 28 20 20Z" fill="currentColor" stroke="#fff" stroke-width="3"/>
</svg>
<svg class="hud-drift-wait" viewBox="0 0 56 56" aria-hidden="true"
    fill="none" stroke="#ffd572" stroke-width="6" stroke-linecap="round">
  <path d="M13 7C13 23 25 22 25 28S13 33 13 49H43C43 33 31 34 31 28S43 23 43 7Z"
    fill="#1b344b" stroke="#f6fbff" stroke-width="4"/>
  <path d="M19 13H37L28 24ZM18 45H38L28 35Z" fill="#ffd572" stroke="none"/>
  <path d="M8 5H48M8 51H48M28 27V31"/>
</svg>`

// The outline is empty until physics actually crosses a tier. Keep the
// count visible against every lane colour, independently of the timer.
const spark=`<svg viewBox="0 0 38 32" aria-hidden="true">
  <path d="M21 2 25 11 35 15 24 20 18 30 14 20 4 16 15 11Z" stroke-linejoin="round" stroke-width="2.75"/>
  <path d="M21 7 20 16 9 16 16 13Z" fill="#fff"/>
</svg>`
export const driftSparks=`<div class="hud-drift-sparks" aria-hidden="true">${spark.repeat(3)}</div>`
