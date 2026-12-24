import { tr } from './i18n'
import { storyBook, storyTitle } from './story-book'
import { neonHex, neonSite, type NeonPlace } from './neon-save'
import { neonPicture } from './neon-art'
import { sagaChapters, sagaPath, type SagaPath } from './saga-chapters'
import { pullText, sagaStrip, stepPicture, stepTitle, switchOf } from './saga-trail'
import { atlasSigns, atlasTrail, lampLit, leverPoints, nightDefs, nightPaint, nightSky, nightVeil, stepPin } from './story-atlas-night'

export const atlasIds = [
  'year', 'christmas', 'roadworks', 'shepherd', 'fishing', 'birds',
  'kubb', 'bakery', 'quad', 'six', 'sled', 'heli', 'plane', 'haywing', 'plough',
] as const
export type AtlasId = typeof atlasIds[number]
export function selectedAtlasId(root:HTMLElement):AtlasId {
  const marker=root.querySelector<HTMLElement>('.sa-pin[aria-current="true"]')?.dataset.marker
  return atlasIds.find(id=>id===marker)??'year'
}
type Point = readonly [number,number]
type Place = [name:string, site:string, description:string]

// A storybook looking east, with north towards the sea at left. These are
// play markers in an illustrated 1600 × 900 spread, not navigation pins.
// Farm order, banks, river mouth, hall and old strip follow docs/geography.md
// and docs/landmarks.md. The mountain pass and distances are compressed.
const points:Record<AtlasId,Point> = {
  year:[940,230], christmas:[1320,553], roadworks:[1025,554], shepherd:[1133,261],
  fishing:[777,404], birds:[135,335], kubb:[755,585], bakery:[425,551],
  quad:[756,216], six:[246,613], sled:[1410,227],
  heli:[261,205], plane:[422,211], haywing:[583,217], plough:[352,302],
}
function places():Record<AtlasId,Place> {
  const strip=tr('Airstrip','Flugvöllur')
  return {
    year:[storyTitle(),'Brekka',tr('Choose a chapter','Veldu kafla')],
    christmas:[tr('Christmas Lights','Jólaljós'),'Hraun',tr('Light up the valley.','Kveiktu á jólaljósunum í dalnum.')],
    roadworks:[tr('Road crew','Vegavinna'),'Brekka',tr('Fix Road 624 with six machines.','Gerðu við veg 624 með sex vinnuvélum.')],
    shepherd:[tr('Drone shepherds','Smalað með dróna'),'Brekka',tr('Guide the sheep into the pen.','Rektu kindurnar í réttina.')],
    fishing:[tr('Fishing','Veiðiferð'),'Áin',tr('Follow the fish with your float.','Fylgdu fiskinum með flotholtinu.')],
    birds:[tr('Bird photography','Fuglamyndir'),'Sæbólsvík',tr('Photograph the birds on the shore.','Taktu myndir af fuglunum í fjörunni.')],
    kubb:[tr('Kubb Cup','Kubbmótið'),'Samkomuhúsið',tr('Knock down the king last.','Felldu kónginn síðast.')],
    bakery:[tr('Bread at Ástún','Brauðbakstur í Ástúni'),'Ástún',tr('Mix the dough and bake together.','Hrærið deigið og bakið saman.')],
    quad:[tr('Quad bike','Fjórhjól'),'Brekka',tr('Find the lost bells.','Finndu týndu bjöllurnar.')],
    six:[tr('Six-wheeler','Sexhjól'),'Ástún',tr('Help Gummi at his workshop.','Hjálpaðu Gumma á verkstæðinu.')],
    sled:[tr('Snowmobile','Snjósleði'),'Sandsheiði',tr('Follow the star trail.','Fylgdu stjörnuslóðinni.')],
    heli:[tr('Helicopter rescue','Þyrlubjörgun'),strip,tr('Fetch Gummi’s wheel and rescue Kolla’s lamb.','Sæktu hjólið hans Gumma og bjargaðu lambinu hennar Kollu.')],
    plane:[tr('Air mail','Flugpóstur'),strip,tr('Deliver mail to the farms.','Fljúgðu með póst á bæina.')],
    haywing:[tr('Hay wings','Heyflug'),strip,tr('Catch the updrafts and paint the sky.','Náðu uppstreyminu og skreyttu himininn.')],
    plough:[tr('Lights at Sæból','Ljósin á Sæbóli'),'Sæból',tr('Plough the road so Bettý can light up.','Ryðjið veginn svo Bettý geti kveikt ljósin.')],
  }
}

export function atlasPlace(id:AtlasId) {
  const [title,site,description]=places()[id]
  return {title,site,description}
}

const star = '<path d="M0 -15 4 -5 15 -4 7 3 9 14 0 9 -9 14 -7 3 -15 -4 -4 -5Z" fill="#ffcb38" stroke="#4e301e" stroke-width="2"/><path d="M0 -10 2 -4 -7 -2 -3 -5Z" fill="#fff5a4"/>'
const ink='#0b243c'
function at(x:number,y:number,art:string,scale=1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`
}
function wheel(x:number,y:number,r:number) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}" stroke="#f9f6d8" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="${r*.46}" fill="#b2d5dd" stroke="none"/>`
}
// An RAF roundel with its yellow ring, squashed a little for the three-quarter view.
function roundel(x:number,y:number,s:number) {
  return `<g stroke="none" transform="translate(${x} ${y}) scale(${s} ${+(s*.72).toFixed(2)})"><circle r="4.6" fill="#f5c22b"/><circle r="4" fill="#02529c"/><circle r="2" fill="#e6e4dc"/><circle r="1.5" fill="#dc1e35"/></g>`
}
function bike(six:boolean) {
  return `<path fill="#102638" d="M10 43H34L42 33L57 36L63 49H11Z"/>
    <path fill="${six?'#ffaf14':'#12c8cb'}" d="M5 41L9 30L32 34L43 29L62 32L69 44L57 42L40 49L21 41Z"/>
    <path fill="#fcffe1" d="M52 34L62 35L65 40L55 39Z"/>
    <path fill="none" d="M51 32L46 21H39M11 30H30"/>
    ${six?'<path fill="#cd6737" d="M5 20H34L31 31H8Z"/><path fill="none" d="M15 21V29M24 21V29"/>':'<path fill="#20384c" d="M16 28H34L37 34L18 32Z"/>'}
    ${wheel(six?14:19,48,10)}${six?wheel(34,48,10):''}${wheel(56,48,10)}`
}
const icons:Record<AtlasId,string> = {
  year:`<path d="M5 18H67V58Q47 53 36 62Q22 54 5 58Z" fill="#ec5f2c"/>
    <path fill="#fff6cf" d="M9 12Q25 10 36 18Q49 10 63 12V51Q48 48 36 56Q22 49 9 51Z"/>
    <path stroke="#b59065" d="M36 18V54M16 23L28 26M16 31L28 34M16 39L28 42"/>
    ${at(50,32,star,.78)}`,
  christmas:`<path fill="#93522f" d="M31 47H41V63H31Z"/><path fill="#008764" d="M36 10L18 31H24L11 44H20L8 56H64L52 44H61L48 31H54Z"/>
    <path d="M20 31Q35 40 48 28M17 44Q38 54 53 40" fill="none" stroke="#ffdf72"/>
    <circle fill="#ff512f" cx="26" cy="46" r="4"/><circle fill="#fff5b1" cx="42" cy="33" r="4"/>${at(36,12,star,.72)}`,
  roadworks:`<path fill="#ffbb2e" d="M36 39L46 9L54 12L65 39L61 43L49 22L44 41Z"/>
    <path fill="#ef7e1b" d="M59 37L67 36L66 51L49 51Z"/>
    <rect x="5" y="44" width="43" height="16" rx="8" fill="#13344a"/>
    <path stroke="#92b4bf" stroke-dasharray="1 5" d="M12 52H40"/>
    <path fill="#ffd133" d="M6 44V32H16L19 15H36L43 35V44Z"/><path fill="#91e3e7" d="M22 21H32L36 32H22Z"/> `,
  shepherd:`<path fill="none" d="M14 11V19L34 24L56 19V11M5 11H24M46 11H65"/>
    <rect x="24" y="16" width="23" height="12" rx="5" fill="#ffb71c"/><circle cx="36" cy="23" r="2" fill="#173040"/>
    <path d="M21 49V61M43 49V61" stroke-width="6"/>
    <path fill="#fffceb" d="M10 46Q10 38 17 38Q18 29 29 34Q37 28 43 35Q54 33 54 44Q55 55 44 54Q37 60 31 55Q23 60 18 54Q10 54 10 46Z"/>
    <path fill="#223747" d="M42 37Q51 34 62 39L59 49Q51 55 46 48Z"/><circle cx="54" cy="41" r="2" stroke="none" fill="white"/>`,
  fishing:`<path fill="#f78e42" d="M25 27L28 13Q38 13 44 26M32 44L38 56L49 44M50 34L65 23L62 36L66 49L49 42Z"/>
    <path fill="#46cbd2" d="M5 37Q20 11 51 29L56 37Q29 59 5 37Z"/>
    <path fill="#fff1bb" stroke="none" d="M10 38Q25 45 52 37Q31 53 10 38Z"/>
    <path d="M27 25Q35 34 27 45" fill="none"/><circle cx="19" cy="33" r="3" fill="#09233a"/>
    <path stroke="#007fa6" fill="none" d="M5 55Q12 62 18 55M46 55Q53 62 59 55"/> `,
  birds:`<path d="M27 33Q14 23 13 9L32 20Q45 14 51 22L59 25L48 29Q35 41 27 33Z" fill="#fffcdf"/>
    <path d="M51 22L62 25L51 28" fill="#f1ac25"/><circle cx="45" cy="22" r="1.5"/>
    <path fill="#2891aa" d="M7 35H23L26 30H47L51 35H65V59H7Z"/><circle cx="39" cy="46" r="13" fill="#fff2c4"/><circle cx="39" cy="46" r="7" fill="#143756"/><path d="M15 41H19" stroke="#fff3a3"/>`,
  kubb:`<path fill="#f5b665" d="M25 56V30H45V56Z"/><path d="M24 31L20 12L30 20L36 9L43 20L53 12L47 31Z" fill="#f34e25"/>
    <path fill="#f8c779" d="M7 40H19V60H7ZM53 40H65V60H53Z"/><path d="M30 40H41M34 50H39" stroke="#b27338"/>`,
  bakery:`<path d="M12 20Q7 10 16 10Q24 3 32 12L45 29L33 41Z" fill="#fff6de"/>
    <path d="M28 14L35 26M21 16L28 28" fill="none" stroke="#c59b72"/>
    <path d="M6 32H66Q61 57 44 59H28Q11 57 6 32Z" fill="#eb5436"/>
    <path d="M6 32H66M15 39H56" fill="none" stroke="#ffcd82"/><path d="M40 30L57 11Q65 9 63 15L51 30Z" fill="#ffc158"/>`,
  quad:bike(false), six:bike(true),
  heli:`<path d="M39 17V24M25 54H58L62 51M32 47V54M52 47V54" fill="none"/>
    <g class="sa-rotor"><path d="M13 14H64" stroke-width="4"/><path d="M16 14H25M49 14H61" stroke="#ffac29" stroke-width="2"/></g>
    <path fill="#ec472c" d="M4 22L11 21L16 31H24Q29 21 45 23Q64 23 66 40Q65 48 46 48H33Q25 45 23 39L10 35Z"/>
    <path fill="#79e6ee" d="M46 24Q62 23 65 38H46Z"/>
    <path stroke="#fff3c6" stroke-width="4" d="M34 29V41M28 35H40"/>
    <circle cx="9" cy="28" r="5" fill="#ffe78f"/>`,
  // The Spitfire in D-Day stripes and roundels, the near wing towards the viewer.
  plane:`<g transform="translate(0 3.5)"><path fill="#7d8c95" d="M49 29L49.6 27.3L50.2 25.7L50.7 24L51.2 22.4L51.7 20.7L52 19.1L52.3 17.4L52.5 15.7L52.6 14.1L52.5 12.4L52.2 10.8L50.7 9.1L49.5 9.1L47.2 10.8L45.8 12.4L44.6 14.1L43.5 15.7L42.5 17.4L41.6 19.1L40.7 20.7L39.9 22.4L39.1 24L38.4 25.7L37.6 27.3L37 29Z"/>
    <path fill="#4a6040" stroke="none" d="M52 19L52.3 17.4L52.5 15.7L52.6 14.1L52.5 12.4L52.1 10.8L50.7 9.1L49.5 9.1L47.2 10.8L45.8 12.4L44.6 14.1L43.6 15.7L42.6 17.4L41.6 19Z"/><path stroke="none" fill="#f4f1e6" d="M49.7 27L50.2 25.6L38.4 25.6L37.8 27ZM50.7 24.2L51.1 22.8L39.7 22.8L39 24.2ZM51.5 21.4L51.8 20L41.1 20L40.4 21.4Z"/><path stroke="none" fill="#23262b" d="M50.2 25.6L50.7 24.2L39 24.2L38.4 25.6ZM51.1 22.8L51.5 21.4L40.4 21.4L39.7 22.8Z"/>
    ${roundel(48.3,15,0.85)}
    <path fill="#4a6040" d="M6 30Q5 17 11 16Q16 17 17.5 29Z"/>
    <path fill="#7d8c95" d="M5 35Q5 29 16 29L33 27Q51 25 59 29L62 34L58 39Q47 42 33 41L15 38Q6 38 5 35Z"/>
    <path fill="#a9b0b3" stroke="none" d="M7 36L15 37L33 39Q47 40 58 37L59.5 37.5L58 38Q47 41 33 40L15 37.6Q8 37.4 7 36Z"/>
    <path fill="#4a6040" stroke="none" d="M18 29.5L33 28Q42 26.6 50 27.4Q44 31 36 30.6Q27 32 18 29.5Z"/>
    <path stroke="none" fill="#f4f1e6" d="M18.5 29.4H21V38.1H18.5ZM23.5 29.2H26V38.6H23.5Z"/>
    <path stroke="none" fill="#23262b" d="M21 29.3H23.5V38.4H21ZM26 29.1H28.5V38.9H26Z"/>
    ${roundel(31,34,.6)}
    <path fill="#a8f1fe" d="M34 27.2Q36 19.5 43 20Q47 21.5 48.5 26.3Z"/><path d="M40.5 20.2L41.5 26.6" fill="none" stroke-width="2"/>
    <path fill="#bfd0b0" d="M58.5 28.6Q66 30 68.5 34Q66 38 58.5 39.4Z"/>
    <path class="sa-prop" d="M66 19V49" stroke-width="3.5"/>
    <path d="M2 34Q9 31 16 33.5Q9 36.5 2 34Z" fill="#7d8c95"/>
    <path fill="#7d8c95" d="M49.9 39L48.7 40.9L47.6 42.8L46.3 44.7L45 46.6L43.6 48.5L42.1 50.4L40.5 52.3L38.8 54.3L36.9 56.2L34.7 58.1L32.2 60L28 61.9L26.4 61.9L25.2 60L25.2 58.1L25.5 56.2L26 54.3L26.6 52.3L27.3 50.4L28.1 48.5L29 46.6L29.9 44.7L30.8 42.8L31.8 40.9L32.9 39Z"/>
    <path fill="#4a6040" stroke="none" d="M42.8 49.6L41.1 51.6L39.3 53.7L37.3 55.7L35.1 57.8L32.4 59.8L28 61.9L26.4 61.9L25.2 59.8L25.3 57.8L25.6 55.7L26.2 53.7L26.9 51.6L27.7 49.6Z"/><path stroke="none" fill="#f4f1e6" d="M48.8 40.8L47.7 42.6L30.9 42.6L31.8 40.8ZM46.6 44.3L45.4 46L29.2 46L30.1 44.3ZM44.2 47.7L42.9 49.5L27.7 49.5L28.5 47.7Z"/><path stroke="none" fill="#23262b" d="M47.7 42.6L46.6 44.3L30.1 44.3L30.9 42.6ZM45.4 46L44.2 47.7L28.5 47.7L29.2 46Z"/>
    <path fill="none" d="M49.9 39L48.7 40.9L47.6 42.8L46.3 44.7L45 46.6L43.6 48.5L42.1 50.4L40.5 52.3L38.8 54.3L36.9 56.2L34.7 58.1L32.2 60L28 61.9L26.4 61.9L25.2 60L25.2 58.1L25.5 56.2L26 54.3L26.6 52.3L27.3 50.4L28.1 48.5L29 46.6L29.9 44.7L30.8 42.8L31.8 40.9L32.9 39Z"/>
    ${roundel(32.2,54.6,1.25)}
    <path d="M48 40L52 50M14 38L13 45" fill="none"/>
    ${wheel(52.5,52,5.5)}<circle cx="13" cy="46" r="2.2" fill="${ink}"/></g>`,
  haywing:`<path d="M19 38L4 24L12 14L34 34L59 13L68 24L53 37ZM9 32L31 49H41L62 32" fill="#eaaa32"/>
    ${[12,60].map(x=>`<g transform="translate(${x},25)">
      <ellipse rx="10" ry="9" fill="#fff3b4"/><ellipse rx="8" ry="7" fill="#edb526" stroke="#ea4628"/>
      <path class="sa-rotor" d="M-6 0H6" stroke-width="4"/></g>`).join('')}
    <path d="M25 36V17H47V36Z" fill="#a8f1fe"/>
    <path d="M21 17L23 12H49L51 17Z" fill="#ef3926"/>
    <path d="M51 38V25M30 47H42"/><path d="M18 39H29V55H18ZM43 39H54V55H43Z" fill="#2d3846"/>
    <path fill="#f33925" d="M24 49V34L29 29H43L48 34V49Z"/>
    <path d="M31 38H41V45H31Z" fill="#203848"/><path d="M27 35H30M42 35H45" stroke="#fff7bd" stroke-width="3"/>
    <path d="M26 50V58M46 50V58" stroke-width="6"/>`,
  plough:`<path fill="#e9f3ff" d="M2 58Q10 44 20 50Q26 40 36 48L34 60H2Z"/>
    <path fill="#e2352b" d="M30 30H44L47 22H58L61 36L66 38V48H30Z"/><path fill="#a8f1fe" d="M49 25H56L58 34H48Z"/>
    <path fill="#f08a17" d="M24 30Q18 42 24 54L31 52Q26 42 31 32Z"/><path d="M31 44H36" fill="none"/>
    ${wheel(42,52,7)}${wheel(58,48,11)}
    <path stroke="#ffd96b" stroke-width="2.5" d="M64 14V24M59 19H69M60 15L68 23M68 15L60 23"/>`,
  sled:`<path fill="#1b3242" d="M11 41H42L35 56H15Q5 53 11 41Z"/>
    <path stroke="#9ec3c9" d="M16 50H31"/><path fill="none" d="M47 42L55 55M44 55H63Q68 55 68 50M37 33L31 20H24"/>
    <path fill="#92edf6" d="M43 28L42 10L58 32Z"/>
    <path fill="#fd4328" d="M6 27L32 32L42 24L59 30L66 42L42 45L7 38Z"/>
    <path d="M48 32L57 35" stroke="#ffe99a"/>`,
}
const picture=(id:AtlasId)=>`<svg aria-hidden="true" viewBox="0 0 72 72" stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${icons[id]}</svg>`
export { picture as atlasPicture }

// Overlapping cut-paper slopes. Sunlight comes from the fjord. A few
// uneven scars and patches of lingering snow break up each rock face.
function ridge(x:number,y:number,w:number,h:number) {
  return `<g transform="translate(${x} ${y}) scale(${w/300} ${h/200})">
    <path fill="url(#sa-slope)" d="M-30 161L31 110L47 87L72 78L88 51L118 28L127 14L155 8L171 0L195 6L202 19L220 26L238 63L278 97L339 178L312 205L174 183L111 189L-20 201Z"/>
    <path fill="#f2c781" opacity=".45" d="M-6 165L31 110L47 87L72 78L88 51L118 28L127 14L155 8L171 0L150 26L117 49L95 86L62 111L53 139Z"/>
    <path fill="#3d5661" d="M171 0L195 6L202 19L220 26L238 63L278 97L339 178L256 141L234 116L199 106L215 139L184 111L160 50L130 89L151 31Z"/>
    <path fill="#192f43" opacity=".6" d="M192 20L221 38L230 68L260 99L224 80ZM154 47L145 101L124 120ZM173 26L187 78L171 66L161 91ZM100 56L68 111L45 126L93 67Z"/>
    <path d="M50 107L90 76L119 40M86 54L123 36L139 20M15 138L47 120M91 114L125 74L132 55M211 85L242 107L263 109M203 39L218 57L221 70" fill="none" stroke="#fff0bc" opacity=".46" stroke-width="2"/>
    <path d="M-21 173L66 120L54 145L117 101L115 126L147 93L144 129L165 165L180 134L249 156L302 141L348 198L27 210Z" fill="#65855c" opacity=".62"/>
    <path fill="#d4edf0" d="M57 98L88 51L118 28L127 14L155 8L171 0L195 6L202 19L220 26L238 63L218 48L205 49L183 19L188 37L165 27L132 69L147 32L116 55L122 36L97 66L85 69Z"/><path fill="#fff9db" d="M88 51L118 28L127 14L155 8L171 0L143 19L137 30L115 34ZM117 80L128 63L135 64L113 98ZM185 41L202 62L212 88Z"/>
  </g>`
}

// Irregular ledges on the long valley wall, with the highlands at right.
// The silhouettes are painted for this map. See docs/landmarks.md for the
// valley's two mouths and the surveyed gravel strip next to Ástún.
function cliffs() {
  return `<path fill="url(#sa-sky)" d="M0 0H1600V170L0 161Z"/>
    <path fill="#ffedc0" opacity=".8" d="M0 120L182 103L93 116L310 110L103 127ZM312 134L512 103L393 129L544 125L267 163ZM807 118L1090 78L962 108Z"/>
    <!--sky-->
    <path fill="#7195a2" d="M0 154L91 139L128 124L183 123L234 87L263 85L289 104L369 83L442 82L512 110L673 83L730 69L803 73L924 40L1049 77L1177 40L1247 60V215L0 164Z"/>
    <path fill="#628694" d="M0 143L103 153L147 141L217 141L345 162L493 193L0 162Z"/>
    <path fill="#295666" d="M42 189L107 167L119 145L149 142L202 99L243 101L259 128L355 161L437 211Z"/>
    <path fill="#8b9e83" d="M48 187L165 151L234 140L281 185L238 179L136 211Z"/>
    <path fill="url(#sa-slope)" d="M107 215L177 165L223 146L263 106L317 94L347 39L402 27L443 36L481 20L573 16L595 42L622 47L665 110L734 142L812 186L871 221L539 252L338 221L235 257Z"/>
    <path fill="#3e5561" d="M403 28L434 71L462 75L472 104L507 128L454 121L418 101L399 57L388 76L347 93L380 44ZM487 40L559 16L578 40L598 44L628 76L616 90L688 152L568 124L517 70Z"/>
    <path fill="#f5d49a" opacity=".75" d="M157 199L223 147L263 106L317 94L347 39L404 26L374 46L352 49L346 63L332 66L314 107L274 120L253 155L210 164Z"/>
    <path fill="#d1e5e0" d="M318 91L346 38L398 27L443 35L483 20L559 15L577 27L522 31L503 51L480 45L472 66L455 46L422 57L441 41L398 30L353 48Z"/>
    <path fill="none" stroke="#d9d8ad" opacity=".64" stroke-width="3" d="M220 172L286 130L346 108L366 81M267 164L349 125L384 91M402 54L422 82L442 86M505 77L535 99L549 99L585 131M340 156L365 139L398 131L489 160"/>
    <path fill="#435867" d="M630 170L695 128L717 108L776 83L799 54L845 36L849 23L970 5L1053 50L1062 77L1121 108L1198 210Z"/>
    <path fill="#f3c985" opacity=".5" d="M632 183L649 154L718 107L776 83L799 54L845 36L849 23L914 13L837 62L798 101L768 99L725 133Z"/>
    <path fill="#aec8c6" d="M774 84L799 54L843 36L849 23L968 6L1012 34L969 27L909 45L896 35L818 58L798 82Z"/>
    <path fill="#273d4a" opacity=".58" d="M889 75L953 42L1044 67L1057 103L1109 131L1044 132L1021 101L996 97L1011 140L977 114L945 63Z"/>
    <path fill="#627c70" d="M520 197L636 171L719 131L777 125L851 91L945 109L1043 137L1124 185L1172 242L850 235L725 211Z"/>
    <path fill="#98a566" d="M111 210L195 162L263 184L318 168L412 175L525 205L689 171L770 127L815 127L727 181L719 211L908 236L550 262L417 228L237 252Z"/>
    <path fill="#52795f" d="M286 210L413 184L482 201L400 203L378 223ZM715 220L827 163L931 133L1078 184L1161 245L1019 207Z"/>
    <path fill="none" stroke="#aec184" stroke-width="4" d="M260 192L342 187L395 198M493 221L618 192L684 191M815 183L914 156L974 169"/>
    ${ridge(1042,12,639,297)}
    <path fill="#568479" d="M1001 196L1060 177L1128 191L1231 149L1270 152L1333 210L1192 237L1160 273L1034 223Z"/>
    <path fill="#bdd9de" d="M1191 230L1259 209L1324 159L1389 136L1424 167L1454 173L1510 126L1570 106L1603 122V284L1519 269L1456 306L1369 283L1319 247Z"/>
    <path fill="#7394a2" d="M1251 221L1312 169L1379 139L1358 182L1289 194ZM1421 191L1531 120L1563 112L1519 167L1472 181L1451 202ZM1528 189L1589 129L1600 182L1557 170Z"/>
    <path fill="#fff8dc" d="M1272 244L1287 218L1329 203L1313 227L1390 221L1317 262ZM1420 297L1528 237L1584 240L1546 264L1497 266L1467 293Z"/>
    <path fill="#798c61" d="M1495 306L1600 265V361L1577 342L1512 358L1375 330Z"/>`
}

// Two floors with four windows across the west wall, a red-brown door,
// the bare mast and the mint and oxide shed roofs of the working yard.
function homeFarm() {
  const row=(bottom:boolean)=>[7,25,43,61,88,102].map(x=>
    at(x,bottom?39:18,`<path fill="#17394d" d="M0 0H9V11H0Z"/>
      <path fill="#76b6c8" d="M1 1H8V4H1Z"/><path stroke="#e8e8cc" stroke-width="1" d="M4 2V10"/>`)).join('')
  return at(861,301,`
    <path fill="#2e4e37" opacity=".6" d="M0 55L71 44L147 54L163 67L82 65Z"/>
    <path fill="#f9fffb" d="M0 7H83V57H0Z"/><path fill="#bacece" d="M83 7L116 5V51L83 57Z"/>
    <path fill="#1d7153" d="M-7 10L15 -12H97L121 7L82 13Z"/>
    <path fill="#135544" d="M98 -12L121 7L82 13Z"/>
    <path fill="none" stroke="#6bad85" stroke-width="2" d="M14 6L27 -10M37 7L43 -10M61 9L61 -10M76 9L78 -10"/>
    <path fill="none" stroke="#244447" stroke-width="3" d="M-5 10L82 13L121 7"/>
    ${row(false)}${row(true)}
    <path fill="#b65936" d="M54 36H64V57H54Z"/><path fill="#e7dad1" d="M56 38H62V45H56Z"/>
    <path stroke="#fffde4" stroke-width="3" d="M-9 59V-20"/>
    <path fill="#eee4c5" d="M131 50V11L154 -8L178 12V53Z"/>
    <path fill="#9c392f" d="M126 12L155 -13H176L197 12H172L154 -4L138 12Z"/>
    <path fill="#4c372a" d="M142 45V14H166V44Z"/>
    <path fill="#f8f0d9" d="M161 30H220V50H161Z"/>
    <path fill="#7bc3b3" d="M155 31L168 10H220L228 32Z"/>
    <path fill="#186362" d="M165 34H174V49H165ZM178 34H187V49H178ZM191 34H200V49H191ZM204 34H214V49H204Z"/>
    `,.92)
}
const hall=`<path d="M0 2L100 -6L136 5L26 11Z" fill="#294a41" opacity=".5"/>
    <path fill="#fffbe6" d="M0 -32H95V2H0Z"/><path fill="#d7e1d9" d="M95 -32L109 -51L126 -33V-2L95 2Z"/>
    <path fill="#cb432e" d="M-5 -32L12 -55H112L96 -32Z"/>
    <path fill="#95362b" d="M91 -32L110 -55L131 -32H125L110 -47L97 -32Z"/>
    <path stroke="#284452" stroke-linecap="butt" stroke-width="15" stroke-dasharray="7 4" d="M5 -18H91"/>
    <path fill="#455960" d="M106 0V-19H117V0Z"/>`

function cottage(x:number,y:number,scale:number,roof:string) {
  return at(x,y,`<path fill="#172d37" opacity=".35" d="M-42 1L28 -14L76 4L0 11Z"/>
    <path fill="#ffefcc" d="M-41 1V-28H20V3Z"/>
    <path fill="#a6c0bd" d="M20 3V-28L33 -45L45 -24V-4Z"/>
    <path fill="#113243" d="M-35 -20H-24V-9H-35ZM-15 -20H-5V-10H-15ZM4 -22H14V2H4ZM27 -20H34V-10H27Z"/>
    <path fill="#ffe3a4" d="M-33 -19H-30V-12H-33ZM-14 -19H-9V-13H-14ZM6 -20H12V-12H6ZM28 -19H32V-13H28Z"/>
    <path fill="${roof}" stroke="#143245" stroke-width="1.5" d="M-46 -26L-28 -49H33L18 -25Z"/>
    <path fill="#98382a" d="M33 -49L49 -27L45 -26L32 -42L20 -25L17 -25Z"/>
    <path stroke="#fffbdc" stroke-width="3" d="M-45 -26L19 -25"/>
    <path fill="#eee8cd" d="M-18 -38V-53H-11V-38Z"/>`,scale)
}
const church=`<path fill="#faf1d7" d="M0 0V-24H61V2ZM52 0V-62H72V2Z"/>
  <path fill="#bd392a" d="M-6 -24L4 -44H52V-24ZM48 -60L62 -95L76 -60Z"/>
  <path fill="#264957" d="M8 -20H15V-7H8ZM23 -20H30V-7H23ZM38 -20H45V-7H38ZM57 0V-14L62 -19L67 -14V0Z"/>
  <path d="M62 -89V-104M57 -99H67" stroke="#fbf5cf" stroke-width="3"/><circle cx="62" cy="-99" r="6" fill="none" stroke="#fbf5cf" stroke-width="2"/><circle fill="#172e3a" cx="62" cy="-48" r="5"/>`
const redTractor=`<ellipse cx="38" cy="6" rx="48" ry="6" fill="#183447" opacity=".4"/>
  <path fill="#d73526" stroke="#532524" stroke-width="2" d="M1 -37H39L45 -25H80V-9H9Z"/>
  <path fill="#76ccce" stroke="#132839" stroke-width="4" d="M11 -39V-61H37L41 -36Z"/>
  <path fill="#ff4732" d="M4 -65H44V-59H4ZM35 -32H78V-27H35Z"/>
  <path d="M64 -28V-51" stroke="#122339" stroke-width="5"/>
  ${wheel(18,-14,21)}${wheel(68,-7,13)}`

// A short formation over the old strip. The approach arcs link the three
// markers to one departure point clear of the Brekka and Sæból silhouettes.
function airfield() {
  const flight=(id:'heli'|'plane'|'haywing',x:number,y:number,scale:number)=>
    at(x,y,`<g class="sa-fly-${id}" stroke="${ink}" stroke-width="3">${icons[id]}</g>`,scale)
  return `<g fill="none" stroke="#144458" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round" opacity=".62">
    <path d="M265 253Q307 243 374 366M422 257Q408 298 455 371M586 260Q567 293 528 379"/>
  </g>
  <path fill="#e9d49a" d="M349 361L386 365L379 388L343 385Z"/>
  <path stroke="#172e42" stroke-width="3" d="M352 382V345"/>
  <path fill="#eb4b2a" stroke="#fff9e9" stroke-width="2" d="M352 345L331 342V348L352 354Z"/>
  ${flight('heli',331,291,.75)}
  ${flight('plane',419,339,.89)}
  ${flight('haywing',532,323,.77)}`
}
const sheep=`<ellipse cx="3" cy="0" rx="13" ry="3.8" fill="#223e3c" opacity=".35"/>
  <path stroke="#172838" stroke-width="3" d="M-5 -5V1M6 -6V1"/>
  <ellipse cx="0" cy="-9" rx="11" ry="8" fill="#fffbdd"/><ellipse cx="9" cy="-11" rx="5" ry="6" fill="#152f3d"/>`
const gull=`<path fill="#fcfff8" stroke="#163f50" stroke-width="1.6" d="M-20 -7Q-8 -9 0 0Q8 -11 21 -7L8 -3L0 5L-9 -2Z"/>`
const pathOfRoad='M286 419C336 465 404 422 525 457S709 529 797 498S968 466 1026 423S1122 360 1213 366S1438 377 1407 420S1311 414 1321 451S1508 481 1631 405'
const pathOfRiver='M1650 604C1510 516 1503 595 1414 537S1309 484 1200 480S1092 419 1022 427S922 464 865 411S787 390 759 396S682 438 640 376S553 352 493 323S420 329 359 279S266 249 237 268S196 280 167 268'
const coast='M0 0H1600V900H0V696Q53 683 82 636Q191 567 211 438Q235 341 189 279Q170 235 112 213L48 187L98 165L0 162Z'
function defs() {
  const gradient=(id:string,...colors:string[])=>`<linearGradient id="sa-${id}" x2="0%" y2="100%">${colors.map((color,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`
  return `<defs>
    ${gradient('sky','#6499b2','#f7d8a1','#f6bf71')}
    ${gradient('sea','#5998ae','#377fa0','#085476','#10465c')}
    ${gradient('slope','#3a5869','#576e6a','#9ea15d')}
    ${gradient('land','#709775','#9aba5b','#91ad52','#459073','#356256')}
    ${gradient('front','#50816a','#254952','#152837')}
    <pattern id="sa-plough" patternUnits="userSpaceOnUse" width="14" height="11" patternTransform="rotate(58)"><rect width="3" height="11" fill="#fffacc" opacity=".27"/></pattern>
    <pattern id="sa-glints" width="137" height="83" patternUnits="userSpaceOnUse">
      <path d="M3 22l39 -3m-13 8l35 -3M81 44L113 42M38 61L102 56M26 71L42 70" stroke="#adf7ef" opacity=".45" stroke-width="3" stroke-linecap="round"/>
    </pattern>
    <pattern id="sa-grass" width="92" height="71" patternUnits="userSpaceOnUse">
      <path fill="#2d664d" opacity=".42" d="M12 31l-4 -6 7 5 2 -9 2 8 6 -2 -3 4ZM60 59l-3 -6 5 3 6 -6 -3 9Z"/>
      <path d="M44 10l10 -1M10 56l21 -2M83 31h6" stroke="#f8e985" opacity=".38" stroke-width="3" stroke-linecap="round"/>
    </pattern>
    <clipPath id="sa-land-edge"><path d="${coast}"/></clipPath>
    <path id="sa-river" d="${pathOfRiver}"/><path id="sa-road" d="${pathOfRoad}"/>
  </defs>`
}
function valley() {
  return `<rect width="1600" height="900" fill="url(#sa-sea)"/>
    <rect width="1600" height="900" fill="url(#sa-glints)"/>
    <g clip-path="url(#sa-land-edge)">
      <rect width="1600" height="900" fill="url(#sa-land)"/>
      ${cliffs()}
      <path fill="#a8b953" d="M160 220Q283 265 383 232Q519 187 701 244L926 215L828 330Q704 304 551 357L367 319L210 337Z"/>
      <path fill="#6a9848" d="M208 325L502 332L586 391L493 459L244 439Z"/>
      <path fill="#edcf68" d="M691 313L851 247L948 282L904 357L735 360Z"/>
      <path fill="#80ac57" d="M932 249L1152 269L1213 386L1090 400L944 372Z"/>
      <path fill="#e0d264" d="M273 460L433 469L498 535L307 615L230 541Z"/>
      <path fill="#779c44" d="M475 466L657 503L631 562L561 605L512 571Z"/>
      <path fill="#d4c868" d="M750 542L948 475L1071 544L951 655L752 633Z"/>
      <path fill="#8ba247" d="M1073 532L1246 508L1394 626L1269 711L1135 682Z"/>
      <path fill="url(#sa-plough)" d="M274 455L426 470L484 529L304 599L243 543ZM570 257L704 257L646 330L552 323ZM751 549L944 482L1052 543L948 645L758 624ZM931 245L1123 271L1211 386L1088 374Z"/>
      <path fill="none" stroke="#f8e290" stroke-width="3" d="M229 513L311 617L503 534L439 465M953 466L1060 542L941 665M711 280L840 254L962 291M919 370L786 381L622 322M1127 281L1192 363"/>
      <path fill="url(#sa-grass)" d="M159 223H1379L1570 388L1642 766H29Z"/>
    </g>
    <g fill="none" stroke-linecap="round">
      <path stroke="#46beb9" stroke-width="62" d="M102 210Q162 238 189 279Q235 341 211 438Q191 567 82 636"/>
      <path class="sa-surf" stroke="#d6f5dc" stroke-width="5" stroke-dasharray="33 12 52 18" d="M85 228Q165 267 178 357Q183 459 136 528T49 623"/>
      <path stroke="#fffce2" stroke-width="10" d="M95 213Q183 257 195 354Q204 418 175 498Q149 566 62 624"/>
      <path stroke="#f1d39a" stroke-width="39" d="M105 199Q176 239 206 291Q253 385 201 495Q165 593 69 641"/>
      <path stroke="#fff0bd" stroke-width="17" d="M103 208Q189 252 208 320T205 455Q172 576 72 637"/>
      <use href="#sa-river" stroke="#487860" stroke-width="42"/>
      <use href="#sa-river" stroke="#dad094" stroke-width="33"/>
      <use href="#sa-river" stroke="#1b8492" stroke-width="27"/>
      <use href="#sa-river" stroke="#3dc7c5" stroke-width="19"/>
      <use href="#sa-river" stroke="#d6fce2" stroke-width="3" stroke-dasharray="16 8 66 24 34 72"/>
      <path fill="#3dc7c5" d="M194 262Q156 264 132 242Q144 271 128 280L192 285Z"/><path stroke="#d4f3d8" stroke-width="4" d="M136 257Q138 284 180 280M119 267Q127 291 147 292"/>
      <path stroke="#a38c64" stroke-linecap="square" stroke-width="32" d="M367 384L560 402"/>
      <path stroke="#d4b389" stroke-linecap="square" stroke-width="26" d="M367 384L560 402"/>
      <path stroke="#b09370" stroke-width="3" d="M367 377L560 395M367 392L560 410"/>
      <path stroke="#e2bc82" stroke-width="13" d="M319 429L319 363M268 368L280 419M524 455L562 542M650 498L651 584M1083 392L976 323L901 333M931 465L1158 581"/>
      <use href="#sa-road" stroke="#66583f" stroke-width="23"/>
      <use href="#sa-road" stroke="#e8c58b" stroke-width="20"/>
      <use href="#sa-road" stroke="#ba976b" stroke-width="12"/>
      <use href="#sa-road" stroke="#dac194" stroke-width="5"/>
    </g>
    <g transform="translate(1026 425) rotate(-36)">
      <rect x="-37" y="-16" width="74" height="32" fill="#7d705f" stroke="#4e5145" stroke-width="2"/>
      <path stroke="#ffeac5" stroke-width="4" d="M-38 -15H38M-38 13H38"/>
    </g>
    <path fill="url(#sa-front)" d="M0 644L55 610L126 636L206 664L388 597L476 678L552 668L668 731L848 677L929 707L1051 660L1149 694L1341 680L1465 617L1640 567V901H0Z"/>
    <path fill="#74924e" d="M0 664L82 620L201 665L162 690L101 672L0 731ZM239 709L386 605L517 690L373 646L310 712ZM1336 698L1464 625L1600 619L1569 658L1451 651Z"/>
    <path fill="none" stroke="#d1ce74" opacity=".8" stroke-width="4" d="M22 656L55 619L114 647M309 664L385 611L429 646M954 712L1056 673L1100 687M1414 666L1465 629L1521 615"/>
  `
}

// A lamp post on Sæból's ploughed road, lit gold once the road is clear.
const lamp='<path d="M0 0V-24M0 -24H6" stroke="#173a33" stroke-width="3" fill="none"/><circle cx="7" cy="-20" r="4.5" fill="#ffd45c" stroke="#7a4a12" stroke-width="1.5"/>'
const pennants=`<path d="M0 39V0Q45 30 96 0V42" fill="none" stroke="#163650" stroke-width="3"/>
  <path d="M3 3L14 22L21 10M42 15L50 30L59 14M77 9L86 22L94 2" fill="#ed4729"/>
  <path d="M22 10L31 28L39 14M60 14L68 28L76 10" fill="#ffcf3d"/>`
function village(done:Set<string>,chapters:number) {
  const gift=(id:AtlasId,art:string,otherwise='')=>done.has(id)?`<g data-atlas-keepsake="${id}">${lampLit(art)}</g>`:otherwise
  const fence=(x:number,y:number,count:number)=>{
    const end=(count-1)*15
    return at(x,y,`<path d="M0 0H${end}M0 -8H${end}" stroke="#fff4bf" stroke-width="2"/>
      <path d="M0 0H${end+1}" stroke="#765334" stroke-width="6" stroke-dasharray="3 12" transform="translate(0 -4) scale(1 3)"/>`)
  }
  const bulbs=Array.from({length:7},(_,i)=>`<circle cx="${13*i-39}" cy="${-27+3*Math.sin(i/2)}" r="4" fill="${['#fff0ac','#f43f29','#44edcf'][i%3]}"/>`).join('')
  return `<g stroke-linecap="round" stroke-linejoin="round">
    ${at(240,377,church,.84)}${cottage(330,355,.58,'#cc4633')}${cottage(348,360,.42,'#e65331')}${cottage(302,419,.57,'#c73925')}
    ${airfield()}
    ${cottage(545,547,.87,'#cf4130')}${cottage(607,544,.57,'#ba3728')}
    ${at(576,617,hall,.88)}
    ${homeFarm()}
    ${cottage(1180,605,1.03,'#bd402e')}${cottage(1240,581,.56,'#d55638')}
    ${at(531,503,'<path class="sa-smoke" d="M0 0Q9 -12 -4 -21T2 -48" fill="none" stroke="#fff8db" stroke-width="7"/>')}
    ${fence(348,555,4)}${fence(842,389,5)}${fence(1094,614,9)}
    ${at(828,308,'<g class="sa-tractor">'+redTractor+'</g>',.55)}
    ${at(262,266,'<g class="sa-gulls">'+gull+at(45,-15,gull,.69)+'</g>')}
    ${at(1176,341,'<g class="sa-sheep">'+sheep+'</g>')}${at(1143,350,sheep,.78)}${at(1118,328,sheep,.75)}
    ${at(633,326,'<g class="sa-rider" stroke="#102d3e" stroke-width="3">'+bike(false)+'</g>',.6)}
    ${at(1476,292,'<g class="sa-skier" stroke="#102d3e" stroke-width="3">'+icons.sled+'</g>',.72)}
    ${Array.from({length:Math.min(5,Math.ceil(chapters/2))},(_,i)=>at(793+i*18,354,
      '<ellipse cy="5" rx="12" ry="4" fill="#3c6449"/><rect x="-11" y="-13" width="20" height="18" rx="6" fill="#fff9cf"/><circle cx="5" cy="-4" r="8" fill="#eadca8" stroke="#fbfdf1" stroke-width="2"/>')).join('')}
    ${gift('year',at(876,268,pennants,1.1))}
    ${gift('christmas',at(1180,605,bulbs+at(0,-65,star,1.45))+at(545,547,bulbs,.81)+at(645,618,bulbs))}
    ${gift('bakery',at(567,497,'<path d="M0 -1Q-24 -18 -12 -24Q-6 -27 0 -17Q9 -30 17 -22Q25 -14 0 -1Z" fill="#ef4533" stroke="#fff3cb" stroke-width="3"/>'))}
    ${gift('fishing',at(837,410,'<g stroke="#0a3a4b" stroke-width="3">'+icons.fishing+'</g>',.65))}
    ${gift('shepherd',at(1064,344,sheep)+at(1085,332,sheep,.8)+fence(1038,354,6))}
    ${gift('birds',at(73,496,'<g class="sa-gulls">'+gull+at(51,23,gull,.84)+at(35,39,gull,.57)+'</g>'))}
    ${gift('kubb',at(585,564,pennants,.63))}
    ${gift('quad',at(666,292,'<path fill="#ffd132" stroke="#714f26" stroke-width="3" d="M0 0Q-15 1 -14 20L-20 25H20L14 20Q14 1 0 0Z"/><circle cy="29" r="4" fill="#844426"/>',.8))}
    ${gift('six',at(274,489,'<g stroke="#0f3140" stroke-width="3">'+bike(true)+'</g>',.82))}
    ${gift('sled',at(1473,220,star)+at(1511,226,star,.76)+at(1544,209,star,.84))}
    ${gift('plough',[[286,394],[300,370],[316,348],[334,332]].map(([x,y])=>at(x,y,lamp,.8)).join(''))}
    ${gift('heli',at(364,409,'<path d="M-11 -16H10V3H-11Z" fill="#c67638" stroke="#512f22" stroke-width="3"/><path d="M-8 -13L7 0M-8 0L7 -13" stroke="#ffe099" stroke-width="3"/>'))}
    ${gift('plane',at(455,418,'<path d="M-13 -9H13V8H-13Z" fill="#fff9d4" stroke="#23405f" stroke-width="3"/><path d="M-12 -7L0 1L12 -7" fill="none" stroke="#c93426" stroke-width="3"/>'))}
    ${gift('haywing',at(555,432,'<path d="M-19 0Q0 -26 19 0" stroke="#ec5538" stroke-width="7" fill="none"/><path d="M-15 1Q0 -19 15 1" stroke="#fee052" stroke-width="5" fill="none"/><path d="M-11 3Q0 -13 11 3" stroke="#0daaad" stroke-width="5" fill="none"/>'))}
    ${gift('roadworks','<path d="M849 483Q889 474 962 462" fill="none" stroke="#dbba81" stroke-width="14"/><path d="M851 481Q889 472 962 460M851 487Q889 478 962 466" fill="none" stroke="#b59666" stroke-width="2"/>',
      at(904,474,'<g stroke="#203741" stroke-width="3">'+icons.roadworks+'</g>',.69)+
      [849,882,964].map((x,i)=>at(x,486-i*14,'<path d="M0 -20L-8 0H8Z" fill="#ec3d17"/><path d="M-5 -6H5" stroke="white" stroke-width="4"/>')).join(''))}
  </g>`
}

function position([x,y]:Point) {
  return `left:${x/16}%;top:${y/9}%`
}
function landmarks() {
  const labels:[string,number,number,string?][]=[
    ['Sæbólsvík',109,471,'water'],['Sæból',310,452],['Ástún',544,574],
    ['Samkomuhúsið',645,657],['Brekka',953,384],['Hraun',1183,640],
    ['Áin',686,409,'water'],['Þorsteinshornið',1263,135,'hill'],['624',1233,368,'road'],
  ]
  return labels.map(([name,x,y,style])=>
    `<span class="sa-label ${style??''}" style="${position([x,y])}">${name}</span>`).join('')
}
const stamp=`<svg aria-hidden="true" viewBox="-17 -17 34 34">${star}</svg>`
const back=`<svg aria-hidden="true" viewBox="0 0 28 24" stroke="currentColor" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M12 3L3 12L12 21M4 12H26"/></svg>`
const go='<svg aria-hidden="true" viewBox="0 0 30 32"><path fill="currentColor" d="M4 4Q4 1 7 3L27 14Q30 16 27 18L7 29Q4 31 4 28Z"/></svg>'
const pickup=`<svg aria-hidden="true" viewBox="0 0 85 54" stroke-width="3" stroke="${ink}" stroke-linejoin="round">
  <path fill="#f35732" d="M4 22H30L34 6H55L66 22L79 25L81 40H4Z"/>
  <path fill="#b3f4fb" d="M37 11H53L61 22H35Z"/>
  <path d="M5 28H29M69 29H78" stroke="#ffdb7a" stroke-width="4"/>
  ${wheel(19,40,10)}${wheel(64,40,10)}
</svg>`
const driveText=()=>tr('Drive there','Keyra þangað')
const driveLabel=(id:AtlasId)=>driveText()+' · '+atlasPlace(id).title

// The big switch is on the wall of the hall, not up at the shelter it lights.
const leverSite=(id:NeonPlace)=>neonSite(id==='gudnabud'?'hall':id)
/** The map at night. path: the saga so far, with its lit signs. fresh: the
    sign the family has just lit. 'lever' selects the switch that is ready. */
export function storyAtlas(selected:AtlasId|'lever', completed:readonly string[], chapters:number,
                           path:SagaPath=sagaPath([],completed,[]),fresh?:NeonPlace):string {
  const catalog=places(), total=storyBook.length
  const count=Number.isFinite(chapters)?Math.min(total,Math.max(0,Math.trunc(chapters))):0
  const done=new Set(atlasIds.filter(id=>completed.includes(id)))
  if(count===total)done.add('year')
  const chaptersDone=done.has('year')?total:count
  const finished=tr('Complete','Lokið')
  const progress=`${chaptersDone} / ${total} ${tr('chapters','kaflar')}`
  const title=tr('Story','Saga')
  const chapter=path.current===undefined?undefined:sagaChapters[path.current]
  const event=path.next&&!stepPin(path.next)?path.next:undefined
  const ready=path.lever??(event?chapter?.place:undefined)
  const action=event?'saga-next':'lever-'+ready
  const label=event?stepTitle(event):ready?pullText(ready):''
  const pulls=selected==='lever'&&!!ready
  const active=atlasIds.find(id=>id===selected)??'year'
  const next=path.next===undefined?undefined:stepPin(path.next)
  const lit=sagaChapters.filter((_,i)=>path.states[i]==='lit').map(c=>c.place)
  const pins=atlasIds.map(id=>{
    const [name,site,detail]=catalog[id]
    const label=[name,site,id==='year'?progress:detail,done.has(id)?finished:''].filter(Boolean).join(' · ')
    return `<button class="sa-pin" data-act="atlas-${id}" data-marker="${id}" aria-label="${label}" tabindex="${id===active?0:-1}"
        aria-current="${id===active&&!pulls}" style="${position(points[id])}${id===next?';--sign:'+neonHex[chapter!.place]:''}"${id===next?' data-next':''}>
      <span class="sa-seal">${picture(id)}${done.has(id)?`<i class="sa-earned">${stamp}</i>`:''}</span>
    </button>`
  }).join('')
  // The switch is a pin of its own, on its sign, while it waits to be pulled.
  const lever=ready?`<button class="sa-lever" data-act="${action}"${event?' data-next':''} data-lever="${leverPoints[ready].join()}" aria-current="${pulls}" tabindex="0"
      aria-label="${label} · ${leverSite(ready)}" style="${position(leverPoints[ready])};--sign:${neonHex[ready]}"><span>${event?stepPicture(event):switchOf(ready)}</span></button>`:''
  const note=chapter?`<span class="sa-chapter-note" style="--sign:${neonHex[chapter.place]}">${neonPicture(chapter.place,false,'-note')}${chapter.title}${
    next==='year'&&path.next?`<em>${stepTitle(path.next)}</em>`:''}</span>`:''
  const pull=ready?`<div data-preview="lever"${pulls?'':' hidden'}>${note}<h2>${label}</h2><span class="sa-detail">${leverSite(ready)}</span></div>`:''
  const descriptions=pull+atlasIds.map(id=>{
    const [name,site,detail]=catalog[id]
    return `<div data-preview="${id}"${id===active&&!pulls?'':' hidden'}>${id===next?note:''}
      <span class="sa-site">${site}${id==='year'?' &nbsp; · &nbsp; '+progress:''}${done.has(id)?' &nbsp; ✓ '+finished:''}</span>
      <h2>${name}</h2>
      <span class="sa-detail">${detail}</span>
    </div>`
  }).join('')
  return `<section data-screen="story-atlas" class="story-atlas" aria-label="${title} · Ingjaldssandur">
    <svg aria-hidden="true" class="sa-map" viewBox="0 0 1600 900" preserveAspectRatio="none" stroke-linejoin="round">${nightPaint(defs())}<defs>${nightDefs()}</defs>${
      nightPaint(valley()).replace('<!--sky-->',nightSky)}${nightVeil}${nightPaint(village(done,chaptersDone),.62)}${atlasTrail(path,points)}${atlasSigns(lit,fresh)}</svg>
    <div class="sa-labels" aria-hidden="true">${landmarks()}</div>
    <div class="sa-mast">
      <button class="sa-back" aria-label="${tr('Back','Til baka')}" data-act="back">${back}</button>
      <h1>${title}</h1><span>Ingjaldssandur</span>${sagaStrip(path)}
      <strong aria-label="${tr('Activities completed','Lokið við')} · ${done.size} / ${atlasIds.length}">${stamp}${done.size} / ${atlasIds.length}</strong>
    </div>
    <nav aria-label="${tr('Choose an activity','Veldu verkefni')}">${pins}${lever}</nav>
    <div class="sa-launch">
      <div class="sa-summary" aria-live="polite" aria-atomic="true">${descriptions}</div>
      <button class="sa-drive" data-act="atlas-drive" aria-label="${driveLabel(active)}">
        ${pickup}${driveText()}<kbd data-atlas-shortcut></kbd>
      </button>
      <button class="sa-go" tabindex="-1">${go}${tr('Play','Spila')}</button>
    </div>
  </section>`
}

// Arrow navigation is spatial. Prefer a nearby marker in the same direction
// over an isolated one almost perpendicular to it. At an edge hold focus.
type Direction='up'|'down'|'left'|'right'
type Target=AtlasId|'back'|'lever'
const targets:readonly Target[]=[...atlasIds,'back']
/** lever: where the switch that waits stands, while there is one. */
export function atlasNeighbor(current:AtlasId|'back',direction:Direction):AtlasId|'back'
export function atlasNeighbor(current:Target,direction:Direction,lever:Point|undefined):Target
export function atlasNeighbor(current:Target,direction:Direction,lever?:Point):Target {
  const targetPoint=(id:Target):Point=>id==='back'?[74,63]:id==='lever'?lever??points.year:points[id]
  const [x,y]=targetPoint(current)
  const vertical=direction==='up'||direction==='down'
  const sign=direction==='left'||direction==='up'?-1:1
  let next=current,best=Infinity
  for(const id of lever?[...targets,'lever' as const]:targets) {
    const [a,b]=targetPoint(id)
    const along=sign*(vertical?b-y:a-x)
    const cross=Math.abs(vertical?a-x:b-y)
    if(along<=0||cross>along*1.6)continue
    const score=along+cross*cross*1.6/along
    if(score<best) {best=score;next=id}
  }
  return next
}
export const leverChosen=(root:HTMLElement)=>!!root.querySelector('.sa-lever[aria-current="true"]')
export function navigateStoryAtlas(root:HTMLElement,action:string):boolean {
  if(action!=='up'&&action!=='down'&&action!=='left'&&action!=='right')return false
  const focus=root.ownerDocument.activeElement as HTMLElement|null
  const switchPin=root.querySelector<HTMLElement>('.sa-lever')
  const lever=switchPin?.dataset.lever?.split(',').map(Number) as [number,number]|undefined
  const current=focus?.dataset.act==='back'?'back':leverChosen(root)?'lever':selectedAtlasId(root)
  const next=focus?.dataset.act==='atlas-drive'?current:atlasNeighbor(current,action,lever)
  const target=next==='back'?root.querySelector<HTMLElement>('.sa-back'):next==='lever'?switchPin:root.querySelector<HTMLElement>(`[data-marker="${next}"]`)
  target?.focus({preventScroll:true})
  return true
}
export function mountStoryAtlas(root:HTMLElement,motion=true):()=>void {
  const sheet=root.querySelector<HTMLElement>('.story-atlas')!
  sheet.classList.toggle('sa-living',motion)
  const markers=sheet.querySelectorAll<HTMLButtonElement>('.sa-pin')
  const notes=sheet.querySelectorAll<HTMLElement>('[data-preview]')
  const lever=sheet.querySelector<HTMLButtonElement>('.sa-lever')
  const launch=sheet.querySelector<HTMLButtonElement>('.sa-go')!
  const drive=sheet.querySelector<HTMLButtonElement>('.sa-drive')!
  // A trip from the airstrip to Drive crosses several other markers.
  // Preview only when the pointer settles. Click and keyboard stay immediate.
  let previewTimer:number|undefined
  function cancelPreview() { window.clearTimeout(previewTimer) }
  function preview(event:PointerEvent) {
    cancelPreview()
    const pin=(event.target as Element).closest<HTMLButtonElement>('.sa-pin,.sa-lever')
    if(!pin||pin===sheet.ownerDocument.activeElement||event.pointerType==='touch')return
    previewTimer=window.setTimeout(()=>pin.focus({preventScroll:true}),105)
  }
  function select(event:Event) {
    cancelPreview()
    const pin=(event.target as Element).closest<HTMLButtonElement>('.sa-pin,.sa-lever')
    if(!pin)return
    lever?.setAttribute('aria-current',String(pin===lever))
    if(pin===lever) {
      for(const button of markers)button.setAttribute('aria-current','false')
      for(const note of notes)note.hidden=note.dataset.preview!=='lever'
      return
    }
    // The map is a single Tab stop. Tab reaches Drive without changing the
    // journey, Shift+Tab returns to this exact marker. Confirm still plays.
    for(const button of markers) {
      button.setAttribute('aria-current',String(button===pin))
      button.tabIndex=button===pin?0:-1
    }
    drive.setAttribute('aria-label',driveLabel(selectedAtlasId(sheet)))
    for(const note of notes)note.hidden=note.dataset.preview!==pin.dataset.marker
  }
  const play=()=>sheet.querySelector<HTMLButtonElement>(':is(.sa-pin,.sa-lever)[aria-current="true"]')?.click()
  sheet.addEventListener('focusin',select)
  sheet.addEventListener('pointermove',preview)
  sheet.addEventListener('pointerleave',cancelPreview)
  launch.addEventListener('click',play)
  return ()=>{
    cancelPreview()
    sheet.removeEventListener('focusin',select)
    sheet.removeEventListener('pointermove',preview)
    sheet.removeEventListener('pointerleave',cancelPreview)
    launch.removeEventListener('click',play)
  }
}
