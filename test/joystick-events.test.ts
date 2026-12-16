import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const { openJoysticks } = createRequire(import.meta.url)('../desktop/joysticks.cjs')

type State = { axes: number[], buttons: boolean[] }
type Stick = { type: number, connected: boolean, live: State, joystick: State, gamepad: State, rumble?: boolean, triggers?: boolean, gyro?: boolean }
type Handle = { id: number }
type Frame = { id: string, index: number, joy?: string, axes: number[], buttons: number[] }

const copy = (state: State): State => ({ axes: [...state.axes], buttons: [...state.buttons] })
function stick(type: number, axes: number, buttons: number): Stick {
  const live = { axes: new Array<number>(axes).fill(0), buttons: new Array<boolean>(buttons).fill(false) }
  return { type, connected: true, live, joystick: copy(live), gamepad: copy(live) }
}

// Models SDL's documented contract once events are disabled. Joystick state
// changes only in SDL_UpdateJoysticks and gamepad state only in
// SDL_UpdateGamepads. See https://wiki.libsdl.org/SDL3/SDL_SetGamepadEventsEnabled
function fakeSdl() {
  const sticks = new Map<number, Stick>()
  const calls: string[] = []
  const hints: string[] = []
  const motors: string[] = []
  const sensors: string[] = []
  const of = (h: Handle) => sticks.get(h.id)!
  const sdl: Record<string, (...args: any[]) => unknown> = {
    SDL_Init: () => { calls.push('init'); return true },
    SDL_Quit: () => { calls.push('quit') },
    SDL_GetError: () => '',
    SDL_SetHint: (name: string, value: string) => { hints.push(`${name}=${value}`); calls.push('hint ' + name); return true },
    SDL_SetJoystickEventsEnabled: (on: boolean) => { calls.push(`joystick events ${on}`) },
    SDL_SetGamepadEventsEnabled: (on: boolean) => { calls.push(`gamepad events ${on}`) },
    SDL_UpdateJoysticks: () => {
      calls.push('update joysticks')
      for (const s of sticks.values()) s.joystick = copy(s.live)
    },
    SDL_UpdateGamepads: () => {
      calls.push('update gamepads')
      for (const s of sticks.values()) s.gamepad = copy(s.live)
    },
    SDL_GetJoysticks: (count: number[]) => {
      const ids = [...sticks].filter(([, s]) => s.connected).map(([id]) => id)
      count[0] = ids.length
      return ids
    },
    SDL_free: () => {},
    SDL_OpenJoystick: (id: number): Handle => ({ id }),
    SDL_CloseJoystick: () => {},
    SDL_JoystickConnected: (h: Handle) => of(h).connected,
    SDL_GetJoystickName: (h: Handle) => `Stick ${h.id}`,
    SDL_GetNumJoystickAxes: (h: Handle) => of(h).live.axes.length,
    SDL_GetNumJoystickButtons: (h: Handle) => of(h).live.buttons.length,
    SDL_GetNumJoystickHats: () => 0,
    SDL_GetJoystickAxis: (h: Handle, i: number) => of(h).joystick.axes[i],
    SDL_GetJoystickButton: (h: Handle, i: number) => of(h).joystick.buttons[i],
    SDL_GetJoystickHat: () => 0,
    SDL_GetGamepadTypeForID: (id: number) => sticks.get(id)!.type,
    SDL_OpenGamepad: (id: number): Handle => ({ id }),
    SDL_CloseGamepad: () => {},
    SDL_GetGamepadAxis: (h: Handle, i: number) => of(h).gamepad.axes[i],
    SDL_GetGamepadButton: (h: Handle, i: number) => of(h).gamepad.buttons[i],
    SDL_GamepadHasButton: () => true,
    SDL_GamepadHasAxis: () => true,
    SDL_GetJoystickProperties: (h: Handle) => h.id,
    SDL_GetBooleanProperty: (props: number, name: string, fallback: boolean) =>
      name === 'SDL.joystick.cap.rumble' ? !!sticks.get(props)!.rumble
        : name === 'SDL.joystick.cap.trigger_rumble' ? !!sticks.get(props)!.triggers : fallback,
    SDL_RumbleJoystick: (h: Handle, low: number, high: number, ms: number) => { motors.push(`stick ${h.id} ${low} ${high} ${ms}`); return true },
    SDL_RumbleGamepad: (h: Handle, low: number, high: number, ms: number) => { motors.push(`pad ${h.id} ${low} ${high} ${ms}`); return true },
    SDL_RumbleGamepadTriggers: (h: Handle, left: number, right: number, ms: number) => { motors.push(`triggers ${h.id} ${left} ${right} ${ms}`); return true },
    SDL_GamepadHasSensor: (h: Handle, type: number) => type === 2 && !!of(h).gyro,
    SDL_SetGamepadSensorEnabled: (h: Handle, type: number, on: boolean) => { sensors.push(`sensor ${h.id} ${type} ${on}`); return true },
  }
  const koffi = {
    load: () => ({
      func(signature: string) {
        const name = /(SDL_\w+)\(/.exec(signature)![1]
        assert.ok(sdl[name], `unexpected ${name}`)
        return sdl[name]
      },
    }),
    decode: (ids: number[], _type: string, count: number) => ids.slice(0, count),
  }
  return { koffi, sticks, calls, hints, motors, sensors }
}

test('SDL queues no input events while manual updates refresh raw wheels and Joy-Cons', () => {
  const { koffi, sticks, calls } = fakeSdl()
  sticks.set(1, stick(0, 1, 2))
  const input = openJoysticks('SDL3', koffi)
  // Nothing drains SDL's queue, so both event families are off before polling.
  assert.deepEqual(calls.filter(call => !call.startsWith('hint ')), ['init', 'joystick events false', 'gamepad events false'])
  const poll = (ms: number): Frame[] => {
    calls.length = 0
    return input.poll(ms)
  }

  poll(0)
  const wheel = sticks.get(1)!
  wheel.live.axes[0] = -32768
  wheel.live.buttons[1] = true
  const [steering] = poll(10)
  // A rig with only raw wheels keeps the raw joystick update path.
  assert.deepEqual(calls, ['update joysticks'])
  assert.equal(steering.joy, undefined)
  assert.deepEqual(steering.axes, [-1])
  assert.deepEqual(steering.buttons, [0, 1])

  sticks.set(2, stick(8, 6, 20)) // SDL_GAMEPAD_TYPE_NINTENDO_SWITCH_JOYCON_LEFT
  poll(500)
  const joy = sticks.get(2)!
  joy.live.axes[0] = 16384
  joy.live.buttons[0] = true
  wheel.live.axes[0] = 32767
  const frames = poll(510)
  assert.deepEqual(calls, ['update joysticks', 'update gamepads'])
  const left = frames.find(f => f.joy === 'left')!
  assert.equal(left.axes[0], 16384 / 32767)
  assert.equal(left.buttons[0], 1)
  assert.deepEqual(frames.find(f => !f.joy)!.axes, [1])

  joy.connected = false
  assert.equal(poll(520).some(f => f.joy), false)
  assert.deepEqual(poll(530).map(f => f.axes), [[1]])
  assert.deepEqual(calls, ['update joysticks'])

  input.stop()
  assert.equal(calls.at(-1), 'quit')
  assert.deepEqual(input.poll(1000), [])
})

test('a Bluetooth PlayStation pad keeps its simple report until the game first rumbles it', () => {
  const { koffi, calls, hints } = fakeSdl()
  openJoysticks('SDL3', koffi)
  assert.ok(hints.includes('SDL_JOYSTICK_ENHANCED_REPORTS=auto'))
  // Hints read while SDL opens a device must already be set at init.
  assert.ok(calls.indexOf('hint SDL_JOYSTICK_ENHANCED_REPORTS') < calls.indexOf('init'))
})

test('SDL motors run only on pads that report rumble, scaled, clamped and routed by kind', () => {
  const { koffi, sticks, motors } = fakeSdl()
  sticks.set(1, { ...stick(6, 6, 21), rumble: true, triggers: false }) // DualSense
  sticks.set(2, { ...stick(0, 2, 4), rumble: true }) // a raw wheel that rumbles
  sticks.set(3, stick(0, 2, 4)) // pedals
  sticks.set(4, { ...stick(8, 6, 20), rumble: true }) // left Joy-Con
  sticks.set(5, { ...stick(5, 6, 21), rumble: true, triggers: true }) // DualShock 4 with trigger motors, for routing only
  const input = openJoysticks('SDL3', koffi)
  const frames = input.poll(0) as (Frame & { rumble?: boolean })[]
  const byIndex = new Map(frames.map(frame => [frame.index, frame]))
  assert.deepEqual(frames.filter(frame => frame.rumble).map(frame => frame.index), [100, 101, 104])
  assert.equal(byIndex.get(102)!.rumble, undefined)

  assert.equal(input.rumble(100, { low: .5, high: 2, ms: 94.4 }), true)
  assert.equal(input.rumble(101, { low: -1, high: Number.NaN, ms: 9000 }), true)
  assert.equal(input.rumble(102, { low: 1, high: 1, ms: 50 }), false)
  assert.equal(input.rumble(103, { low: 1, high: 1, ms: 50 }), false)
  assert.equal(input.rumble(104, { low: 1, high: 0, ms: 50, left: .25, right: 1 }), true)
  assert.equal(input.rumble(104, { low: 0, high: 0, ms: 0 }), true)
  assert.equal(input.rumble(999, { low: 1, high: 1, ms: 50 }), false)
  assert.deepEqual(motors, [
    'pad 1 32768 65535 94', 'stick 2 0 0 5000',
    'pad 5 65535 0 50', 'triggers 5 16384 65535 50', 'pad 5 0 0 0',
  ])

  // Focus loss stops every motor, triggers included, but never a Joy-Con's.
  motors.length = 0
  input.quiet()
  assert.deepEqual(motors, ['pad 1 0 0 0', 'stick 2 0 0 0', 'pad 5 0 0 0', 'triggers 5 0 0 0'])
  input.stop()
  assert.equal(input.rumble(100, { low: 1, high: 1, ms: 50 }), false)
  input.quiet()
  assert.equal(motors.length, 4)
})

test('a Switch Pro Controller is moved to its full report once, without motion data', () => {
  const { koffi, sticks, sensors } = fakeSdl()
  sticks.set(1, { ...stick(7, 6, 21), gyro: true }) // SDL_GAMEPAD_TYPE_NINTENDO_SWITCH_PRO
  sticks.set(2, { ...stick(6, 6, 21), gyro: true }) // DualSense, left on auto
  sticks.set(3, stick(7, 6, 21)) // a compatible pad without motion sensors
  const input = openJoysticks('SDL3', koffi)
  input.poll(0)
  input.poll(1000)
  assert.deepEqual(sensors, ['sensor 1 2 true', 'sensor 1 2 false'])
  input.stop()
})
