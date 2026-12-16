import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import { Inputs } from '../src/input'
import { joyKind, selectJoy, webJoy, type JoyFrame } from '../src/joycon'

const require = createRequire(import.meta.url)
const { openJoysticks, joyFrame } = require('../desktop/joysticks.cjs')
const library = join(import.meta.dirname, '../node_modules/.cache/sandur', process.platform,
  process.platform === 'win32' ? 'SDL3.dll' : 'libSDL3.dylib')

type Raw = { id:string, axes:number[], buttons:number[] }
type Frame = Raw & { index:number, standard?:boolean, raw?:Raw, joy?:string }

test('SDL maps PS4, PS5 and Switch Pro through hotplug with analog triggers and raw calibration intact', {
  skip: existsSync(library) ? false : 'Prepare SDL with node scripts/package-desktop.mjs --prepare',
}, t => {
  const input = openJoysticks(library)
  t.after(() => input.stop())
  const sdl = require('koffi').load(library)
  const attach = sdl.func('uint32_t SDL_AttachVirtualJoystick(void *desc)')
  const detach = sdl.func('bool SDL_DetachVirtualJoystick(uint32_t id)')
  const get = sdl.func('void *SDL_GetJoystickFromID(uint32_t id)')
  const axis = sdl.func('bool SDL_SetJoystickVirtualAxis(void *stick, int axis, int16_t value)')
  const button = sdl.func('bool SDL_SetJoystickVirtualButton(void *stick, int button, bool value)')
  const poll = (rescan = false): Frame[] => input.poll(0, rescan)

  const existing = new Set(poll().map(frame => frame.index))
  const virtual = (rescan = false) => poll(rescan).filter(frame => !existing.has(frame.index))
  const driver = new Inputs(Object.assign(new EventTarget(),{
    sandur:{getJoysticks:()=>virtual()}, navigator:{getGamepads:()=>[]},
  }) as unknown as Window)
  function connect(vendor:number, product:number, axes=6) {
    // SDL_VirtualJoystickDesc, SDL 3.4 on macOS arm64 and Windows x64.
    const desc = Buffer.alloc(136)
    desc.writeUInt32LE(desc.length)
    desc.writeUInt16LE(1,4) // SDL_JOYSTICK_TYPE_GAMEPAD
    desc.writeUInt16LE(vendor,8)
    desc.writeUInt16LE(product,10)
    desc.writeUInt16LE(axes,12)
    desc.writeUInt16LE(21,14)
    const id = attach(desc)
    assert.ok(id)
    return id
  }
  let lastIndex = -1
  for (const [vendor, product, name] of [
    [0x054c,0x05c4,'DualShock 4'], [0x054c,0x09cc,'DualShock 4'], [0x054c,0x0ba0,'DualShock 4'],
    [0x054c,0x0ce6,'DualSense'], [0x054c,0x0df2,'DualSense'],
    [0x057e,0x2009,'Switch Pro'], [0x057e,0x2069,'Switch Pro'],
  ] as const) {
    const id = connect(vendor,product)
    const [ready] = virtual(true) // Focus returned before the next 500 ms scan.
    assert.equal(ready.id,name)
    assert.equal(ready.standard,true)
    assert.ok(ready.index > lastIndex)
    lastIndex = ready.index
    const handle = get(id)
    assert.ok(handle)
    assert.deepEqual(virtual()[0].buttons.slice(6,8),[0,0])
    for (const [i,value] of [-32768,32767,-16384,16384,0,32767].entries()) assert.ok(axis(handle,i,value))
    const [active] = virtual()
    assert.deepEqual(active.axes,[-1,1,-.5,16384/32767])
    assert.ok(Math.abs(active.buttons[6] - .5) < .0001)
    assert.equal(active.buttons[7],1)
    assert.equal(active.raw?.id,'Virtual Controller')
    assert.deepEqual(active.raw?.axes.slice(4),[0,1])
    driver.poll()
    assert.equal(driver.device,name)
    assert.equal(driver.live().steer,-1)
    if (name === 'Switch Pro' || name === 'DualShock 4') {
      assert.equal(driver.live().handbrake,true)
      assert.equal(driver.live().throttle,0)
      assert.equal(driver.live().brake,0)
      assert.ok(button(handle,1,true))
      assert.ok(button(handle,0,true))
      driver.poll()
      assert.equal(driver.live().throttle,1)
      assert.equal(driver.live().brake,1)
      assert.ok(button(handle,1,false))
      assert.ok(button(handle,0,false))
    } else {
      assert.equal(driver.live().throttle,1)
      assert.ok(Math.abs(driver.live().brake - .5) < .0001)
    }
    assert.ok(axis(handle,4,-32768))
    assert.ok(axis(handle,5,-32768))

    const captureOrTouchpad = name === 'Switch Pro' ? 15 : 20
    for (const [i,key] of [0,1,2,3,9,10,-1,-1,4,6,7,8,11,12,13,14,5,captureOrTouchpad].entries()) {
      if (key < 0) continue
      assert.ok(button(handle,key,true))
      const [held] = virtual()
      assert.deepEqual(held.buttons,Array.from({length:18},(_,j)=>Number(j===i)))
      assert.equal(held.raw?.buttons[key],1)
      assert.ok(button(handle,key,false))
    }
    assert.ok(detach(id))
    assert.deepEqual(virtual(),[])
    driver.poll()
    assert.equal(driver.wasDisconnected,true)
    assert.equal(driver.live().throttle,0)
  }
  // A misleading PS4 ID on a device with no trigger axes must remain raw.
  const incomplete = connect(0x054c,0x05c4,2)
  const [raw] = virtual(true)
  assert.equal(raw.standard,undefined)
  assert.equal(raw.axes.length,2)
  assert.ok(detach(incomplete))

  // SDL provides gamepad positions for both halves. Join, split and hot
  // unplug using the same bridge and polling path as the desktop renderer.
  const left = connect(0x057e,0x2006)
  const right = connect(0x057e,0x2007)
  assert.deepEqual(virtual(true).map(f=>f.joy),['left','right'])
  assert.ok(axis(get(left),0,32767))
  assert.ok(axis(get(right),5,32767))
  assert.ok(button(get(left),19,true)) // left SR
  assert.ok(button(get(right),18,true)) // right SL
  assert.ok(button(get(left),12,true)) // down, or right when sideways
  assert.ok(button(get(right),1,true)) // A, or bottom when sideways
  driver.poll()
  assert.equal(driver.device,'Joy-Con Grip')
  assert.equal(driver.live().steer,1)
  assert.equal(driver.live().throttle,1)
  assert.equal(driver.live().handbrake,true)
  driver.cycleJoyCon()
  assert.equal(driver.device,'Joy-Con L')
  assert.equal(driver.live().throttle,1)
  assert.equal(driver.live().handbrake,true)
  driver.cycleJoyCon()
  assert.equal(driver.device,'Joy-Con R')
  assert.equal(driver.live().brake,1)
  assert.equal(driver.live().throttle,0)
  assert.equal(driver.drive().item,false,'switching layout must not fire a held SL')
  assert.ok(button(get(right),18,false))
  driver.poll()
  assert.ok(button(get(right),18,true))
  driver.poll()
  assert.equal(driver.drive().item,true)
  driver.cycleJoyCon()
  assert.ok(detach(right))
  driver.poll()
  assert.equal(driver.wasDisconnected,true)
  assert.equal(driver.device,'Joy-Con L')
  assert.ok(detach(left))
  assert.deepEqual(virtual(),[])
})

test('SDL reports and drives the motors of a pad that has them', {
  skip: existsSync(library) ? false : 'Prepare SDL with node scripts/package-desktop.mjs --prepare',
}, t => {
  const koffi = require('koffi')
  const input = openJoysticks(library)
  t.after(() => input.stop())
  const sdl = koffi.load(library)
  const attach = sdl.func('uint32_t SDL_AttachVirtualJoystick(void *desc)')
  const detach = sdl.func('bool SDL_DetachVirtualJoystick(uint32_t id)')
  const before = new Set(input.poll(0, true).map((frame: Frame) => frame.index))
  const calls: number[][] = []
  const rumble = koffi.register((_user: unknown, low: number, high: number) => { calls.push([low, high]); return true },
    koffi.pointer(koffi.proto('bool SandurRumble(void *userdata, uint16_t low, uint16_t high)')))
  t.after(() => koffi.unregister(rumble))
  const attachPad = (withMotor: boolean) => {
    // SDL_VirtualJoystickDesc, SDL 3.4 on 64-bit: Rumble at byte 88.
    const desc = Buffer.alloc(136)
    desc.writeUInt32LE(desc.length)
    desc.writeUInt16LE(1,4) // SDL_JOYSTICK_TYPE_GAMEPAD
    desc.writeUInt16LE(0x054c,8)
    desc.writeUInt16LE(0x0ce6,10)
    desc.writeUInt16LE(6,12)
    desc.writeUInt16LE(21,14)
    if (withMotor) desc.writeBigUInt64LE(BigInt(koffi.address(rumble)),88)
    const id = attach(desc)
    assert.ok(id)
    return id
  }
  const quiet = attachPad(false)
  const [plain] = input.poll(0, true).filter((frame: Frame) => !before.has(frame.index)) as (Frame & {rumble?:boolean})[]
  assert.equal(plain.rumble, undefined)
  assert.equal(input.rumble(plain.index, { low: 1, high: 1, ms: 50 }), false)
  assert.ok(detach(quiet))
  input.poll(0, true)

  const motor = attachPad(true)
  const [pad] = input.poll(0, true).filter((frame: Frame) => !before.has(frame.index)) as (Frame & {rumble?:boolean})[]
  assert.equal(pad.id, 'DualSense')
  assert.equal(pad.rumble, true)
  assert.equal(input.rumble(pad.index, { low: .5, high: .25, ms: 100 }), true)
  assert.deepEqual(calls, [[32768, 16384]])
  assert.equal(input.rumble(pad.index, { low: 0, high: 0, ms: 0 }), true)
  assert.deepEqual(calls.at(-1), [0, 0])
  // A long pulse stops at once when the game loses focus.
  assert.equal(input.rumble(pad.index, { low: 1, high: 1, ms: 5000 }), true)
  assert.deepEqual(calls.at(-1), [65535, 65535])
  input.quiet()
  assert.deepEqual(calls.at(-1), [0, 0])
  assert.ok(detach(motor))
})

test('SDL moves a Switch Pro Controller with motion sensors to its full report, and leaves a DualSense alone', {
  skip: existsSync(library) ? false : 'Prepare SDL with node scripts/package-desktop.mjs --prepare',
}, t => {
  const koffi = require('koffi')
  const input = openJoysticks(library)
  t.after(() => input.stop())
  const sdl = koffi.load(library)
  const attach = sdl.func('uint32_t SDL_AttachVirtualJoystick(void *desc)')
  const detach = sdl.func('bool SDL_DetachVirtualJoystick(uint32_t id)')
  const before = new Set(input.poll(0, true).map((frame: Frame) => frame.index))
  const calls: [number, boolean][] = []
  const sensors = koffi.register((user: unknown, enabled: boolean) => { calls.push([Number(koffi.address(user)), enabled]); return true },
    koffi.pointer(koffi.proto('bool SandurSensors(void *userdata, bool enabled)')))
  t.after(() => koffi.unregister(sensors))
  // SDL_VirtualJoystickSensorDesc: one gyroscope at 200 Hz.
  const gyro = koffi.alloc('uint8_t', 8)
  t.after(() => koffi.free(gyro))
  koffi.encode(gyro, 0, 'int', 2) // SDL_SENSOR_GYRO
  koffi.encode(gyro, 4, 'float', 200)
  const attachPad = (vendor: number, product: number, user: number) => {
    // SDL_VirtualJoystickDesc, SDL 3.4 on 64-bit: nsensors at byte 22, sensors
    // at 56, userdata at 64 and SetSensorsEnabled at 120.
    const desc = Buffer.alloc(136)
    desc.writeUInt32LE(desc.length)
    desc.writeUInt16LE(1,4) // SDL_JOYSTICK_TYPE_GAMEPAD
    desc.writeUInt16LE(vendor,8)
    desc.writeUInt16LE(product,10)
    desc.writeUInt16LE(6,12)
    desc.writeUInt16LE(21,14)
    desc.writeUInt16LE(1,22)
    desc.writeBigUInt64LE(koffi.address(gyro),56)
    desc.writeBigUInt64LE(BigInt(user),64)
    desc.writeBigUInt64LE(BigInt(koffi.address(sensors)),120)
    const id = attach(desc)
    assert.ok(id)
    return id
  }
  const pro = attachPad(0x057e, 0x2009, 1)
  const sense = attachPad(0x054c, 0x0ce6, 2)
  const pads = input.poll(0, true).filter((frame: Frame) => !before.has(frame.index))
  assert.deepEqual(pads.map((frame: Frame) => frame.id).sort(), ['DualSense', 'Switch Pro'])
  assert.deepEqual(calls, [[1, true], [1, false]])
  input.poll(1000, true)
  assert.equal(calls.length, 2)
  assert.ok(detach(pro))
  assert.ok(detach(sense))
})

test('Joy-Con IDs distinguish both generations, Windows HID paths and named pairs', () => {
  assert.equal(joyKind('HID\\VID_057E&PID_2006&REV_0001'),'left')
  assert.equal(joyKind('0x057e:0x2007'),'right')
  assert.equal(joyKind('Joy‑Con (R) + Joy‑Con (L)'),'pair')
  assert.equal(joyKind('Joy-Con (L) and Joy-Con (R)'),'pair')
  assert.equal(joyKind('57e-2067'),'left')
  assert.equal(joyKind('057e-2066'),'right')
  assert.equal(joyKind('057e-2068'),'pair')
  assert.equal(joyKind('057e-2069'),undefined)
  assert.equal(joyKind('1057e-2007'),undefined)
})

test('a standard browser single supplies missing rail controls without duplicating native presses', () => {
  const left:JoyFrame = joyFrame({joy:'left',rails:false},()=>0,(_:unknown,i:number)=>i===13)
  const right:JoyFrame = joyFrame({joy:'right',rails:false},()=>0,()=>false)
  const web = webJoy('left',[.25,.5],[0,0,0,0,0,1])
  const { selected } = selectJoy([left],[web],'auto')
  assert.deepEqual(selected?.axes,[.25,.5])
  assert.equal(selected?.buttons[7],1)
  assert.equal(selected?.buttons[0],0)
  const grip = selectJoy([left,right],[],'auto')
  assert.equal(grip.selected?.joy,'pair')
  assert.equal(grip.canSplit,false)
  assert.equal(grip.selected?.buttons[14],1)
})

test('complementary mapped halves can form a grip when each driver sees only one side', () => {
  const left = webJoy('left',[0,-1],[0,0,0,0,0,1])
  const right = webJoy('right',[0,0],[0,0,1,0,0,0,0,1])
  const grip = selectJoy([left],[right],'auto')
  assert.equal(grip.selected?.joy,'pair')
  assert.equal(grip.selected?.axes[0],1)
  assert.equal(grip.selected?.buttons[7],1)
  assert.equal(grip.canSplit,true)
  assert.equal(selectJoy([left],[right],'left').selected?.buttons[7],1)
  assert.equal(selectJoy([left],[right],'right').selected?.buttons[7],0)
})
