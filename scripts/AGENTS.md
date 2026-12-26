# Scripts

Read [release/AGENTS.md](release/AGENTS.md) before any public release or site publish.

## Benchmarks

- Measure frame intervals with `npm run benchmark -- <label>` on a packaged build. Report resolution, quality preset, hardware, route and tail latency.
- Compare like-for-like views. Count submissions for renderer changes.

## The sweep of every opening

- `node scripts/check-missions.mjs` (CI step `missions`) opens what the menus can open. Never give it a list by hand: [src/openings.ts](../src/openings.ts) builds it from the lists of the menus, and the check itself fails when a mission has a card but the built menu does not show it.
- A mission that can jump gives `parts` (a number, or the names) and `skipTo(part)`. One without the other is a fault. One that only goes on from a save gets its row in `lastStop`.
- While you repair one thing: `--only plough,page:sheep --quality high`. That opens each in every way there is, twice: alone, from its save, with two players. The whole sweep takes turns with the second player and the second round, and says in its last lines who had them where. `--dist DIR` sweeps another built page.

## Films

- Check [the countryside review](../production/countryside.md) before capturing another film.
- Make trailers two at a time, each 90 to 120 seconds long: one of story mode, one of racing and the other modes.
- Run one song almost uncut under each film.
- Before keeping a scene, ask whether it repeats something already shown and what it adds. Cut a scene that adds nothing.
