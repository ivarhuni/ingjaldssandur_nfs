# Menu

The front end is being rebuilt from the menu design decision of 18 December
2026 (flow's motion, showroom's hero cards, childfirst's five rows, the painted
CX-30 that drives in). This file records what has shipped.

## Step 0: the shell

- One painted world sits behind every menu screen in `#world`, built once at
  boot (`src/menu-world.ts`). `src/main.ts` reaches it only through
  `mountWorld`, `worldView`, `isDoor` and the `MenuWorld` methods. The view of each
  screen is on `body[data-world]`; `body[data-arrival]` is `playing` while
  the title car drives in and `done` after.
- `#world` sits between the 3D canvas and the HUD layer `#telemetry`, so
  `#telemetry` stays next to `#ui` for the field HUDs'
  `#telemetry:has(...)+#ui` rules. While the car stands on its mark the
  world sets `--car-x`, `--car-y`, `--car-w` and `--car-h` on the
  document element; off home (any view but `sharp`) every rig loop is parked
  and its one-shot animations end.
- Every menu cue is a recipe in `src/menu-sound.ts`, played through
  `Soundtrack.cue`. `hush()` drops the cues that have not started.
- Motion runs under automation too. The drive-in plays once per window session
  (`sessionStorage['sandur.arrived']`); `?arrival=1` forces it. A check that
  acts on home seeds `sandur.arrived`; one that cannot seed before the first
  paint (the packaged app) waits for `body[data-arrival="done"]`.

## Lane A: shell and home

- Home is the Cup card and the Saga card, then five rows: Hraðkeppni, Frjáls
  akstur, Hlaða, Fleiri leikleiðir, Stillingar (`src/menu-home.ts`,
  `src/menu-home.css`). The Cup card carries the trophy pips (no header trophy
  counter), the Aðstoð tag when corner assist is on and a Continue chip for a
  saved cup; the Saga card carries a sticker per chapter. Both carry their
  progress in their accessible names.
- Free Roam is on home. Track map, Pass and play, Valley tour, Time trial,
  Karmageddon, Drift, Training and LAN sit under Fleiri leikleiðir, each
  pictured. Back from each returns to its row there.
- Every home control has a `data-home` id; `homeMove` is the ring of decision
  8.1 and `test/menu-home.test.ts` walks it. Left and Right on a card or a row
  wink the car. Back, Esc, the camera button and a click on the car honk;
  `body[data-honks]` counts the honks for `scripts/check-menu-flow.mjs`.
- The arrival: any input lands it; a direction then moves; a confirm, a click
  or Back only lands it; a press on the car lands it and honks.
- A door launches the world's car (`world.launch`); focus resting on a door
  for 150 ms calls `world.gesture` and for 600 ms the door's voice.
- The Cup door opens its board on Start (or Continue with a saved cup), so
  three confirms start a round. When `loading` renders, the menu is hushed
  and `body[data-world-work]` records `world.activeWork()` (0).
- The vehicle button in the footer opens the garage and Back returns to it.
- `scripts/check-menu-flow.mjs` (CI step `menu`) checks the arrival rules,
  the honk, the ring, the Back targets, Continue, mashing, the frame windows of
  section 9 and three confirms. `checkRenderer`'s `click` routes the moved
  modes through More modes.

## `?motion=0` uses

`?motion=0` turns the menu's motion off for a check that is about something
else and proves flaky with it on. Each use is listed here with its reason.

None.
