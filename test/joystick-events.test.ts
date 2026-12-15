import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const { openJoysticks } = createRequire(import.meta.url)('../desktop/joysticks.cjs')

type State = { axes: number[], buttons: boolean[] }
type Stick = { type: number, connected: boolean, live: State, joystick: State, gamepad: State }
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
  const of = (h: Handle) => sticks.get(h.id)!
  const sdl: Record<string, (...args: any[]) => unknown> = {
    SDL_Init: () => { calls.push('init'); return true },
    SDL_Quit: () => { calls.push('quit') },
    SDL_GetError: () => '',
    SDL_SetHint: () => true,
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
  return { koffi, sticks, calls }
}

test('SDL queues no input events while manual updates refresh raw wheels and Joy-Cons', () => {
  const { koffi, sticks, calls } = fakeSdl()
  sticks.set(1, stick(0, 1, 2))
  const input = openJoysticks('SDL3', koffi)
  // Nothing drains SDL's queue, so both event families are off before polling.
  assert.deepEqual(calls, ['init', 'joystick events false', 'gamepad events false'])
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
