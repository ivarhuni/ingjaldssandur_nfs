// Joy-Cons may reach the renderer twice, as SDL gamepads and as Chromium
// Gamepads. Normalize both to upright Switch Pro positions before selecting a
// layout. Read each side from one source so a mirrored pad never fires twice.
export type JoySide = 'left' | 'right'
export type Joy = JoySide | 'pair'
export type JoyMode = 'auto' | JoySide
export interface JoyFrame {
  joy: Joy
  axes: number[]
  buttons: number[]
}
export const joyName: Record<Joy,string> = {left:'Joy-Con L', right:'Joy-Con R', pair:'Joy-Con Grip'}
export const joyButtons = {
  left:['Bottom','Right','Left','Top','L','ZL','SL','SR','Stick click','−'],
  right:['A','X','B','Y','R','ZR','SL','SR','Stick click','+'],
}
export const gripExtras = ['Home','Capture','L SL','L SR','R SL','R SR']

export function joyKind(name: string): Joy | undefined {
  // Chromium, Firefox and Windows HID names format the same VID/PID
  // differently. The second generation reverses the left and right suffix.
  const pid = /(?:\b|_)(?:0x)?0?57e\b.*?(?:\b|_)(?:0x)?(200[6789e]|206[6789])\b/i.exec(name)?.[1]
  if (pid === '2009' || pid === '2069') return // Pro
  if (pid === '2006' || pid === '2067') return 'left'
  if (pid === '2007' || pid === '2066') return 'right'
  if (pid) return 'pair'
  if (!/\bjoy[ ‐‑–-]?cons?\b/i.test(name)) return
  const left = /\bl(eft)?\b/i.test(name), right = /\br(ight)?\b/i.test(name)
  if ((left && right) || /pair|grip|dual|combined|composite/i.test(name)) return 'pair'
  if (left) return 'left'
  if (right) return 'right'
}

// Chromium already rotates a lone standard Joy-Con horizontally. SDL's
// vertical HIDAPI mapping, by contrast, enters the selector upright.
export function webJoy(joy: Joy, axes: number[], b: number[]): JoyFrame {
  if (joy === 'pair') return {joy, axes, buttons:b}
  const x = axes[0] ?? 0, y = axes[1] ?? 0
  const buttons = new Array<number>(22).fill(0)
  const layout = joy === 'left'
    ? [14,13,12,15,18,19,6,-1,4,8,10]
    : [1,3,0,2,20,21,-1,7,5,9,11]
  layout.forEach((target, i) => { if (target >= 0) buttons[target] = b[i] ?? 0 })
  buttons[joy === 'left' ? 17 : 16] = b[16] ?? 0
  return {joy, axes:joy === 'left' ? [-y,x,0,0] : [0,0,y,-x], buttons}
}

function sideways(frame: JoyFrame, joy: JoySide): JoyFrame {
  const {axes:a, buttons:b} = frame
  const left = joy === 'left'
  // Virtual triggers = SL and SR. Use the outer shoulder and trigger for
  // shifting, stick click for camera, and the one available −/+ for pause.
  return {joy, axes:left ? [a[1],-a[0]] : [-a[3],a[2]],
    buttons:(left ? [14,13,12,15,4,6,18,19,10,8] : [1,3,0,2,5,7,20,21,11,9]).map(i => b[i] ?? 0)}
}

function grip(frames: JoyFrame[]): JoyFrame | undefined {
  const pair = frames.find(f => f.joy === 'pair')
  if (pair) return pair
  const l = frames.find(f => f.joy === 'left'), r = frames.find(f => f.joy === 'right')
  if (!l || !r) return
  const a = l.buttons, b = r.buttons
  const buttons = [b[0],b[1],b[2],b[3],a[4],b[5],a[6],b[7],a[8],b[9],a[10],b[11],
    a[12],a[13],a[14],a[15],b[16],a[17]]
  if (a.length >= 22 && b.length >= 22) buttons.push(a[18],a[19],b[20],b[21])
  return {joy:'pair', axes:[l.axes[0],l.axes[1],r.axes[2],r.axes[3]], buttons}
}

export function selectJoy(native: JoyFrame[], web: JoyFrame[], mode: JoyMode) {
  const nativeGrip = grip(native), webGrip = grip(web)
  // A different API can occasionally expose each half. Only combine
  // complementary sides when neither source has a complete grip.
  const pair = nativeGrip ?? webGrip ?? (native.length && web.length ? grip([...native,...web]) : undefined)
  // An OS-combined grip can drive as a single only if its rail buttons are
  // exposed. Some drivers/USB grips expose just the standard Pro controls.
  const rails = (f: JoyFrame) => f.buttons.length >= 22
  const splittable = [pair,webGrip].find(f => f && rails(f))
  const preferred = mode === 'auto' ? undefined :
    native.find(f => f.joy === mode && rails(f)) ?? splittable ?? web.find(f => f.joy === mode)
  // A vertical driver missing SL/SR cannot provide the sideways pedals.
  const single = native.find(rails) ?? web[0] ?? native[0]
  const selected = preferred && mode !== 'auto' ? sideways(preferred,mode) :
    pair ?? (single && single.joy !== 'pair' ? sideways(single,single.joy) : undefined)
  return {selected, canSplit:!!splittable}
}
