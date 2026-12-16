'use strict'

// SDL_GamepadType. Limit automatic mappings to these controller families.
// Wheels and separate pedals stay independent raw joysticks.
const padTypes = { 5: 'DualShock 4', 6: 'DualSense', 7: 'Switch Pro' }
const joyTypes = { 8: 'left', 9: 'right', 10: 'pair' }
const gyro = 2 // SDL_SENSOR_GYRO

// SDL_GamepadButton positions in Web Gamepad standard order. Chromium appends
// the touchpad click on PS4/5, Capture on Switch and rails on a wireless grip.
const standardButtons = [0,1,2,3,9,10,-1,-1,4,6,7,8,11,12,13,14,5]
const sonyButtons = [...standardButtons,20]
const proButtons = [...standardButtons,15]
const gripButtons = [...proButtons,17,19,18,16]
const signed = value => value / (value < 0 ? 32768 : 32767)
function mappedFrame(gamepad, axis, button, layout) {
  const axes = [0,1,2,3].map(i => signed(axis(gamepad,i)))
  const buttons = layout.map(i => i === -1 ? 0 : Number(button(gamepad,i)))
  // SDL gamepad triggers are unsigned half-axes, unlike raw joystick axes.
  buttons[6] = Math.max(0, axis(gamepad,4)) / 32767
  buttons[7] = Math.max(0, axis(gamepad,5)) / 32767
  return { axes, buttons }
}

function joyFrame(stick, axis, button) {
  const { gamepad, id, index, joy, rails = joy !== 'pair', horizontal } = stick
  const { axes, buttons } = mappedFrame(gamepad, axis, button, gripButtons)
  if (horizontal) {
    // SDL mini mode exposes SL/SR as the shoulders. The outer shoulder and
    // trigger become paddles. Match Chromium's horizontal input convention.
    buttons[8] = joy === 'left' ? buttons[18] : buttons[21]
    if (joy === 'left') buttons[6] = buttons[19]
    else buttons[7] = buttons[20]
    return { id, index, joy, horizontal, axes:axes.slice(0,2), buttons:buttons.slice(0,17) }
  }
  if (!rails) buttons.length = 18
  return { id, index, joy, axes, buttons }
}

// The second argument exists for tests that substitute the native binding.
function openJoysticks(libraryPath, koffi = require('koffi')) {
  const lib = koffi.load(libraryPath)
  const init = lib.func('bool SDL_Init(uint32_t flags)')
  const quit = lib.func('void SDL_Quit()')
  const error = lib.func('const char *SDL_GetError()')
  const events = lib.func('void SDL_SetJoystickEventsEnabled(bool enabled)')
  const padEvents = lib.func('void SDL_SetGamepadEventsEnabled(bool enabled)')
  const update = lib.func('void SDL_UpdateJoysticks()')
  const updatePads = lib.func('void SDL_UpdateGamepads()')
  const list = lib.func('void *SDL_GetJoysticks(_Out_ int *count)')
  const free = lib.func('void SDL_free(void *memory)')
  const open = lib.func('void *SDL_OpenJoystick(uint32_t id)')
  const close = lib.func('void SDL_CloseJoystick(void *stick)')
  const connected = lib.func('bool SDL_JoystickConnected(void *stick)')
  const name = lib.func('const char *SDL_GetJoystickName(void *stick)')
  const axes = lib.func('int SDL_GetNumJoystickAxes(void *stick)')
  const buttons = lib.func('int SDL_GetNumJoystickButtons(void *stick)')
  const hats = lib.func('int SDL_GetNumJoystickHats(void *stick)')
  const axis = lib.func('int16_t SDL_GetJoystickAxis(void *stick, int index)')
  const button = lib.func('bool SDL_GetJoystickButton(void *stick, int index)')
  const hat = lib.func('uint8_t SDL_GetJoystickHat(void *stick, int index)')
  const hint = lib.func('bool SDL_SetHint(const char *name, const char *value)')
  const type = lib.func('int SDL_GetGamepadTypeForID(uint32_t id)')
  const openPad = lib.func('void *SDL_OpenGamepad(uint32_t id)')
  const closePad = lib.func('void SDL_CloseGamepad(void *gamepad)')
  const padAxis = lib.func('int16_t SDL_GetGamepadAxis(void *gamepad, int index)')
  const padButton = lib.func('bool SDL_GetGamepadButton(void *gamepad, int index)')
  const hasButton = lib.func('bool SDL_GamepadHasButton(void *gamepad, int index)')
  const hasAxis = lib.func('bool SDL_GamepadHasAxis(void *gamepad, int index)')
  const properties = lib.func('uint32_t SDL_GetJoystickProperties(void *stick)')
  const flag = lib.func('bool SDL_GetBooleanProperty(uint32_t properties, const char *name, bool fallback)')
  const rumbleStick = lib.func('bool SDL_RumbleJoystick(void *stick, uint16_t low, uint16_t high, uint32_t ms)')
  const rumblePad = lib.func('bool SDL_RumbleGamepad(void *gamepad, uint16_t low, uint16_t high, uint32_t ms)')
  const rumbleTriggers = lib.func('bool SDL_RumbleGamepadTriggers(void *gamepad, uint16_t left, uint16_t right, uint32_t ms)')
  const hasSensor = lib.func('bool SDL_GamepadHasSensor(void *gamepad, int type)')
  const sensor = lib.func('bool SDL_SetGamepadSensorEnabled(void *gamepad, int type, bool enabled)')

  // Keep the halves independently addressable so the player can override
  // auto-pairing without going through an OS disconnect/reconnect cycle.
  hint('SDL_JOYSTICK_HIDAPI_COMBINE_JOY_CONS', '0')
  hint('SDL_JOYSTICK_HIDAPI_VERTICAL_JOY_CONS', '1')
  // A Bluetooth PlayStation pad keeps its simple report, which Chromium and
  // other apps also read, until the game first rumbles it. SDL's default
  // switches it to the enhanced report on open, and only a power cycle
  // switches it back. See SDL_HINT_JOYSTICK_ENHANCED_REPORTS in SDL_hints.h.
  // The hint is global. discover() moves a Switch Pro Controller to its full
  // report itself.
  hint('SDL_JOYSTICK_ENHANCED_REPORTS', 'auto')
  if (!init(0x2000)) throw new Error(error()) // SDL_INIT_GAMEPAD includes joystick
  // Nothing drains SDL's event queue, so neither API may post to it. The
  // state is read by polling after the manual updates in poll().
  events(false)
  padEvents(false)
  const devices = new Map()
  let nextIndex = 100
  let nextScan = 0
  let stopped = false

  function discover() {
    const count = [0]
    const ids = list(count)
    if (!ids) return
    try {
      for (const id of koffi.decode(ids, 'uint32_t', count[0])) {
        if (devices.has(id)) continue
        const handle = open(id)
        if (!handle) continue // A device may be in use by its vendor's driver.
        const rawName = name(handle) || 'Joystick'
        const kind = type(id)
        const joy = joyTypes[kind]
        const axisCount = axes(handle)
        // A cached SDL mapping can describe axes that the current physical
        // adapter does not have. Full pads need two sticks at a minimum.
        const pad = axisCount >= 4 && !/wheel|steering|shifter|pedal|handbrake/i.test(rawName) && padTypes[kind]
        let gamepad = (joy || pad) && openPad(id)
        // A platform can provide its own mini-gamepad mapping instead of
        // HIDAPI's vertical layout. Keep unrecognized mappings raw.
        const horizontal = gamepad && ((joy === 'left' && !hasButton(gamepad,11)) ||
          (joy === 'right' && !hasAxis(gamepad,2)))
        if ((horizontal && (!hasButton(gamepad,9) || !hasButton(gamepad,10))) ||
            (gamepad && pad && (!hasButton(gamepad,0) || ![0,4,5].every(i => hasAxis(gamepad,i))))) {
          closePad(gamepad)
          gamepad = null
        }
        // On auto, SDL leaves a Bluetooth Switch Pro Controller on its simple
        // report, where each stick's range starts at half travel and grows as
        // it moves (SDL_hidapi_switch.c, GetDefaultInputMode and
        // ApplySimpleStickCalibration). Enabling a sensor is SDL's sign that
        // the game uses the full report (HIDAPI_DriverSwitch_SetJoystickSensorsEnabled).
        // Disabling it again keeps that report without motion data.
        if (gamepad && pad === 'Switch Pro' && hasSensor(gamepad, gyro)) {
          sensor(gamepad, gyro, true)
          sensor(gamepad, gyro, false)
        }
        const paddles = joy === 'left' ? [17,19] : joy === 'right' ? [16,18] : [16,17,18,19]
        const rails = gamepad && joy && paddles.every(i => hasButton(gamepad,i))
        // Reported once the device is open. SDL_PROP_JOYSTICK_CAP_* in SDL_joystick.h.
        const props = properties(handle)
        devices.set(id, {
          handle, index: nextIndex++, id: rawName,
          joy, pad, gamepad, rails, horizontal,
          rumble: !!props && flag(props, 'SDL.joystick.cap.rumble', false),
          triggers: !!props && flag(props, 'SDL.joystick.cap.trigger_rumble', false),
          axes: axisCount, buttons: buttons(handle), hats: hats(handle),
        })
      }
    } finally {
      free(ids)
    }
  }

  return {
    poll(now = performance.now(), rescan = false) {
      if (stopped) return []
      // Raw wheels and pedals need the joystick update. Open mapped gamepads
      // also need SDL's documented gamepad update while their events are off.
      update()
      for (const stick of devices.values()) {
        if (stick.gamepad) {
          updatePads()
          break
        }
      }
      if (rescan || now >= nextScan) {
        discover()
        nextScan = now + 500
      }
      const frames = []
      for (const [id, stick] of devices) {
        const h = stick.handle
        if (!connected(h)) {
          if (stick.gamepad) closePad(stick.gamepad)
          close(h)
          devices.delete(id)
          continue
        }
        if (stick.gamepad && stick.joy) {
          frames.push(joyFrame(stick, padAxis, padButton))
          continue
        }
        const axes = Array.from({ length: stick.axes }, (_, i) => signed(axis(h, i)))
        const buttons = Array.from({ length: stick.buttons }, (_, i) => Number(button(h, i)))
        for (let i = 0; i < stick.hats; ++i) {
          const mask = hat(h, i)
          for (const bit of [1, 2, 4, 8]) buttons.push(Number(!!(mask & bit)))
        }
        const raw = { id: stick.id, axes, buttons }
        const motors = stick.rumble ? { rumble: true } : {}
        if (stick.gamepad) {
          // Keep the old source available to drivers with a calibrated raw
          // binding. The renderer selects exactly one layout per controller.
          const layout = stick.pad === 'Switch Pro' ? proButtons : sonyButtons
          frames.push({ id: stick.pad, index: stick.index, standard: true, raw,
            ...mappedFrame(stick.gamepad, padAxis, padButton, layout), ...motors })
        } else frames.push({ ...raw, index: stick.index, ...motors })
      }
      return frames
    },
    // Strengths run from 0 to 1. The low-frequency motor is the strong one.
    // Trigger motors run only where SDL reports them.
    rumble(index, request = {}) {
      const { low = 0, high = 0, left = 0, right = 0, ms = 0 } = request
      if (stopped) return false
      const stick = [...devices.values()].find(device => device.index === index)
      if (!stick?.rumble || stick.joy) return false
      const level = value => Math.round(Math.min(1, Math.max(0, Number(value) || 0)) * 65535)
      const time = Math.round(Math.min(5000, Math.max(0, Number(ms) || 0)))
      const done = stick.gamepad
        ? rumblePad(stick.gamepad, level(low), level(high), time)
        : rumbleStick(stick.handle, level(low), level(high), time)
      if (stick.gamepad && stick.triggers && ('left' in request || 'right' in request)) {
        rumbleTriggers(stick.gamepad, level(left), level(right), time)
      }
      return done
    },
    // Stops every motor at once. SDL ends a timed pulse only during
    // SDL_UpdateJoysticks, which does not run while the host is idle.
    quiet() {
      if (stopped) return
      for (const stick of devices.values()) {
        if (!stick.rumble || stick.joy) continue
        if (!stick.gamepad) {
          rumbleStick(stick.handle, 0, 0, 0)
          continue
        }
        rumblePad(stick.gamepad, 0, 0, 0)
        if (stick.triggers) rumbleTriggers(stick.gamepad, 0, 0, 0)
      }
    },
    stop() {
      if (stopped) return
      stopped = true
      for (const { handle, gamepad } of devices.values()) {
        if (gamepad) closePad(gamepad)
        close(handle)
      }
      devices.clear()
      quit()
    },
  }
}

module.exports = { openJoysticks, joyFrame }
