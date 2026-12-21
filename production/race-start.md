# Preparing a starting grid

Each menu predicts a race in [next-race.ts](../src/next-race.ts). The results page of a Cup knows the next course. Its draft can run while the finish replay is still on screen, so it saves and restores the graphics preset, shadow settings and aerial lighting on every step. The [frame loop](../src/main.ts) gives it about two milliseconds at a time. Individual steps, especially the first call into a graphics driver, can overrun. Renderer creation waits for a quiet moment.

The Start button always uses the actual roster and conditions. An early press continues the draft in short tasks on browsers with a yielding scheduler. The normal synchronous path fills any gaps when the roster changes, a font is missing, the store evicts a model or yielding is unavailable. Loading waits for the shaders and primes the whole scene before the countdown. Retry keeps the active scene.

## What stays in memory

- [Valleys](../src/valley.ts) keeps the last race landscape and one pending draft. A different course, lighting, season, language, prize set or graphics setup can require a new one. The race adds the drivers and transient effects and removes them when it leaves. The three most recent [terrain grids](../src/terrain-height.ts) can also serve other modes.
- [The rival store](../src/rival-store.ts) loans a whole stock model to one seat at a time. Concurrent copies can share static geometry. Driver and wiper buffers, live lighting, suspension and plates belong to the individual car. The store estimates geometry and texture bytes including mipmaps, with a 384 MiB target. This estimate excludes driver allocations, program storage and JavaScript overhead. Live seats must retain their assets until they leave.
- [The program cache](../src/kept-programs.ts) holds the previous scene's program references until the next scene has drawn. Check Three's program reference counting and the cancellation test when upgrading Three.

## Reproducing a comparison

Use the same Node version and installed dependencies for both revisions. Put an archive of the older source under the current checkout so both import one copy of Three. Run the two browser commands separately on a quiet machine, with the headless shell selected, after both production builds finish. The local queues and the project's headless-only rules still apply.

```sh
npm run build
node --import tsx --expose-gc scripts/bench-race-start.mjs --trees before=.studio/base/src,after=src --rounds 5 --json .studio/start.json
node scripts/bench-race-browser.mjs --builds before=.studio/base/dist,after=dist --rounds 5 --waits 0 --json .studio/immediate.json
node scripts/bench-race-browser.mjs --builds before=.studio/base/dist,after=dist --rounds 5 --waits 6 --json .studio/menu.json
```

The Node run uses real geometry builders with a stub renderer. It compares a synchronous start with and without a fully completed draft. Its timers exclude GPU, canvas raster and the browser scheduler. The browser starts a fresh profile per sample, measures the click through entry into the race screen and collects long tasks overlapping that interval. It then returns home for a rematch and changes the circuit on the map. The six-second setting applies before each start. These measurements exclude the countdown, display latency and input hardware. Neither harness measures sustained driving frame rate.

Run the race-ahead, rival-store, valley, fast-normals, kept-programs and warm-scene tests after changing the pipeline. Also check focus loss during loading with `node scripts/check-load-focus.mjs` after the build and exercise the real shader links with `npm run check:warmup`.
