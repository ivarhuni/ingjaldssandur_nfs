import { drawingScale, graphics, preset, tiers, type Graphics, type Tier } from '../graphics'
import { lensCaption } from '../graphics-preview'
import { graphicsSummary, graphicsTitle } from '../graphics-panel'
import { isIcelandic, tr } from '../i18n'
import type { Profile } from '../profile'
import { splitChoices, splitName } from '../split-layout'
import { titleSeasonName, titleSeasons } from '../title-season'
import type { Group, Page, Row } from './page'

export const onOff = (on:boolean) => on ? tr('On','Á') : tr('Off','Af')
export const percent = (share:number) => Math.round(share * 100) + '%'
export const levels = ['rookie','club','pro'] as const
export const levelName = (level:Profile['level']) => tr({rookie:'Rookie',club:'Club',pro:'Pro'}[level], {rookie:'Byrjandi',club:'Vanur',pro:'Atvinnumaður'}[level])
export const cameraNames = () => [tr('Chase','Elta'), tr('Wide chase','Víð sýn'), tr('Bumper','Stuðari'), tr('Driver’s seat','Undir stýri')]
const inRace = () => tr('In race','Í keppni')

/** What the settings must know of the race they were opened from. */
export type RaceFacts =
  | {kind:'practice', course:string, assisted:boolean}
  | {kind:'turns', player:1|2, assisted:boolean}
  | {kind:'trial', target:string, assisted:boolean}
  | {kind:'race', level:string, at:Profile['level'], assisted:boolean}
export type Facts = {
  p:Profile
  /** Two people at one screen, each with a car. */
  split:boolean
  /** The camera of this race: two people share one of their own. */
  camera:number
  race?:RaceFacts
}

const volumes = {master:() => tr('Master volume','Hljóðstyrkur'), music:() => tr('Music','Tónlist'), sfx:() => tr('Effects','Hljóðbrellur')}
export function volumeRow(p:Profile, of:keyof typeof volumes):Row {
  return {id:of, kind:'amount', name:volumes[of](), level:p[of], value:percent(p[of]), sea:{show:'volume', of, at:p[of]}}
}
export function cameraRow(camera:number):Row {
  const names = cameraNames()
  return {id:'camera', kind:'choice', name:tr('Camera','Myndavél'), value:names[camera], at:camera, of:names.length, sea:{show:'camera', at:camera}}
}
export function splitRow(p:Profile):Row {
  return {id:'split-layout', kind:'choice', name:tr('Split screen','Skiptur skjár'), value:splitName(p.split),
    at:splitChoices.indexOf(p.split), of:splitChoices.length, sea:{show:'split', at:p.split}}
}

function levelRow({p, race}:Facts):Row {
  const row = {id:'level', kind:'choice'} as const
  switch (race?.kind) {
    case 'practice': return {...row, name:race.course, value:'Ástún', locked:tr('Practice','Æfing')}
    case 'turns': return {...row, name:tr('Pass & play','Skiptast á'), value:tr('Player ','Keppandi ') + race.player, locked:inRace()}
    case 'trial': return {...row, name:tr('Time trial','Tímataka'), value:race.target, locked:inRace()}
    case 'race': return {...row, name:tr('Opponents','Mótherjar'), value:race.level[0].toUpperCase() + race.level.slice(1), locked:inRace(), sea:{show:'opponents', at:race.at}}
  }
  return {...row, name:tr('Opponents','Mótherjar'), value:levelName(p.level), at:levels.indexOf(p.level), of:levels.length, sea:{show:'opponents', at:p.level}}
}
const toggle = (id:string, name:string, on:boolean, sea?:Row['sea']):Row =>
  ({id, kind:'choice', name, value:onOff(on), at:Number(on), of:2, sea})

export function settingsPage(facts:Facts):Page {
  const {p, split, camera, race} = facts
  const assisted = race ? race.assisted : p.assist
  const assist:Row = {...toggle('assist', tr('Corner assist','Beygjuaðstoð'), assisted, {show:'assist', on:assisted}),
    ...race ? {locked:inRace()} : {say:tr('Steering & braking','Stýri og hemlar')}}
  const manual = p.manual && !split
  const gearbox:Row = {id:'gearbox', kind:'choice', name:tr('Transmission','Gírskipting'),
    value:manual ? tr('Manual','Beinskipt') : tr('Automatic','Sjálfskipt'), at:Number(manual), of:2,
    locked:split ? tr('Split screen','Skiptur skjár') : undefined, sea:{show:'gearbox', on:manual}}
  const groups:Group[] = [
    {id:'top', rows:[volumeRow(p, 'master'), splitRow(p), levelRow(facts), cameraRow(camera)]},
    {id:'drive', name:tr('Driving','Akstur'), rows:[assist, gearbox,
      toggle('motion', tr('Camera effects','Hreyfiáhrif'), p.motion, {show:'motion', on:p.motion}),
      {id:'controls', kind:'page', name:tr('Controls & calibration','Stýringar og kvörðun')}]},
    {id:'sound', name:tr('Sound','Hljóð'), rows:[volumeRow(p, 'music'), volumeRow(p, 'sfx'),
      {id:'playlist', kind:'page', name:tr('My music','Tónlistin mín')}]},
    {id:'picture', name:tr('Picture','Mynd'), rows:[
      {id:'quality', kind:'page', name:graphicsTitle(), value:graphicsSummary(p), sea:{show:'graphics', part:'all', at:graphics(p)}},
      // The home yard and the words belong to the menu, not to a race that stands still.
      ...race ? [] : [
        {id:'title-season', kind:'choice', name:tr('Season','Árstíð'), value:titleSeasonName(p.titleSeason),
          at:titleSeasons.indexOf(p.titleSeason), of:titleSeasons.length, sea:{show:'season', at:p.titleSeason}} satisfies Row,
        {id:'language', kind:'choice', name:tr('Language','Tungumál · Language'), value:tr('English','Íslenska'), at:Number(isIcelandic()), of:2} satisfies Row]]},
    {id:'last', rows:[{id:'credits', kind:'page', name:tr('Map credits','Heimildir')}]},
  ]
  return {id:'settings', title:tr('Settings','Stillingar'), up:race ? tr('Paused','Hlé') : tr('Back','Til baka'), groups}
}

export type Limits = {msaa:number, filter:number, samples:readonly number[]}
export type Glass = {width:number, height:number, dpr:number}
const tierName = (tier:Tier) => ({low:tr('Low','Lág'), medium:tr('Medium','Miðlungs'), high:tr('High','Há')})[tier]
/** What the picture is asked to be. The game may draw it smaller while driving. */
export function targetSize(p:Profile, {width, height, dpr}:Glass) {
  const scale = drawingScale(p, width, height, dpr, 16384)
  return Math.floor(width * scale) + ' × ' + Math.floor(height * scale)
}

export function graphicsPage(p:Profile, glass:Glass, limits:Limits|undefined, paused:boolean):Page {
  const g = graphics(p), base = preset(p)
  const sea = (part:'all'|keyof Graphics):Row['sea'] => ({show:'graphics', part, at:g})
  const part = <K extends keyof Graphics>(id:K, name:string, say:string, all:readonly Graphics[K][], word:(value:Graphics[K]) => string):Row =>
    ({id, kind:'choice', name, say, value:word(g[id]), at:all.indexOf(g[id]), of:all.length, sea:sea(id)})
  const supported = limits?.samples.filter(n => n > 0).map(n => n + '×').join(' / ')
  return {id:'graphics', title:graphicsTitle(), up:tr('Settings','Stillingar'), groups:[
    {id:'preset', rows:[{id:'preset', kind:'choice', name:tr('Preset','Forstilling'), value:graphicsSummary(p), say:lensCaption(base),
      at:tiers.indexOf(base), of:tiers.length, sea:sea('all')}]},
    {id:'parts', rows:[
      part('msaa', tr('Multisampling Anti-Aliasing Mode','Kantjöfnun (MSAA)'), tr('Smooths edges on cars and fences.','Mýkir útlínur bíla og girðinga.'),
        [0,2,4,8], n => n ? n + '× MSAA' : tr('Off','Af')),
      part('model', tr('Model/Texture Detail','Gæði líkana og áferðar'), tr('Sharpens plates and rounds wheel rims.','Skerpir númeraplötur og mýkir útlínur felga.'), tiers, tierName),
      part('shader', tr('Shader Detail','Gæði skyggingar'), tr('Adds glints to gravel and water.','Gefur möl og vatni glampa.'), tiers, tierName),
      part('particles', tr('Particle Detail','Gæði agna'), tr('Controls the amount of dust and spray.','Stýrir ryki og vatnsúða.'), tiers, tierName),
      part('filter', tr('Texture Filtering Mode','Áferðarsíun'), tr('Keeps the road sharp in the distance.','Heldur veginum skýrum í fjarska.'),
        [1,2,4,8,16], n => n === 1 ? tr('Trilinear','Þrílínuleg') : n + '× ' + tr('Anisotropic','Misátta')),
    ]},
  ], notes:[
    tr('Target resolution','Áætluð upplausn') + ' ' + targetSize(p, glass),
    limits ? tr('GPU support','Skjákort') + ' · MSAA ' + (supported || tr('Off','Af')) + ' · ' + tr('Filtering up to ','Síun að ') + limits.filter + '×'
      : tr('MSAA and texture filtering depend on your GPU.','Kantjöfnun og áferðarsíun ráðast af skjákortinu.'),
    ...paused ? [tr('Model, shader and particle changes apply at the next event.','Breytingar á líkönum, skyggingu og ögnum taka gildi í næstu keppni.')] : [],
  ]}
}

export const creditsPage = ():Page => ({id:'credits', title:tr('Map credits','Heimildir'), up:tr('Settings','Stillingar'), groups:[], text:[
  {head:'Ingjaldssandur', lines:[tr('Based on Icelandic survey data, local history and farm photography. The race routes include purpose-built links, widened surfaces and temporary race equipment.',
    'Byggt á íslenskum landmælingum, staðháttum og ljósmyndum af bæjunum. Brautirnar eru breikkaðar og tengdar saman fyrir leikinn.')]},
  {head:tr('Terrain and map','Landslag og kort'), lines:['ÍslandsDEM v1.0 and IS 50V © Náttúrufræðistofnun, CC BY 4.0. ' +
    tr('Cropped, projected and resampled. Roads from Vegagerðin. Address points from HMS Staðfangaskrá.',
      'Gögn skorin til, vörpuð og endurreiknuð. Vegagerðin lagði til vegagögn. Heimilisföng úr staðfangaskrá HMS.'),
    'natt.is · creativecommons.org/licenses/by/4.0/']},
  {head:tr('Buildings and approaches','Hús og heimreiðar'), lines:['© OpenStreetMap contributors · ODbL 1.0', 'openstreetmap.org/copyright']},
  {head:tr('Place names','Örnefni'), lines:[tr('Kjartan Ólafsson, Sögur og sagnir. Áin means “the river” in Icelandic. Sæból house numbering varies between sources. Vorblóm built the hall marked VONALAND. The old gravel airstrip is paved for racing in the game.',
    'Kjartan Ólafsson, Sögur og sagnir. Heimildum ber ekki saman um númer bæja á Sæbóli. Vorblóm reisti samkomuhúsið sem merkt er VONALAND. Gamla malarflugbrautin er malbikuð fyrir keppni í leiknum.')]},
]})

/** A question with its safe answer first. */
export const question = (id:string, title:string, say:readonly string[], stay:Row, go:Row):Page =>
  ({id, title, up:tr('Back','Til baka'), say, asks:true, groups:[{id:'answers', rows:[stay, go]}]})
const answer = (id:string, name:string):Row => ({id, kind:'action', name})

export const languagePage = () => question('language', tr('Switch to Icelandic?','Skipta yfir á ensku?'),
  [tr('Time trial ghosts from this session will be cleared.','Draugarnir úr tímatökunni hverfa.')],
  answer('back', tr('Keep ghosts','Halda draugunum')), answer('switch-language', tr('Íslenska','English')))
