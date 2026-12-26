import type { Drive, DriveControl } from './types'
import { isIcelandic, tr } from './i18n'
import { KartFeedback, type FeedbackFrame } from './kart-feedback'
import { StoryFeedback, storyFeedbackFrame, vehiclePulse, type StoryFeedbackSource } from './story-feedback'
import type { StoryInput } from './story-controls'
import { gripExtras, joyButtons, joyKind, joyName, selectJoy, webJoy } from './joycon'
import type { Joy, JoyFrame, JoyMode } from './joycon'

export type Nav = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'camera' | 'restart' | 'flip'
export type Action = DriveControl | Exclude<Nav,'flip'>
export type DrivingAction = DriveControl | 'camera' | 'pause' | 'restart'
export type Profile = 'keyboard' | 'controller' | 'wheel'
type MenuAction = Exclude<Nav,'pause'|'restart'|'camera'|'flip'>
/** One hand on a menu: half of a keyboard, the keys both halves share, or a pad. What it holds now, and what it tapped since it was last asked. */
export type MenuHand = {id: string, name: string, held: readonly Nav[], taps: readonly Nav[], pad?: {key: string, slot: string}}
type Pending = Nav | {menu: Nav, race?: Nav}
export const actionLabel: Record<Action,string> = {
  get left() { return tr('Menu left','Til vinstri') },
  get right() { return tr('Menu right','Til hægri') },
  get up() { return tr('Menu up','Upp') },
  get down() { return tr('Menu down','Niður') },
  get confirm() { return tr('Select','Velja') },
  get back() { return tr('Go back','Til baka') },
  get steer() { return tr('Steering','Stýri') },
  get throttle() { return tr('Throttle','Gjöf') },
  get brake() { return tr('Brake','Bremsa') },
  get clutch() { return tr('Clutch','Kúpling') },
  get handbrake() { return tr('Handbrake','Handbremsa') },
  get boost() { return tr('Boost','Nitró') },
  get item() { return tr('Use item','Nota hlut') },
  get itemBack() { return tr('Aim behind (hold)','Miða aftur fyrir (halda)') },
  get itemNext() { return tr('Switch item','Skipta um hlut') },
  get shiftUp() { return tr('Shift up','Gíra upp') },
  get shiftDown() { return tr('Shift down','Gíra niður') },
  get reset() { return tr('Recover','Aftur á braut') },
  get camera() { return tr('Camera','Myndavél') },
  get pause() { return tr('Pause','Hlé') },
  get restart() { return tr('Restart','Byrja aftur') },
}

export function keyboardAction(action: Action) {
  if (action === 'left') return tr('Steer left','Beygja til vinstri')
  if (action === 'right') return tr('Steer right','Beygja til hægri')
  return actionLabel[action]
}

const gamepadNames = {
  sony:['Cross','Circle','Square','Triangle','L1','R1','L2','R2','Share','Options','L3','R3'],
  switch:['B','A','Y','X','L','R','ZL','ZR','−','+','Left click','Right click'],
  other:['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS'],
}
const sticks = ['Left stick X','Left stick Y','Right stick X','Right stick Y']
const hatArrows = ['↑','↓','←','→']
// The direction pad has no printed legend, so its name is translated.
export const dpadName = () => tr('D-pad','Stefnuhnappur')
const hat = (index: number) => hatArrows[index] === undefined ? undefined : dpadName()+' '+hatArrows[index]
const keyboardHints: Record<MenuAction,string> = {confirm:'Enter', back:'Esc', up:'↑', down:'↓', left:'←', right:'→'}

// Translate descriptive labels only. Legends printed on the hardware, device
// IDs and the names used to match saved assignments stay unchanged.
const buttonNames: Record<string,string> = {
  Cross:'Kross', Circle:'Hringur', Square:'Ferningur', Triangle:'Þríhyrningur',
  'Left stick X':'Vinstri pinni X', 'Left stick Y':'Vinstri pinni Y',
  'Right stick X':'Hægri pinni X', 'Right stick Y':'Hægri pinni Y',
  'Left click':'Ýta á v. pinna', 'Right click':'Ýta á h. pinna',
  Bottom:'Neðri', Right:'Hægri', Left:'Vinstri', Top:'Efri',
  'Stick X':'Pinni X', 'Stick Y':'Pinni Y', 'Stick click':'Ýta á pinna',
}
const buttonName = (name: string) => isIcelandic() ? buttonNames[name] ?? name : name

interface Joystick {
  id: string
  index: number
  axes: number[]
  buttons: number[]
  joy?: Joy
  horizontal?: boolean
  standard?: boolean
  // SDL can drive this pad's motors through window.sandur.rumble.
  rumble?: boolean
  raw?: Pick<Joystick,'id'|'axes'|'buttons'>
}
// Strengths from 0 to 1. Low is the strong, low-frequency motor.
interface NativeRumble { low:number, high:number, ms:number, left?:number, right?:number }
declare global {
  interface Window {
    sandur?: {getJoysticks(): Joystick[], onRecovered?(listener: () => void): void,
      rumble?(index: number, effect: NativeRumble): void,
      /** Keeps a JPEG in the pictures of whoever plays. True when it is on the disk. */
      picture?(name: string, bytes: Uint8Array): Promise<boolean>}
  }
}

interface Device extends Joystick {
  key: string
  label: string
  standard: boolean
  slot: string
  gamepad?: Gamepad
  nativeIndex?: number
}

interface Mapping {
  device: string
  axis: boolean
  stickOnly?: true
  index: number
  alternate?: number
  rest: number
  full: number
  left: number
  inverted: boolean
  dead: number
}
type MapSet = Partial<Record<Action, Mapping>>
interface Config {
  itemBindings: true
  rearAimBindings: true
  switchBindings: true
  restartMigrated: true
  rumble: boolean
  keyboard: Record<string, Action>
  controller: MapSet
  nintendo: MapSet
  dualshock: MapSet
  solo: MapSet
  joyMode: JoyMode
  wheel: MapSet
}
interface Capture {
  profile: Profile
  pad?: Device
  action: Action
  start: number
  baseline: Device[]
  progress?: { device: string, mapping: Mapping }
}
interface LocalKeys {
  reserved:(code:string)=>boolean
  down:(code:string)=>boolean
  dispose:()=>void
  taps:Set<string>
  onPress?:(code:string)=>void
  onThrottle?:(padValue:number)=>void
  drivers?:readonly string[]
}

const storageKey = 'sandur.controls.v1'
const keyNav: Record<string, Nav> = {
  ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right',
  KeyW:'up', KeyS:'down', KeyA:'left', KeyD:'right',
  Enter:'confirm', NumpadEnter:'confirm', Backspace:'back', Escape:'pause',
}
// Turns a screen with two sides over, in menus only: this key, and either shoulder of any pad.
const flipKey = 'KeyM'
export const flipButtons = [4,5] as const
// The keys of a photographer (src/photo.ts). They fly, choose and shoot, and do
// nothing else while the camera is out, whatever a race uses them for.
const flightKeys: ReadonlySet<string> = new Set(['KeyW','KeyA','KeyS','KeyD','KeyR','KeyF','KeyQ','KeyE','KeyH','Space'])
const commands: Action[] = ['steer','throttle','brake','clutch','handbrake','boost','item','itemBack','itemNext','shiftUp',
  'shiftDown','reset','camera','pause','restart','up','down','left','right','confirm','back']
const directions: Nav[] = ['up','down','left','right']
const menu = (action: Action) => action === 'confirm' || action === 'back' || directions.includes(action as Nav)
const direct = (a: Action) => a === 'pause' || a === 'camera' || a === 'restart'
const edge = (a: Action) => a === 'reset' || a === 'shiftUp' || a === 'shiftDown' || a === 'item' || a === 'itemNext'
const continuous = (action: Action) => ['steer','throttle','brake','clutch'].includes(action)
const clip = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const axis = (n: number) => Number.isFinite(n) ? clip(n, -1) : 0
const button = (n: number) => Number.isFinite(n) ? clip(n) : 0
const wheelAdapter = (id:string) => /wheel|steering|shifter|pedal|handbrake/i.test(id)

// Ignore small vertical movements during steering. The press and release
// thresholds on this half-axis are 64% and 48% of downward travel.
const rearStick = ():Mapping => ({...mapping('',true,1), stickOnly:true, dead:.2})
const pauseButton = mapping('',false,9)
// A pad's D-pad right switches the item, and so does a flick of the right
// stick to either side.
const switchButton = 15
const flickAxis = 2

function padLayout(buttons: readonly (Action|null)[], confirm: 0|1): MapSet {
  const table: MapSet = {steer:{...mapping('', true, 0),dead:.1}, itemBack:rearStick(),
    confirm:mapping('',false,confirm),back:mapping('',false,1-confirm)}
  buttons.forEach((action,index)=>{if(action) table[action]=mapping('',false,index)})
  return table
}

function defaults(): Config {
  // Keep the east face button for drivers used to the original handbrake.
  // The D-pad doubles as the manual shifter only while driving.
  const controller=padLayout(['boost',null,'clutch','reset','item','handbrake',
    'brake','throttle','camera','pause',null,null,'up','down','left','right'],0)
  controller.handbrake!.alternate=1
  // The Pro, grip and DualShock share physical positions. Each brand gets
  // its own copy so remapping Circle never changes the Switch's A button.
  const nintendo=padLayout(['brake','throttle',null,'boost','item','handbrake',
    null,null,'camera','pause',null,'clutch','up','down','left','right'],1)
  nintendo.throttle!.alternate=2
  nintendo.item!.alternate=6
  nintendo.handbrake!.alternate=7
  // Pressing down to aim a rear throw can also click the stick. Keep that
  // click free, and share D-pad left with menu navigation like the shifter.
  nintendo.reset=mapping('',false,14)
  for (const table of [controller,nintendo]) {
    table.itemNext=mapping('',false,switchButton)
    table.shiftUp=mapping('',false,12)
    table.shiftDown=mapping('',false,13)
  }
  // Both sideways halves have the same face positions. SL/SR are on top.
  const solo=padLayout(['brake','throttle','boost','reset','shiftDown','shiftUp',
    'item','handbrake','camera','pause'],1)
  return {
    itemBindings:true, rearAimBindings:true, switchBindings:true, restartMigrated:true, rumble:true,
    keyboard: {KeyW:'throttle', ArrowUp:'throttle', KeyS:'brake', ArrowDown:'brake',
      KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right',
      ShiftLeft:'boost', ShiftRight:'boost', KeyZ:'boost', KeyX:'clutch', KeyV:'item', KeyB:'itemBack', KeyF:'itemNext',
      Space:'handbrake', KeyQ:'shiftDown', KeyE:'shiftUp', KeyR:'reset', KeyC:'camera',
      KeyP:'pause'},
    controller, nintendo, dualshock:structuredClone(nintendo), solo, joyMode:'auto', wheel:{},
  }
}

function mapping(device: string, isAxis: boolean, index: number): Mapping {
  return { device, axis:isAxis, index, rest:0, full:1, left:-1, inverted:false, dead:isAxis ? .03 : 0 }
}

// Menu buttons may double as driving controls. The three commands below are
// handled on the navigation queue, so sharing one would submit two commands.
function conflicting(a: Action, b: Action) {
  return menu(a) === menu(b) || direct(a) || direct(b)
}

// Upgrade old defaults once. A remapped bumper, wheel or key is never stolen,
// and removing a new binding must survive the next launch.
function addItemBindings(value: Config) {
  const {keyboard,controller,solo}=value
  const key=['KeyV','KeyB','KeyG','KeyJ'].find(code=>!keyboard[code])
  if (key && !Object.values(keyboard).includes('item')) keyboard[key]='item'
  const free=(table:MapSet,index:number)=>!commands.some(a=>{
    const m=table[a]
    return m && !m.axis && (m.index===index || m.alternate===index) && conflicting(a,'item')
  })
  const stock=(m:Mapping|undefined,index:number)=>m && !m.axis && !m.device && m.index===index && !m.inverted
  if (!controller.item) {
    if (stock(controller.shiftDown,4) && stock(controller.shiftUp,5) &&
        stock(controller.handbrake,1) && free(controller,12) && free(controller,13)) {
      const pad=defaults().controller
      for (const a of ['handbrake','shiftUp','shiftDown'] as const) controller[a]=pad[a]
    }
    const button=[4,10,14,15,12,13].find(index=>free(controller,index))
    if (button!==undefined) controller.item=mapping('',false,button)
  }
  if (!solo.item) {
    if (stock(solo.clutch,2)) delete solo.clutch
    const button=[2,4,5,3,8].find(index=>free(solo,index))
    if (button!==undefined) solo.item=mapping('',false,button)
  }
  value.itemBindings=true
}

// Keep existing key and axis assignments, including custom pedals on stick Y.
// The HUD can fall back to a keyboard binding on a fully assigned pad.
function addRearAim(value: Config) {
  const key=['KeyB','KeyG','KeyJ','KeyK'].find(code=>!value.keyboard[code])
  if(key && !Object.values(value.keyboard).includes('itemBack')) value.keyboard[key]='itemBack'
  for(const table of [value.controller,value.solo]) {
    if(!table.itemBack && !Object.values(table).some(m=>m.axis && m.index===1)) table.itemBack=rearStick()
  }
  value.rearAimBindings=true
}

// The three pockets came later than most saves. A taken key or D-pad right
// stays as it is; a seat without a switch button gets the automatic pick.
function addItemSwitch(value: Config) {
  const {keyboard}=value
  const key=['KeyF','KeyG','KeyJ','KeyK'].find(code=>!keyboard[code])
  if(key && !Object.values(keyboard).includes('itemNext')) keyboard[key]='itemNext'
  for(const table of [value.controller,value.nintendo,value.dualshock]) {
    if(!table || table.itemNext) continue
    const taken=commands.some(a=>{
      const m=table[a]
      return m && !m.axis && (m.index===switchButton || m.alternate===switchButton) && conflicting(a,'itemNext')
    })
    if(!taken) table.itemNext=mapping('',false,switchButton)
  }
  value.switchBindings=true
}

// Older saves shared controller assignments across brands. Preserve an entire
// custom layout, including unbound actions, when a brand gets its own profile.
function splitPadProfiles(value: Config) {
  const stock=defaults()
  const unchanged=(saved:MapSet,original:MapSet)=>commands.every(action=>{
    const a=saved[action], b=original[action]
    if(!a || !b) return a===b
    return (Object.keys({...a,...b}) as (keyof Mapping)[]).every(key=>a[key]===b[key])
  })
  const sharedStock=unchanged(value.controller,stock.controller)
  if (!value.nintendo) {
    value.nintendo=sharedStock ? stock.nintendo : structuredClone(value.controller)
    const legacySolo=padLayout(['boost','handbrake','item','reset','shiftDown','shiftUp',
      'brake','throttle','camera','pause'],0)
    if (unchanged(value.solo,legacySolo)) value.solo=stock.solo
  }
  if (!value.dualshock) value.dualshock=sharedStock ? stock.dualshock : structuredClone(value.controller)
}

function validAlternate(action:string, m:Mapping, kartLayout:boolean) {
  if (m.alternate===undefined) return true
  if (m.axis) return false
  // A customized old full-pad layout can still use the east button to drift.
  if (action==='handbrake' && m.index===5 && m.alternate===1) return true
  return kartLayout && (action==='throttle' && m.index===1 && m.alternate===2 ||
    action==='item' && m.index===4 && m.alternate===6 ||
    action==='handbrake' && m.index===5 && m.alternate===7)
}

function load(host: Window): Config {
  try {
    const value: Config = JSON.parse(host.localStorage.getItem(storageKey) ?? 'null')
    if (value && [value.keyboard,value.controller,value.wheel].every(v =>
      v && typeof v === 'object' && !Array.isArray(v))
      && Object.values(value.keyboard).every(a => commands.includes(a))) {
      value.solo ??= defaults().solo
      value.rumble = value.rumble !== false
      if (!['left','right'].includes(value.joyMode)) value.joyMode = 'auto'
      const tables=[value.controller, value.solo, value.wheel]
      if (value.nintendo!==undefined) tables.push(value.nintendo)
      if (value.dualshock!==undefined) tables.push(value.dualshock)
      for (const table of tables) {
        if (!table || typeof table !== 'object' || Array.isArray(table)) return defaults()
        for (const [a, m] of Object.entries(table)) {
          if (!commands.includes(a as Action) || !Number.isInteger(m.index) || m.index < 0
            || !validAlternate(a,m,table===value.nintendo || table===value.dualshock)
            || typeof m.device !== 'string' || typeof m.axis !== 'boolean' || typeof m.inverted !== 'boolean'
            || ![m.rest,m.full,m.left,m.dead].every(Number.isFinite) || m.dead < 0 || m.dead > .5
            || m.full === m.rest || (a === 'steer' && m.left === m.rest)) return defaults()
        }
      }
      const keys = value.keyboard
      // A bump of F or the right stick used to discard the current race.
      // Retire just those defaults once. Other remaps and any deliberate
      // assignments made in Controls after this upgrade must survive reload.
      if (!value.restartMigrated) {
        if (keys.KeyF === 'restart') delete keys.KeyF
        const stick = value.controller.restart
        if (stick && !stick.device && !stick.axis && stick.index === 11 && !stick.inverted)
          delete value.controller.restart
        value.restartMigrated = true
      }
      // Upgrade the original two-Ctrl default only. A custom clutch or a
      // different action already assigned to X or Z takes precedence.
      if (!keys.KeyX && keys.ControlLeft === 'clutch' && keys.ControlRight === 'clutch') {
        keys.KeyX = 'clutch'
        delete keys.ControlLeft
        delete keys.ControlRight
      }
      if (!keys.KeyZ && keys.ShiftLeft === 'boost' && keys.ShiftRight === 'boost') keys.KeyZ = 'boost'
      if (!value.itemBindings) addItemBindings(value)
      if (!value.rearAimBindings) addRearAim(value)
      if (!value.switchBindings) addItemSwitch(value)
      if (!value.nintendo || !value.dualshock) splitPadProfiles(value)
      return value
    }
  } catch { /* Unavailable storage or obsolete data. */ }
  return defaults()
}

export function deviceName(id: string) {
  const joy = joyKind(id)
  if (joy) return joyName[joy]
  // USB identifiers take precedence over the generic "Wireless Controller"
  // name shared by several Bluetooth drivers.
  if (/Dual[ -]?Sense|\b(?:PS|PlayStation[® ]*)5\b|054c.*0(?:ce6|df2)/i.test(id)) return 'DualSense'
  if (/Switch.*Pro|^(?:Nintendo )?Pro Controller|057e.*(?:2009|2069)/i.test(id)) return 'Switch Pro'
  if (/Dual[ -]?Shock|\b(?:PS|PlayStation[® ]*|DS)4\b|054c.*0(?:5c4|9cc|ba0)|^(?:Sony .*?)?Wireless Controller/i.test(id)) return 'DualShock 4'
  if (/Xbox|XInput/i.test(id)) return 'Xbox'
  return id.split(' (')[0] || 'Gamepad'
}

// Bindings store the physical key code, named after the US layout. Label a
// key with the character the player's own layout prints on it: the browser's
// layout map where there is one, else the character the key last typed here.
let layout: ReadonlyMap<string,string> | undefined
const typed = new Map<string,string>()
type LayoutSource = {keyboard?: {getLayoutMap?(): Promise<ReadonlyMap<string,string>>}}
export async function readKeyboardLayout(source: LayoutSource | undefined = globalThis.navigator as LayoutSource | undefined) {
  try {
    const read = source?.keyboard?.getLayoutMap
    layout = read ? await read.call(source.keyboard) : undefined
  } catch {
    layout = undefined
  }
}
const character = (key: string | undefined) => key && [...key].length === 1 && key.trim() ? key : undefined
// Upper case without the system locale, and only where it stays one
// character: 'ß' keeps its own form rather than turning into 'SS'.
function printed(code: string) {
  const key = character(layout?.get(code)) ?? character(typed.get(code))
  const upper = key?.toUpperCase()
  return upper && [...upper].length === 1 ? upper : key
}

// With no layout map and no typed character, punctuation keys still read as
// what they print on a US keyboard, not as their codes.
const fallbackNames: Record<string,string> = {Quote:"'", Slash:'/', Comma:','}

export function keyName(code: string) {
  const names: Record<string,string> = {ArrowUp:'↑',ArrowRight:'→',ArrowDown:'↓',ArrowLeft:'←',
    ControlLeft:tr('L Ctrl','V Ctrl'),ControlRight:tr('R Ctrl','H Ctrl'),
    ShiftLeft:tr('L Shift','V Shift'),ShiftRight:tr('R Shift','H Shift'),Space:tr('Space','Bilslá')}
  return names[code] ?? printed(code) ?? fallbackNames[code] ?? code.replace(/^(Digit|Key)/, '')
}

function reading(sample: Device, m: Mapping) {
  // A standard-mapped wheel can report a pedal in the left stick's Y slot.
  if (m.stickOnly && wheelAdapter(sample.id)) return
  if (m.alternate!==undefined) return Math.max(sample.buttons[m.index]??0,sample.buttons[m.alternate]??0)
  return (m.axis ? sample.axes : sample.buttons)[m.index]
}

function output(sample: Device, m: Mapping, steer: boolean) {
  const raw = reading(sample, m)
  if (raw === undefined) return 0
  const deadzone = (v: number) => clip((v - m.dead) / (1 - m.dead))
  // Preserve asymmetric lock and independent half-axes on combined pedal sets.
  const right = (raw - m.rest) / (m.full - m.rest)
  if (!steer) return deadzone(m.inverted ? 1 - clip(right) : right)
  const value = right >= 0 ? deadzone(right) : -deadzone((raw - m.rest) / (m.left - m.rest))
  return m.inverted ? -value : value
}

// The Saga's height axis (story decision P12), in [-1,1] with up on the
// stick meaning up. It reads the stick that steers, past a 0.2 dead zone,
// unless a custom pedal already uses that axis; the rear aim only shares it
// in racing. A wheel or raw device never lifts.
function liftAxis(d:Device, table:MapSet) {
  if (!d.standard || wheelAdapter(d.id)) return
  const steer = table.steer
  const index = steer?.axis && (steer.index === 0 || steer.index === 2) ? steer.index + 1 : 1
  for (const a of commands) {
    const m = a === 'itemBack' ? undefined : table[a]
    if (m?.axis && m.index === index) return
  }
  return index
}
function padLift(d:Device, table:MapSet) {
  const index = liftAxis(d, table)
  if (index === undefined) return 0
  const up = -(d.axes[index] ?? 0)
  return Math.sign(up) * clip((Math.abs(up) - .2) / .8)
}

// A sideways flick of the right stick, from 0 to 1. Only on a pad whose
// switch button is bound and whose stick has no job of its own. A wheel's
// axes are pedals, and a sideways Joy-Con has one stick.
function switchFlick(d:Device, table:MapSet) {
  if (!table.itemNext || !d.standard || wheelAdapter(d.id) || d.joy && d.joy!=='pair') return 0
  const x = Math.abs(d.axes[flickAxis] ?? 0)
  // Below the release threshold it is drift, not a hand on the stick.
  if (!(x >= .35)) return 0
  for (const a of commands) {
    const m = table[a]
    if (m?.axis && m.index === flickAxis) return 0
  }
  return clip(x)
}

function stickDirection(d:Device, was?:ReadonlySet<Nav>) {
  if (!d.standard) return
  const x = d.axes[0] ?? 0, y = d.axes[1] ?? 0
  // Whoever holds it one way goes on doing so until the stick has clearly come back.
  const kept = was && ({left:-x, right:x, up:-y, down:y})
  for (const way of ['left','right','up','down'] as const) if (kept && was.has(way) && kept[way] > .42) return way
  if (Math.max(Math.abs(x),Math.abs(y)) > .6)
    return Math.abs(x) > Math.abs(y) ? x > 0 ? 'right':'left' : y > 0 ? 'down':'up'
}

/** It is held to a side, as far as a menu is concerned. */
export const leans = (d:Device) => !!stickDirection(d,new Set(directions))

export class Inputs {
  /** The left stick and WASD fly a camera, or still hold a car at its finish. The arrows and the direction pad choose. */
  flying: boolean | 'camera' = false
  // Identical controllers can have identical display names. Remember which
  // physical endpoint entered the adventure until a keyboard or pointer choice.
  confirmedPad?: Pick<Device,'slot'|'key'>
  private preferKeyboard = false
  device = 'Keyboard'
  // Opening Pause with Escape or a pointer changes the menu device. Keep
  // the last in-car device available for the driver's control guide.
  lastDriveDevice = 'Keyboard'
  devices: Device[] = []
  config: Config
  capture?: Capture
  hint = ''
  persisted = true
  canSplitJoyCons = false
  private pressed = new Set<string>()
  /** Every key a hand is on, also the ones a menu has put aside. */
  private down = new Set<string>()
  /** The menu keys that are down, and those that went down since hands() was last asked. */
  private readonly menuKeys = new Set<string>()
  private readonly menuTaps = new Set<string>()
  private readonly menuPads = new Map<string,Set<Nav>>()
  /** Two people at one keyboard: the space bar chooses for the left half, as Enter does for the right one. */
  spaceChooses = false
  /** Somebody walks a menu by hands() at this moment, and did so in the last picture. */
  private walked = false
  private asked = false
  /** What was pressed to walk that menu and is still held. In the car it counts for nothing until it is let go. */
  private readonly lent = new Set<string>()
  private readonly lentPads = new Map<string,Set<Nav>>()
  /** Pads that were gone and have not been at rest since: nothing they hold is a wish. */
  private readonly away = new Set<string>()
  private throttleKey = ''
  private localKeys?: LocalKeys
  private repeatable = new Set<string>()
  private shoulders = new Set<string>()
  private driving = new Set<string>()
  private inDrive = false
  // Menu transitions call clear() even while a lost pad is absent. Only a
  // physical release on that pad can re-arm its carried menu commands.
  private readonly reconnect = new Map<string,Set<Action>>()
  private rawDriver = false
  private disconnected = false
  private previous = new Set<Action>()
  private repeat = new Map<Action,number>()
  private pad: Partial<Record<Action,number>> = {}
  private pending: Pending[] = []
  private edges = {shiftUp:false, shiftDown:false, reset:false, item:false}
  private itemBack = false
  private itemNext = false
  private handbrakeTap = false
  private lastBrake = false
  private padDrifting = false
  private waitBrakeRelease = false
  private ignoreEdges = false
  private readonly pulses = new KartFeedback()
  private readonly storyPulses = new StoryFeedback()
  private readonly motors = new Map<string, Gamepad>()
  // Gamepad.timestamp of each browser PlayStation pad while SDL drove it.
  private readonly mirrored = new Map<number, number>()
  private readonly reduced?: MediaQueryList

  constructor(private host: Window = window) {
    this.config = load(host)
    this.reduced = host.matchMedia?.('(prefers-reduced-motion: reduce)')
    host.addEventListener('keydown', this.keyDown)
    host.addEventListener('keyup', this.keyUp)
    host.addEventListener('pointerdown', this.pointerChoice, {capture:true})
    host.addEventListener('click', this.pointerChoice, {capture:true})
    host.addEventListener('blur', this.blur)
    // The player may switch input sources while the game is in the background.
    host.addEventListener('focus', this.readLayout)
    this.readLayout()
  }

  private readLayout = () => { void readKeyboardLayout(this.host.navigator as LayoutSource | undefined) }

  get wasDisconnected() { return this.disconnected }

  // A shared keyboard needs physical key identity before aliases merge.
  // Latch very short taps until the local players consume them together.
  watchKeys(reserved:(code:string)=>boolean) {
    const taps=new Set<string>()
    const local:LocalKeys={
      reserved,down:(code:string)=>this.pressed.has(code),taps,
      dispose:()=>{ if(this.localKeys?.taps===taps)this.localKeys=undefined },
    }
    this.localKeys=local
    return local
  }

  padValue(pad:Device, action:Action) {
    const table=this.assignments('controller',pad), m=table[action]
    if (this.carried(pad,table,action)) return 0
    const value=m && (!m.device || m.device===pad.key) ? output(pad,m,action==='steer') : 0
    return action==='itemNext' ? Math.max(value,switchFlick(pad,table)) : value
  }

  // Whether the driver can switch items on the device in hand. Without a
  // button for it the game picks the right item instead (Drive.itemAuto).
  canSwitch(pad?:Device) {
    const source=pad ?? (this.device==='Keyboard' ? undefined : this.devices.find(d=>d.label===this.device))
    if(!source) {
      for(const code in this.config.keyboard) if(this.config.keyboard[code]==='itemNext') return true
      return false
    }
    const m=this.assignments(source.standard?'controller':'wheel',source).itemNext
    return !!m && (!m.device || this.devices.some(d=>d.key===m.device))
  }

  // Height for the Saga's aircraft (P12). One pad: its stick. 'keyboard':
  // the keys bound to shifting, held, feed +1 and -1. Without an argument
  // (one player) the strongest of the keyboard and every pad. Racing and
  // Drive never see it.
  /** The keys that are held at this moment, for the keyboard drawn on Controls. */
  keysDown() { return [...this.pressed] }

  /** Whether this pad's stick sets the Saga's height (a wheel's never does). */
  liftsByStick(d: Device) { return liftAxis(d, this.assignments('controller', d)) !== undefined }

  lift(source?: Device | 'keyboard') {
    if (source && source !== 'keyboard') return padLift(source, this.assignments('controller', source))
    let value = Number(this.keyHeld('shiftUp')) - Number(this.keyHeld('shiftDown'))
    if (!source) for (const d of this.devices) {
      const pad = d.standard ? padLift(d, this.assignments('controller', d)) : 0
      if (Math.abs(pad) > Math.abs(value)) value = pad
    }
    return value
  }

  toggleRumble() {
    this.config.rumble = !this.config.rumble
    this.pulses.stop()
    this.storyPulses.stop()
    this.save()
  }

  feedback(race: FeedbackFrame, motion: boolean) {
    const motor = race.player.finished === null ? this.drivingMotor(motion) : undefined
    if (motor) this.pulses.update(race,motor)
    else this.pulses.stop()
  }

  // A Saga chapter's own pulses, under the same rules as a race's. With two
  // seats, what happens to the vehicle reaches the driver's pad and a press
  // reaches the pad that made it. A keyboard seat feels nothing.
  storyFeedback(chapter: StoryFeedbackSource, controls: StoryInput, motion: boolean,
      crew?: {readonly seatPads?: {readonly driver?: Device, readonly helper?: Device}}) {
    const seats = crew?.seatPads
    const solo = seats ? undefined : this.drivingMotor(motion)
    if (!this.feedbackAllowed(motion) || !seats && !solo) return this.storyPulses.stop()
    const output = (d?: Device) => d?.standard ? this.motor(d) : undefined
    this.storyPulses.update(storyFeedbackFrame(chapter,controls), kind => {
      if (!seats) return solo
      if (vehiclePulse(kind)) return output(seats.driver)
      const pressed = (d?: Device) => !!d && (kind === 'kvitta' ? this.padValue(d,'reset') >= .35 :
        this.padValue(d,'item') >= .35 || this.padValue(d,'throttle') >= .25)
      return output([seats.helper, seats.driver].find(pressed))
    })
  }

  private feedbackAllowed(motion: boolean) {
    return motion && this.config.rumble && !this.reduced?.matches && !this.capture && !this.host.document?.hidden
  }

  private drivingMotor(motion: boolean) {
    if (!this.feedbackAllowed(motion) || this.device === 'Keyboard') return
    // A pedal, raw wheel, idle controller or mirrored SDL joystick is never
    // a vibration output. Only address the gamepad currently driving.
    for (const d of this.devices) {
      if (!d.standard || d.label !== this.device || !this.driving.has(d.key)) continue
      const motor = this.motor(d)
      if (motor) return motor
    }
  }

  /** One short pulse in the pad that was just used: a step in a menu, a cup that lands. */
  tap(strong: number, duration = 26) {
    if (!this.feedbackAllowed(true) || this.device === 'Keyboard') return
    const pad = this.devices.find(d => d.standard && d.label === this.device), motor = pad && this.motor(pad)?.vibrationActuator
    try {
      void motor?.playEffect?.('dual-rumble', { duration, strongMagnitude: strong * .8, weakMagnitude: strong }).catch(() => {})
    } catch { /* a pad without a motor stays still */ }
  }

  /** The same in one pad, whoever used something last: somebody has sat down with it. */
  shake(pad: Device | undefined, duration: number, strong = .5) {
    if (!pad || !this.feedbackAllowed(true)) return
    try {
      void this.motor(pad)?.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude: strong * .8, weakMagnitude: strong }).catch(() => {})
    } catch { /* a pad without a motor stays still */ }
  }

  // Whether a connected controller can vibrate. 'none' with no controller.
  get rumbleSupport(): 'none' | 'yes' | 'no' {
    const pads = this.devices.filter(d => d.standard)
    if (!pads.length) return 'none'
    return pads.some(d => this.motor(d)?.vibrationActuator) ? 'yes' : 'no'
  }

  // SDL drives a native pad's motors, including a DualSense that Chromium
  // cannot vibrate. Otherwise the browser's actuator, if it has one.
  private motor(d: Device): Gamepad | undefined {
    const rumble = this.host.sandur?.rumble
    if (d.nativeIndex === undefined || !d.rumble || !rumble) return d.gamepad ?? undefined
    const index = d.nativeIndex, id = 'sdl:' + index + ':' + d.id
    let pad = this.motors.get(id)
    if (!pad) {
      const done = () => Promise.resolve<GamepadHapticsResult>('complete')
      const vibrationActuator = {
        playEffect(type: GamepadHapticEffectType, p: GamepadEffectParameters = {}) {
          rumble(index, {low:p.strongMagnitude ?? 0, high:p.weakMagnitude ?? 0, ms:p.duration ?? 0,
            ...(type === 'trigger-rumble' ? {left:p.leftTrigger ?? 0, right:p.rightTrigger ?? 0} : {})})
          return done()
        },
        reset() {
          rumble(index, {low:0, high:0, ms:0})
          return done()
        },
      } as unknown as GamepadHapticActuator
      pad = {id, index, vibrationActuator} as unknown as Gamepad
      this.motors.set(id, pad)
    }
    return pad
  }

  get controller() {
    return this.devices.find(d => d.standard && d.label === this.device) ?? this.devices.find(d => d.standard)
  }

  get handoffHeld() {
    // Y or Square can carry the throttle through a finish without holding Confirm.
    // Check the source so a separate pedal or another pad stays independent.
    return this.previous.has('confirm') || this.previous.has('back') ||
      this.previous.has('boost') || this.previous.has('handbrake') || this.previous.has('item') ||
      this.previous.has('throttle') && this.devices.some(d=>d.standard &&
        (this.padProfile(d)==='nintendo' || this.padProfile(d)==='dualshock') && this.padValue(d,'throttle')>=.35)
  }
  get singleJoyCon() {
    const joy = this.controller?.joy
    return joy === 'left' || joy === 'right'
  }

  private padProfile(pad = this.controller) {
    if (pad?.joy && pad.joy !== 'pair') return 'solo'
    if (pad?.label.startsWith('DualShock 4') && !wheelAdapter(pad.id)) return 'dualshock'
    return pad?.joy === 'pair' || pad?.label.startsWith('Switch Pro') ? 'nintendo' : 'controller'
  }

  assignments(profile: 'controller'|'wheel', pad = this.controller) {
    return this.config[profile==='controller' ? this.padProfile(pad) : profile]
  }

  cycleJoyCon(d:1|-1 = 1) {
    if (!this.canSplitJoyCons && this.config.joyMode === 'auto') return
    const modes = ['auto','left','right'] as const
    this.config.joyMode = !this.canSplitJoyCons ? 'auto' : modes[(modes.indexOf(this.config.joyMode) + d + 3) % 3]
    this.save()
    this.ignoreEdges = true
    this.poll()
    // It has another name and another table now, and a button that is still down may mean something else in it.
    for (const d of this.devices) if (d.joy) this.away.add(d.label)
  }

  bindingLabel(profile: Profile, action: Action, compact = false, pad = this.controller) {
    if (profile === 'keyboard') {
      const keys = Object.keys(this.config.keyboard).filter(k => this.config.keyboard[k] === action)
      const bothShifts = keys.includes('ShiftLeft') && keys.includes('ShiftRight')
      return keys.filter(k => !bothShifts || k !== 'ShiftRight')
        .map(k => bothShifts && k === 'ShiftLeft' ? 'Shift' : keyName(k)).join(' / ')
    }
    const m = this.assignments(profile,pad)[action]
    if (!m || m.stickOnly && pad && wheelAdapter(pad.id)) return ''
    const fallback = (m.axis ? tr('Axis ','Ás ') : compact ? tr('Btn ','T ') : tr('Button ','Takki ')) + (m.index + 1)
    if (profile === 'wheel') return fallback
    if (action==='itemBack' && m.axis && m.index<4) {
      const solo=pad?.joy && pad.joy!=='pair'
      const stick=solo ? tr('Stick','Pinni') : compact ? m.index<2?'LS':'RS'
        : buttonName(sticks[m.index]).slice(0,-2)
      const positive=m.full>m.rest
      const arrow=m.index%2 ? positive?'↓':'↑' : positive?'→':'←'
      return stick+' '+arrow
    }
    if (pad?.joy && pad.joy !== 'pair') {
      return buttonName((m.axis ? ['Stick X','Stick Y'] : joyButtons[pad.joy])[m.index] ?? '')
    }
    const family = pad?.label.startsWith('Dual') ? 'sony' : pad?.joy || pad?.label.startsWith('Switch') ? 'switch' : 'other'
    if (m.axis) return buttonName(sticks[m.index] ?? fallback)
    if (compact && family === 'sony' && m.index < 4) return ['×','○','□','△'][m.index]
    if (pad?.label.startsWith('DualSense') && m.index === 8) return 'Create'
    if (family==='sony' && m.index===16) return 'PS'
    if (family==='sony' && m.index===17) return tr('Touchpad','Snertiflötur')
    if (family==='switch' && m.index>=16) return gripExtras[m.index-16] ?? fallback
    if (m.alternate!==undefined && !compact)
      return buttonName(gamepadNames[family][m.index])+' / '+buttonName(gamepadNames[family][m.alternate])
    return buttonName(gamepadNames[family][m.index] ?? hat(m.index - 12) ?? fallback)
  }

  /** What is printed on the button a standard pad has in this place. */
  placeLabel(index: number) {
    const {controller: pad} = this
    if (pad?.joy && pad.joy !== 'pair') return buttonName(joyButtons[pad.joy][index] ?? '')
    const family = pad?.label.startsWith('Dual') ? 'sony' : pad?.joy || pad?.label.startsWith('Switch') ? 'switch' : 'other'
    return buttonName(gamepadNames[family][index] ?? '')
  }
  /** The stick itself, to be pushed and not clicked. Half a Joy-Con has one. */
  stickLabel(side: 'left'|'right') {
    if (this.singleJoyCon) return side==='left' ? tr('Stick','Pinni') : ''
    return buttonName(side==='left' ? sticks[0] : sticks[2]).slice(0,-2)
  }

  get driveProfile(): Profile {
    if (this.device==='Keyboard') return 'keyboard'
    return this.devices.some(d=>d.standard && d.label===this.device) ? 'controller' : 'wheel'
  }

  // HUD prompts show one usable binding. The paused guide also includes
  // aliases and identifies keyboard fallbacks on a partial wheel/pad setup.
  driveBinding(action: DrivingAction, device=this.device, all=false, direction?: -1|1) {
    const source=this.devices.find(d=>d.label===device)
    if (source) {
      const profile: Profile=source.standard?'controller':'wheel'
      const m=this.assignments(profile,source)[action]
      const unit=m?.device ? this.devices.find(d=>d.key===m.device) : source
      if (m && unit && reading(unit,m)!==undefined) {
        let label=this.bindingLabel(profile,action,true,source)
        if (all && (m.alternate!==undefined || action==='itemBack' && m.axis))
          label=this.bindingLabel(profile,action,false,source)
        if (action==='steer' && m.axis) {
          const positive=(m.full>m.rest)!==m.inverted
          const right=direction===1 ? positive : !positive
          const vertical=profile==='controller' && (m.index===1 || m.index===3)
          if (direction) {
            const arrow=vertical ? right?'↓':'↑' : right?'→':'←'
            label=label.replace(/ [XY]$/,'')+' '+arrow
          } else if (!all && !vertical) label=label.replace(/ X$/,'')
        }
        if (label) return {profile,label}
      }
    }
    const key=(a:Action)=>{
      const keys=this.bindingLabel('keyboard',a)
      return all ? keys : keys.split(' / ')[0]
    }
    // Escape always pauses, even after clearing the remappable shortcut.
    const label=action==='pause' ? all && key(action) ? 'Esc / '+key(action) : 'Esc'
      : action!=='steer' ? key(action)
      : direction ? key(direction<0?'left':'right') : [key('left'),key('right')].filter(Boolean).join(' / ')
    return {profile:'keyboard' as const,label}
  }

  driveLabel(action: DrivingAction, direction?: -1|1) {
    // Keep the driver's own accelerator on the catch prompt after release.
    if (action==='throttle' && this.device==='Keyboard' && this.config.keyboard[this.throttleKey]==='throttle')
      return keyName(this.throttleKey)
    return this.driveBinding(action,this.device,false,direction).label
  }

  // Menu frames discard single-tick driving events. Read physical holds
  // for the practice display without consuming or re-arming those events.
  drivingHeld(action: DrivingAction) {
    return action==='steer' && Math.abs(this.pad.steer??0)>.05 || this.previous.has(action) || this.keyHeld(action)
  }

  private keyHeld(action: DrivingAction) {
    for (const code of this.pressed) {
      const held=this.config.keyboard[code]
      if (held===action || action==='steer' && (held==='left'||held==='right')) return true
    }
    return false
  }

  // While trying the pedals or driving past a story stop, a shared face
  // button must act on the car without also accepting or leaving a screen.
  pedalNavigation(action: 'confirm'|'back') {
    const d=this.devices.find(p=>p.standard && p.label===this.device)
    if (!d) return false
    const map=this.assignments('controller',d)
    const key=map[action]
    if (!key || key.axis) return false
    return [map.throttle,map.brake].some(m=>m && !m.axis &&
      (m.index===key.index || m.alternate===key.index))
  }

  navLabel(action: MenuAction): string {
    if (this.device === 'Keyboard') return keyboardHints[action]
    const standard = this.devices.some(d => d.standard && d.label === this.device)
    const profile = standard ? 'controller' : 'wheel'
    const m = this.assignments(profile)[action]
    if (!m || (m.device && !this.devices.some(d => d.key === m.device))) {
      if (standard && directions.includes(action)) return tr('Stick ','Pinni ') + keyboardHints[action]
      return keyboardHints[action]
    }
    return this.bindingLabel(profile,action,true)
  }

  dispose() {
    this.host.removeEventListener('keydown', this.keyDown)
    this.host.removeEventListener('keyup', this.keyUp)
    this.host.removeEventListener('pointerdown', this.pointerChoice, {capture:true})
    this.host.removeEventListener('click', this.pointerChoice, {capture:true})
    this.host.removeEventListener('blur', this.blur)
    this.host.removeEventListener('focus', this.readLayout)
    this.clear()
  }

  clear(preserveDrive = false) {
    this.pulses.stop()
    this.storyPulses.stop()
    this.localKeys?.taps.clear()
    if (preserveDrive) {
      // What walked the menu is not for the car. The gas is: whoever presses it in the pause wants to go.
      const walked = (key: string, a?: Action) => a !== 'throttle' && this.lent.has(key)
      for (const key of this.pressed) {
        const a = this.config.keyboard[key]
        if (walked(key, a) || a !== 'left' && a !== 'right' && !continuous(a)) this.pressed.delete(key)
      }
      // The gas held since the finish line, all through the result page, is
      // held on the next road too: a key that is down sends no new press.
      for (const key of this.down) {
        const a = this.config.keyboard[key]
        if (!walked(key, a) && (a === 'left' || a === 'right' || a && continuous(a))) this.pressed.add(key)
      }
      this.walked = false
    } else {
      this.pressed.clear()
      this.driving.clear()
      this.inDrive = false
    }
    this.repeatable.clear()
    this.pad = preserveDrive
      ? {steer:this.pad.steer, throttle:this.pad.throttle, brake:this.pad.brake, clutch:this.pad.clutch}
      : {}
    this.pending = []
    this.clearEdges()
    this.repeat.clear()
  }

  private blur = () => {
    this.cancel()
    this.down.clear()
    this.menuKeys.clear()
    this.menuTaps.clear()
    this.menuPads.clear()
    this.lent.clear()
    this.clear()
    this.ignoreEdges = true
  }

  private keyUp = (e: KeyboardEvent) => {
    this.down.delete(e.code)
    this.menuKeys.delete(e.code)
    this.lent.delete(e.code)
    this.pressed.delete(e.code)
    this.repeatable.delete(e.code)
  }

  private pointerChoice = (e: MouseEvent) => {
    // Controller and keyboard navigation activate buttons with element.click().
    if (e.type === 'click' && e.detail === 0) return
    this.keyboardChoice()
  }

  private keyboardChoice() {
    this.confirmedPad = undefined
    this.device = 'Keyboard'
    this.preferKeyboard = true
  }

  private keyDown = (e: KeyboardEvent) => {
    const key = e.code
    if (e.metaKey || e.altKey || key === 'Tab' || !key || e.isComposing) return
    if (!e.shiftKey && !e.ctrlKey && character(e.key)) typed.set(key, e.key)
    const action = this.config.keyboard[key]
    const camera = this.flying === 'camera' && flightKeys.has(key)
    const nav = this.flying && flightKeys.has(key) ? undefined : keyNav[key]
    const reserved = this.localKeys?.reserved(key)
    if (key === flipKey && !e.repeat && !this.capture && !reserved && this.flipKeyFree) {
      this.device = 'Keyboard'
      this.pending.push({menu:'flip'})
    }
    // Prevent a native button click on Space even after unbinding handbrake.
    if (!action && !nav && !camera && !this.capture && key !== 'Space' && !reserved) return
    e.preventDefault()
    this.down.add(key)
    if (this.capture) {
      if (e.repeat) return
      if (key === 'Escape' || key === 'Backspace') this.cancel()
      else if (this.capture.profile === 'keyboard') {
        if (key === 'Enter' || key === 'NumpadEnter') {
          this.hint = tr('Choose another key. Enter selects items in menus.',
            'Veldu annan takka. Enter er notaður til að velja í valmyndum.')
          return
        }
        const moved = action && action !== this.capture.action ? keyboardAction(action) : ''
        this.unmapKey(this.capture.action)
        this.config.keyboard[key] = this.capture.action
        this.complete(moved)
      }
      return
    }
    if (camera) {
      this.device = 'Keyboard'
      return
    }
    if (nav === 'confirm' && !e.repeat) this.keyboardChoice()
    if (!e.repeat && this.menuNav(key)) {
      this.menuKeys.add(key)
      this.menuTaps.add(key)
      if (this.walked) this.lent.add(key)
    }
    const shared = nav && (direct(action) || edge(action))
    if (e.repeat || this.pressed.has(key)) {
      if (nav && this.repeatable.has(key) && directions.includes(nav)) this.pending.push(shared ? {menu:nav} : nav)
      return
    }
    this.device = 'Keyboard'
    if (action==='throttle') {
      this.throttleKey=key
      // A press is fresh only if all keyboard aliases were up beforehand.
      // The story seat decides whether the physical pedal belongs to it.
      if(this.localKeys?.onThrottle && !this.keyHeld('throttle'))
        this.localKeys.onThrottle(this.pad.throttle??0)
    }
    if (action && !direct(action)) this.driving.clear()
    this.pressed.add(key)
    this.localKeys?.onPress?.(key)
    this.localKeys?.taps.add(key)
    this.repeatable.add(key)
    if (reserved) {
      // Keep normal menu directions and confirmation. A race-only remap
      // of a shared key must not pause or restart the local story.
      if (nav) this.pending.push(nav)
    } else if (shared) {
      this.pending.push({menu:nav, race:direct(action) ? action : undefined})
      if (edge(action)) this.rise(action)
    } else {
      if (nav) this.pending.push(nav)
      if (action && action !== 'left' && action !== 'right') this.rise(action)
    }
  }

  private rise(action: Action, held=this.previous) {
    if (action==='handbrake') this.handbrakeTap=true
    // A short chord may be over before the next simulation tick. Keep the
    // direction of the first press until that tick, including across releases.
    if (action==='item' && !this.edges.item)
      this.itemBack=held.has('itemBack') || this.keyHeld('itemBack')
    if (action==='itemNext') this.itemNext = true
    else if (edge(action)) this.edges[action] = true
    else if (direct(action) || menu(action))
      this.pending.push(action as Nav)
  }

  private sample(): Device[] {
    const devices: Device[] = []
    const nativeJoy: JoyFrame[] = [], browserJoy: JoyFrame[] = []
    const previous = new Map(this.devices.map(d => [d.slot,d]))
    const add = (raw: Joystick, native: boolean, standard: boolean, gamepad?: Gamepad) => {
      const slot = (native ? 'sdl:' : 'web:') + raw.index
      const old = previous.get(slot)
      const key = old?.id === raw.id ? old.key : ''
      devices.push({...raw, slot, key, standard, label:deviceName(raw.id), gamepad, nativeIndex:native?raw.index:undefined})
    }
    const assigned=(key:string)=>Object.values(this.config.wheel).some(m=>m.device===key || m.device.startsWith(key+'#'))
    try {
      for (const stick of this.host.sandur?.getJoysticks() ?? []) {
        // A raw profile's saved button numbers are not SDL gamepad indices.
        const useRaw=stick.raw && assigned('sdl:'+stick.raw.id)
        const unit=useRaw ? {...stick.raw!,index:stick.index,standard:false} : stick
        const frame = {...unit, axes:unit.axes.map(axis), buttons:unit.buttons.map(button)}
        if (stick.joy) nativeJoy.push(stick.horizontal ? webJoy(stick.joy,frame.axes,frame.buttons) : {...frame, joy:stick.joy})
        else add(frame, true, !!unit.standard)
      }
    } catch { /* A disconnected native bridge must not disable keyboard or Web Gamepad. */ }
    let joyPads: Partial<Record<Joy,Gamepad>> | undefined
    const browserIndices = new Set<number>()
    try {
      for (const pad of this.host.navigator.getGamepads()) {
        if (!pad?.connected) continue
        browserIndices.add(pad.index)
        const axes = pad.axes.map(axis), buttons = pad.buttons.map(b => button(b.value || Number(b.pressed)))
        const standard = pad.mapping === 'standard'
        const joy = standard && joyKind(pad.id)
        if (joy) {
          joyPads ??= {}
          joyPads[joy] ??= pad
          browserJoy.push(webJoy(joy,axes,buttons))
        } else {
          // Some wheel adapters present themselves as standard gamepads.
          const output = standard && !wheelAdapter(pad.id)
          add({id:pad.id, index:pad.index, axes, buttons}, false, standard, output ? pad : undefined)
        }
      }
    } catch { /* Some embedded browsers do not expose Gamepad. */ }
    // Keep one complete source for each model. Two otherwise identical
    // controllers can wake in Chromium in either order. Mixing one browser
    // sample with a guessed SDL sibling can give one child both seats.
    if(devices.length) for(const family of ['DualSense','DualShock 4','Switch Pro']) {
      const pads=devices.filter(d=>d.standard && d.label===family && (d.nativeIndex!==undefined || d.gamepad))
      if(!pads.length) continue
      const native=pads.filter(d=>d.nativeIndex!==undefined)
      const browser=pads.filter(d=>d.gamepad)
      const keep=browser.length>native.length ? browser : native
      for(const d of pads) if(!keep.includes(d)) devices.splice(devices.indexOf(d),1)
      // Chromium's copy of a Bluetooth PlayStation pad stops updating once
      // SDL switches it to the enhanced report. When SDL drops away, such a
      // copy would hold its last buttons and sticks, so it reads as at rest
      // until Chromium reports a newer sample.
      const sony=family!=='Switch Pro'
      if(sony && keep===native) {
        for(const b of browser) if(typeof b.gamepad?.timestamp==='number') this.mirrored.set(b.gamepad.index,b.gamepad.timestamp)
      } else if(sony) for(const b of keep) {
        const pad=b.gamepad!, last=this.mirrored.get(pad.index)
        if(last===undefined) continue
        if(pad.timestamp>last) this.mirrored.delete(pad.index)
        else Object.assign(b,{axes:b.axes.map(()=>0),buttons:b.buttons.map(()=>0)})
      }
      if(keep.length!==1) continue
      // A unique mirror keeps its SDL identity as the browser wakes up or
      // drops away again, and the browser pad stays available as a vibration
      // output. SDL's live values drive a PlayStation pad, for the reason
      // above. Chromium's calibrated values drive a Switch Pro Controller.
      const d=keep[0], web=browser[0]
      if(web && d!==web) Object.assign(d,sony ? {gamepad:web.gamepad} : {axes:web.axes,buttons:web.buttons,gamepad:web.gamepad})
      const prior=this.devices.find(p=>p.standard && deviceName(p.id)===family && (
        d.nativeIndex!==undefined && d.nativeIndex===p.nativeIndex ||
        d.gamepad && d.gamepad.index===p.gamepad?.index))
      if(prior) Object.assign(d,{id:prior.id,slot:prior.slot,key:prior.key})
    }
    for(const index of this.mirrored.keys()) if(!browserIndices.has(index)) this.mirrored.delete(index)
    // A raw browser mirror is redundant unless explicitly calibrated by
    // the driver. Leave unrecognized joysticks and pedal sets untouched.
    for(let i=devices.length-1;i>=0;i--) {
      const d=devices[i]
      if(!d.standard && ['DualSense','DualShock 4','Switch Pro'].includes(d.label) &&
        devices.some(other=>other.standard && other.label===d.label)) {
        if(assigned(d.slot.slice(0,4)+d.id)) d.label+=' · USB'
        else devices.splice(i,1)
      }
    }
    this.canSplitJoyCons = false
    if (nativeJoy.length || browserJoy.length) {
      const {selected, canSplit} = selectJoy(nativeJoy,browserJoy,this.config.joyMode)
      this.canSplitJoyCons = canSplit
      if (selected) {
        const id = joyName[selected.joy]
        // An unrecognized raw mirror can otherwise appear under Wheel &
        // pedals with the very same name as the active virtual controller.
        for (let i = devices.length - 1; i >= 0; --i) {
          const d = devices[i], kind = !d.standard && joyKind(d.id)
          if (kind && (kind === selected.joy || kind === 'pair' || selected.joy === 'pair')) devices.splice(i,1)
        }
        const old = this.devices.find(d => d.joy)
        if (old && old.joy !== selected.joy) {
          // The same held physical button may become a different command.
          this.ignoreEdges = true
          if (this.device === old.label) this.device = id
        }
        // Never guess which of two separate pads corresponds to an SDL or
        // composite grip. Only use a directly matching browser endpoint.
        const gamepad = !nativeJoy.length ? joyPads?.[selected.joy] : undefined
        devices.push({...selected, id, label:id, index:-1, key:'joy:' + id, slot:'joy:0', standard:true, gamepad})
      }
    }
    // Reserve surviving units first so an identical hotplugged unit can't steal
    // an existing binding just by appearing earlier in the enumeration.
    const occupied = new Set(devices.map(d => d.key))
    for (const d of devices) {
      const prefix = d.slot.slice(0,4) + d.id
      if (!d.key) {
        d.key = prefix
        for (let i = 2; occupied.has(d.key); i++) d.key = prefix + '#' + i
        occupied.add(d.key)
      }
      d.label += d.key.slice(prefix.length)
    }
    return devices
  }

  // A lost accelerator can also mean Select on Pause. Match the returning
  // pad by its numbered label across SDL and browser providers, then wait
  // for release only on the commands that were down when it disappeared.
  private navigationHeld(d:Device, action:Action) {
    if (stickDirection(d)===action) return true
    const m=this.assignments(d.standard?'controller':'wheel',d)[action]
    return !!m && (!m.device || m.device===d.key) && output(d,m,false)>=.35
  }

  /**
   * Whether this would be driven with something that was pressed to walk a menu and is still held. Gas is meant: whoever
   * chooses Resume with the button that is also the pedal wants to go.
   */
  private carried(d:Device, table:MapSet, action:Action) {
    const lent=this.lentPads.get(d.key), m=table[action]
    // While the menu is open nobody drives, and Controls shows what the hands do.
    if (this.walked || !lent || !m || action==='throttle' || menu(action) || direct(action)) return false
    if (m.axis) {
      const way=m.index<2 && stickDirection(d,lent)
      return !!way && lent.has(way)
    }
    const on=(m:Mapping)=>m.alternate===undefined ? [m.index] : [m.index,m.alternate]
    return [...lent].some(nav=>{const n=table[nav as Action];return !!n && !n.axis && on(n).some(i=>on(m).includes(i))})
  }
  /** Who has come back, and who has let go. */
  private settlePads(before:readonly Device[]) {
    for (const d of before) if (!this.devices.some(p=>p.key===d.key)) { this.away.add(d.label);this.lentPads.delete(d.key) }
    if (!this.away.size && !this.lentPads.size) return
    for (const d of this.devices) {
      const lent=this.lentPads.get(d.key)
      if (lent) {
        const way=stickDirection(d,lent)
        for (const nav of lent) if (nav!==way && !this.navigationHeld(d,nav as Action)) lent.delete(nav)
        if (!lent.size) this.lentPads.delete(d.key)
      }
      if (this.away.has(d.label) && !stickDirection(d,new Set(directions))
        && !commands.some(a=>(menu(a) || direct(a)) && this.navigationHeld(d,a))) this.away.delete(d.label)
    }
  }

  poll() {
    const previousDevices = this.devices
    this.devices = this.sample()
    this.settlePads(previousDevices)
    if (!this.asked) this.walked = false
    this.asked = false
    // Two simultaneous drivers stay assigned even when one is coasting or
    // the other has just pressed a key. Ignore unseated spare controllers.
    const driving=(this.inDrive ? this.localKeys?.drivers : undefined) ?? [...this.driving]
    this.disconnected = driving.some(key=>previousDevices.some(d=>d.key===key) && !this.devices.some(d=>d.key===key))
    if (this.disconnected) {
      if (this.inDrive) for (const d of previousDevices) {
        if (!driving.includes(d.key) || this.devices.some(p=>p.key===d.key)) continue
        const held=new Set([...this.previous].filter(a=>(menu(a)||direct(a)) && this.navigationHeld(d,a)))
        if (held.size) this.reconnect.set(d.label,held)
      }
      this.driving.clear()
    }
    const now = performance.now()
    const next: Partial<Record<Action, number>> = {}
    let confirmation:Device|undefined
    let active = ''
    const merge = (action: Action, value: number, name: string) => {
      if (Math.abs(value) > Math.abs(next[action] ?? 0)) next[action] = value
      if (Math.abs(value) > .12) active = name
    }
    for (const d of this.devices) {
      const blocked=this.reconnect.get(d.label)
      if (blocked) {
        for (const action of blocked) if (!this.navigationHeld(d,action)) blocked.delete(action)
        if (!blocked.size) this.reconnect.delete(d.label)
      }
      const table = d.standard ? this.assignments('controller',d) : this.config.wheel
      for (const action of commands) {
        const m = table[action]
        if (!m || (m.device && m.device !== d.key) || blocked?.has(action) || this.carried(d,table,action)) continue
        const strength = action==='itemNext' ? Math.max(output(d,m,false),switchFlick(d,table)) : output(d,m,action === 'steer')
        if(action==='confirm' && d.standard && strength>=.55 && !confirmation) confirmation=d
        merge(action, strength, d.label)
        if (!this.capture && Math.abs(strength) > .12 && !menu(action) && !direct(action)) {
          // A wheel, shifter and pedal set can occupy independent USB slots.
          if (d.standard || !this.rawDriver) this.driving.clear()
          this.rawDriver = !d.standard
          this.driving.add(d.key)
        }
      }
      this.shoulder(d,table)
      // Half a Joy-Con has nothing but its stick to choose with.
      const direction=this.flying==='camera' || this.flying && !(d.joy && d.joy!=='pair') ? undefined : stickDirection(d)
      if (direction && !blocked?.has(direction)) merge(direction,1,d.label)
      // A camera is flown with sticks a race has no use for. A push takes it over, a stick that rests badly does not.
      if (this.flying==='camera' && d.standard && !wheelAdapter(d.id) && [0,1,2,3].some(i=>Math.abs(d.axes[i]??0)>.3)) active=d.label
    }
    // Polling continues while a chapter loads. A held button must not reclaim
    // the driver's seat between the menu click and seat assignment.
    if (!active || (confirmation && !this.previous.has('confirm'))) this.preferKeyboard = false
    if (active && !this.preferKeyboard) this.device = active
    else if (!this.devices.some(d => d.label === this.device)) this.device = 'Keyboard'
    const held = new Set<Action>()
    for (const action of commands) {
      if ((next[action] ?? 0) < (this.previous.has(action) ? .35 : .55)) {
        this.repeat.delete(action)
        continue
      }
      held.add(action)
    }
    // Resolve every hold first so item and aim can start in the same poll.
    if (!this.capture && !this.ignoreEdges) for (const action of held) {
      if (!this.previous.has(action)) {
        if(action==='confirm')this.confirmedPad=confirmation && {slot:confirmation.slot,key:confirmation.key}
        this.rise(action,held)
        if (directions.includes(action as Nav)) this.repeat.set(action, now + 390)
      } else if (now >= (this.repeat.get(action) ?? Infinity)) {
        this.repeat.set(action, now + 105)
        this.rise(action)
      }
    }
    // The same button can cancel on one pad and be assignable on another.
    // Check a fresh press on its own device before accepting the assignment.
    const capture = this.capture
    const cancel = capture && this.devices.some(d=>{
      const m=this.cancelBinding(capture,d)
      if (!m || m.device && m.device!==d.key || output(d,m,false)<.55) return false
      const old=previousDevices.find(p=>p.key===d.key && p.slot===d.slot)
      return !old || output(old,m,false)<.55
    })
    if (!held.has('handbrake') || this.disconnected) {
      this.padDrifting=false
      this.waitBrakeRelease=false
    }
    this.previous = held
    this.ignoreEdges = false
    this.pad = next
    if (cancel) this.cancel()
    else if (this.capture) this.learn(this.capture, now)
  }

  // Whoever has given the key or the shoulder to something that also works in a menu gets that, and nothing turns over.
  private get flipKeyFree() {
    const own = this.config.keyboard[flipKey]
    return !own || !menu(own) && !direct(own)
  }
  private flips(index: number, table: MapSet) {
    return !commands.some(a => (menu(a) || direct(a)) && table[a] && !table[a].axis && (table[a].index === index || table[a].alternate === index))
  }
  /** What turns the screen over on what is in his hands, or nothing when every way is taken. */
  flipLabel(profile: Profile) {
    if (profile === 'keyboard') return this.flipKeyFree ? keyName(flipKey) : ''
    if (profile === 'wheel') return ''
    const table = this.assignments(profile), index = flipButtons.find(i => this.flips(i,table))
    return index === undefined ? '' : this.placeLabel(index)
  }

  // A shoulder that is down when a menu opens turns nothing over: only a fresh press does.
  private shoulder(d: Device, table: MapSet) {
    if (!d.standard) return
    for (const index of flipButtons) {
      const code = d.key + '#' + index, down = button(d.buttons[index] ?? 0) >= (this.shoulders.has(code) ? .35 : .55)
      if (down && !this.shoulders.has(code) && this.flips(index,table) && !this.ignoreEdges && !this.capture) this.pending.push({menu:'flip'})
      if (down) this.shoulders.add(code)
      else this.shoulders.delete(code)
    }
  }

  actions(racing?: boolean): Nav[] {
    // Resolve dual-use keys at drain time, before dispatch changes screens.
    // A menu key must never leave an unconsumed driving action in the car.
    if (racing === false) this.clearEdges()
    const result: Nav[] = []
    for (const event of this.pending) {
      const nav = typeof event === 'string' ? event : racing === false ? event.menu : event.race
      if (nav && (!racing || nav!=='flip' && !menu(nav))) result.push(nav)
    }
    this.pending.length = 0
    return result
  }

  /** What a key does in a menu: its own meaning there first, then what the player has given it. */
  private menuNav(code: string): Nav|undefined {
    const own = code === 'Space' && this.spaceChooses ? 'confirm' : keyNav[code], action = this.config.keyboard[code]
    if (own) return own
    // The steering keys choose in a menu only where they are also menu keys.
    if (action && action !== 'left' && action !== 'right' && (menu(action) || direct(action))) return action as Nav
  }

  /**
   * Every hand on the menu for itself, after poll(). actions() mixes them into one queue, where the second
   * pad's press is lost while the first one holds the same way. Nobody chooses while a key is being bound.
   */
  hands(): MenuHand[] {
    // What was held when the menu opened is the car's, and what is pressed from now on is the menu's.
    const fresh = this.walked
    this.walked = this.asked = true
    if (!fresh) this.menuPads.clear()
    if (this.capture) {
      this.menuTaps.clear()
      this.menuPads.clear()
      return []
    }
    const side = (keys: Iterable<string>, id: string) => {
      const navs = new Set<Nav>()
      for (const code of keys) {
        const nav = this.menuNav(code)
        if (nav && (code === 'Space' ? 'wasd' : keyNav[code] && directions.includes(nav) ? code.startsWith('Arrow') ? 'arrows' : 'wasd' : 'keys') === id) navs.add(nav)
      }
      return [...navs]
    }
    const hands: MenuHand[] = ['wasd','arrows','keys'].map(id => ({id, name:id, held:side(this.menuKeys,id), taps:side(this.menuTaps,id)}))
    this.menuTaps.clear()
    for (const key of this.menuPads.keys()) if (!this.devices.some(d => d.key === key)) this.menuPads.delete(key)
    for (const d of this.devices) {
      const table = d.standard ? this.assignments('controller',d) : this.config.wheel
      const was = this.menuPads.get(d.key), held = new Set<Nav>()
      for (const action of commands) {
        const m = table[action]
        if (!m || !menu(action) && !direct(action) || m.device && m.device !== d.key) continue
        if (output(d,m,false) >= (was?.has(action as Nav) ? .35 : .55)) held.add(action as Nav)
      }
      const direction = stickDirection(d,was)
      if (direction) held.add(direction)
      if (this.away.has(d.label)) held.clear()
      this.menuPads.set(d.key,held)
      if (fresh) for (const nav of held) if (!was?.has(nav)) this.lentPads.set(d.key,(this.lentPads.get(d.key) ?? new Set()).add(nav))
      hands.push({id:d.key, name:d.label, held:[...held], taps:[], pad:{key:d.key, slot:d.slot}})
    }
    return hands
  }

  private clearEdges() {
    this.handbrakeTap=false
    this.itemNext = false
    this.itemBack = this.edges.item = this.edges.shiftUp = this.edges.shiftDown = this.edges.reset = false
  }

  // A shoulder held through a menu must not initiate a hop on return.
  // Only a slide the car actually saw can continue across a pause.
  beginCircuit(resuming=false) {
    this.handbrakeTap=false
    if (!resuming) this.padDrifting=false
    this.waitBrakeRelease=this.previous.has('handbrake') && !this.padDrifting
    this.lastBrake=this.padDrifting
  }

  circuitDrive(): Drive {
    const tap=this.handbrakeTap
    const drive=this.drive()
    if(this.waitBrakeRelease) drive.handbrake=this.keyHeld('handbrake')
    this.padDrifting=!this.waitBrakeRelease && this.previous.has('handbrake') && !!this.pad.handbrake
    // As in split-screen, a completed tap lives for exactly one tick.
    // Do not extend a slide or carry a press through recovery.
    if(tap && !this.lastBrake && !drive.reset) drive.handbrake=true
    this.lastBrake=drive.handbrake
    return drive
  }

  // Called once per physics tick. A short key tap survives frames without a tick.
  drive(): Drive {
    this.inDrive=true
    this.lastDriveDevice=this.device
    const result = this.live()
    this.clearEdges()
    return result
  }

  live(): Drive {
    let left = false, right = false
    const result:Drive = {
      steer:this.pad.steer ?? 0, throttle:this.pad.throttle ?? 0,
      brake:this.pad.brake ?? 0, clutch:this.pad.clutch ?? 0,
      boost:!!this.pad.boost && this.previous.has('boost'),
      handbrake:!!this.pad.handbrake && this.previous.has('handbrake'),
      ...this.edges,
    }
    if(this.itemBack) result.itemBack=true
    if(this.itemNext) result.itemNext=true
    if(!this.canSwitch()) result.itemAuto=true
    // The host measures the hold on its own simulation clock.
    if(this.drivingHeld('item'))result.itemHold=true
    for (const code of this.pressed) {
      const a = this.config.keyboard[code]
      if (a === 'left') left = true
      if (a === 'right') right = true
      if (a === 'throttle' || a === 'brake' || a === 'clutch') result[a] = 1
      if (a === 'boost' || a === 'handbrake') result[a] = true
    }
    if (left || right) result.steer = Number(right) - Number(left)
    return result
  }

  begin(profile: Profile, action: Action, pad?: Device) {
    // The player may have switched keyboard layouts since the game started.
    if (profile === 'keyboard') this.readLayout()
    this.clear()
    this.capture = {profile, action, pad:profile==='controller'?pad:undefined,
      baseline:this.devices, start:performance.now()}
    this.hint = this.assignmentHint(this.capture)
  }

  private cancelBinding(c:Capture, d:Device) {
    const table=this.assignments(d.standard?'controller':'wheel',d)
    // Cross/B doubles as the brake. Free it for button assignments that
    // can coexist with Back. Options/+ still works if Pause was cleared.
    if (c.profile==='controller' && d.standard && table.back?.index===0 &&
        (this.padProfile(d)==='dualshock' || this.padProfile(d)==='nintendo') &&
        c.action!=='steer' && !conflicting(c.action,'back'))
      return table.pause ?? pauseButton
    return table.back
  }

  get captureCancelLabel() {
    const pad=this.capture?.pad ?? this.controller
    if (this.capture?.profile!=='controller') return this.navLabel('back')
    if (!pad) return ''
    const cancel=this.cancelBinding(this.capture,pad)
    if (cancel===pauseButton) return this.padProfile(pad)==='dualshock' ? 'Options' : '+'
    return this.bindingLabel('controller',cancel===this.assignments('controller',pad).back?'back':'pause',false,pad)
  }

  private assignmentHint({profile,action}: Capture) {
    if (profile === 'keyboard') return tr('Press a key.','Ýttu á takka á lyklaborðinu.')
    if (!this.devices.some(d => d.standard === (profile === 'controller')))
      return profile === 'controller'
        ? tr('Connect a gamepad and press a button to wake it.', 'Tengdu fjarstýringu og ýttu á takka til að virkja hana.')
        : tr('Connect your wheel, pedals or shifter. Keep all controls at rest.',
          'Tengdu stýri, pedala eða gírstöng. Ekki snerta búnaðinn á meðan.')
    if (action === 'steer') return tr('Start centered. Turn fully right, then fully left and back to center.',
      'Byrjaðu í miðju. Beygðu alveg til hægri, svo alveg til vinstri og aftur í miðju.')
    if(action==='itemBack') return tr('Press a button or move a stick, then release.',
      'Ýttu á takka eða hreyfðu pinna og slepptu svo.')
    return continuous(action)
      ? tr('Start at rest. Press all the way down, then release.', 'Slepptu fyrst. Ýttu alveg niður og slepptu svo.')
      : tr('Press a button.', 'Ýttu á takka.')
  }

  cancel() {
    if (!this.capture) return
    this.capture = undefined
    this.hint = tr('Assignment canceled.', 'Hætt við tengingu.')
    this.clear()
  }

  private learn(c: Capture, now: number) {
    if (now - c.start > 30000) { this.cancel(); return }
    if (c.profile === 'keyboard') return
    const steer = c.action === 'steer'
    if (!c.progress) {
      this.hint = this.assignmentHint(c)
      c.baseline = c.baseline.filter(b => this.devices.some(d => d.key === b.key && d.slot === b.slot))
      let largest = .18
      for (const d of this.devices) {
        if (d.standard !== (c.profile === 'controller') || c.pad && d.key!==c.pad.key) continue
        const cancel = this.cancelBinding(c,d)
        const base = c.baseline.find(b => b.key === d.key)
        if (!base) { c.baseline.push(d); continue }
        const tryInput = (axis: boolean, index: number, current: number, rest: number) => {
          const change = current - rest
          if (!Number.isFinite(change) || Math.abs(change) <= largest || (!axis && change < 0)) return
          largest = Math.abs(change)
          const m = mapping(d.standard ? '' : d.key, axis, index)
          m.rest = m.left = rest
          m.full = current
          c.progress = {device:d.key, mapping:m}
        }
        if (continuous(c.action) || c.action==='itemBack') d.axes.forEach((n, i) => tryInput(true, i, n, base.axes[i]))
        if (!steer) d.buttons.forEach((n, i) => {
          if (cancel?.index === i && (!cancel.device || cancel.device === d.key)) return
          // A player can enter assignment and then bind that very same button.
          base.buttons[i] = Math.min(base.buttons[i], n)
          tryInput(false, i, n, base.buttons[i])
        })
      }
    }
    if (!c.progress) return
    const m = c.progress.mapping
    const d = this.devices.find(s => s.key === c.progress!.device)
    const n = d && reading(d,m)
    if (!d || n===undefined) {
      this.cancel()
      this.hint = tr('Device disconnected. Reconnect it to try again.', 'Tækið aftengdist. Tengdu það og reyndu aftur.')
      return
    }
    const sign = Math.sign(m.full - m.rest)
    if ((n - m.full) * sign > 0) m.full = n
    if ((n - m.left) * sign < 0) m.left = n
    const needsLeft = steer && Math.abs(m.left - m.rest) < .18
    this.hint = needsLeft ? tr('Finish turning right, then turn fully left.', 'Beygðu alveg til hægri og síðan alveg til vinstri.') :
      steer ? tr('Return the wheel to center.', c.profile === 'controller' ? 'Færðu pinnann aftur í miðju.' : 'Réttu stýrið af.')
        : tr('Press fully, then release.', 'Ýttu alveg niður og slepptu svo.')
    if (continuous(c.action) || c.action==='itemBack' && m.axis) {
      if (needsLeft || Math.abs(n - m.rest) > .07) return
    } else { m.rest = 0; m.full = 1 }
    const table = this.assignments(c.profile,d)
    const moved: string[] = []
    for (const a of commands) {
      const old = table[a]
      if (old?.device === m.device && old.axis === m.axis && (old.index === m.index || old.alternate === m.index)
        && conflicting(c.action, a)
        && (!m.axis || steer || a === 'steer' || Math.sign(old.full - old.rest) === sign)) {
        if (a !== c.action) moved.push(actionLabel[a])
        if (old.alternate!==undefined) {
          if (old.index===m.index) old.index=old.alternate
          delete old.alternate
        } else delete table[a]
      }
    }
    table[c.action] = m
    this.complete(moved.join(tr(' and ', ' og ')))
  }

  private complete(moved = '') {
    this.capture = undefined
    this.ignoreEdges = true
    this.clear()
    this.hint = moved ? tr('Assigned. Moved this binding from ' + moved + '.', 'Tengt. Áður tengt við „' + moved + '“.')
      : tr('Assigned.', 'Tengt.')
    this.save()
  }

  remove(profile: Profile, action: Action, pad = this.controller) {
    if (profile === 'keyboard') this.unmapKey(action)
    else delete this.assignments(profile,pad)[action]
    this.save()
  }

  private unmapKey(action: Action) {
    for (const [key, a] of Object.entries(this.config.keyboard))
      if (a === action) delete this.config.keyboard[key]
  }

  reset(profile: Profile, pad = this.controller) {
    const key=profile==='controller' ? this.padProfile(pad) : profile
    Object.assign(this.config, {[key]:defaults()[key]})
    this.save()
    // What is held in this moment got its meaning from the old table. The shoreline hears every pad with this layout again when it has let go.
    for (const d of this.devices) if (d.standard && this.padProfile(d)===key) this.away.add(d.label)
    if (key==='nintendo' || key==='dualshock' || key==='solo') {
      // The button that confirmed Restore on a legacy layout now means Back.
      // Sample that hold immediately, before accepting fresh menu presses.
      this.ignoreEdges = true
      this.poll()
    }
  }

  save() {
    try {
      this.host.localStorage.setItem(storageKey, JSON.stringify(this.config))
      this.persisted = true
    } catch { this.persisted = false }
  }
}
