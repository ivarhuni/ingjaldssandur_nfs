# Website

The public page for Need For Speed: Ingjaldssandur, served by GitHub Pages at https://ivarhuni.github.io/ingjaldssandur_nfs/. It is a static page: `index.html`, `css/`, `js/`, `img/` and `fonts/`, Icelandic first, with English swapped in by `js/site.js` from the `data-en*` attributes. Without JavaScript the page still shows every section, the five controller cards and plain links.

This README is not published. The films are not committed here either: `scripts/build-site.mjs` adds them to a separate output folder.

## Preview

```sh
node scripts/build-site.mjs --serve
```

builds `dist-site/` (gitignored) and serves it on http://127.0.0.1:4780/. Opening `site/index.html` straight from disk also works, but the trailer tiles then stay "On its way".

## Trailer slots

Each `<li class="trailer" data-slot="…" data-tier="…">` in `index.html` is one slot. The build looks for `<slot>.mp4` in the media folder (`--media <dir>`, else `$SITE_MEDIA_DIR`, else `media/`).

| Slot | Tier | Film | Song | Poster frame |
|---|---|---|---|---|
| `moka-fjarhusin` | main | Moka fjárhúsin · Mucking Out, made on 26 December 2026, 54.0 s | Xzibit · LAX | 38.9 s |
| `dalurinn` | main | Dalurinn · The Valley, made on 24 December 2026, 87.0 s | Snoop Dogg feat. The Doors · Riders on the Storm | 14.13 s |
| `allt-i-botn` | main | Allt í botn! · Flat Out!, made again on 24 December 2026, 74.4 s | Christopher Lawrence · Rush Hour | 3.5 s |
| `heim-i-hlad` | main | Heim í hlað · Back Home, made again on 24 December 2026, 92.4 s | Paul van Dyk · Nothing but You | 41 s |
| `hjolfor` | main | Hjólför · Tyre Tracks, made again on 24 December 2026, 57.1 s | Cirrus · Back on a Mission | 35.5 s |
| `ljosin-i-dalnum` | main | Ljósin í dalnum · Lights in the Valley, made again on 24 December 2026, 81.6 s | Fluke · Switch/Twitch | 49.5 s |

One [rule](../production/trailer.md#music-for-every-trailer) says which music a trailer may carry. The `.song` line in each tile credits the song, and `test/site.test.ts` checks the credits against the release playlist in `src/soundtrack-list.ts`. No film on the page runs on a song that has left the game. Moka fjárhúsin was made on 26 December 2026 and stands first; it runs on two passages of LAX, 1.98–33.85 s and 195.94–218.1 s, in which a machine transcription found no strong language. The other five were made on 24 December 2026. Hjólför, Heim í hlað, Allt í botn! and Ljósin í dalnum are new films under old names, with none of the old pictures, and Dalurinn is new ([cue notes](../production/trailer.md#new-trailers--december-2026)). The ten films of 1.6.0 rest, and their masters are kept. The films of 1.6.0 were recut on 22 December 2026 ([cue notes](../production/trailer.md#trailers-recut-to-the-playlist--v152)). Keep all the original masters outside the checkout. A slot stays marked “Á leiðinni” or “On its way” until its movie is present.

### Offline staging

Use a new media folder for this version. Keep the older release and its cache separate; a copy of its cache saves encoding the same films again. Re-encode from the original masters to avoid compressing earlier web copies twice.

With the approved cuts, set `SITE_MEDIA_DIR` to the folder containing all six named MP4s. The trailer slots store the approved frame times. Stage into a fresh local folder with no server or network access.

```sh
node scripts/build-site.mjs --media "$SITE_MEDIA_DIR" --version 1.6.1 \
  --out .studio/site-161/candidate --cache .studio/site-161/cache
```

The builder may skip dark frames and leave oversized films pending. Confirm all six links, the six exact poster times in its log, the Icelandic and English titles, the tagged installers and the media total before handing off. Only the approved final cut can establish the exact durations. Never publish the rehearsal folder.

The build encodes H.264 and AAC with faststart, caches the result under `.studio/site-media/`, takes each 1280×720 poster directly from the original master and writes the film duration into the tile. It extracts an Icelandic subtitle track from any film that carries one. None of the six does: nobody speaks in them. A missing or oversized film keeps its committed poster and says "On its way" with no link. Visitors download a film only when they press Play. Use `ffmpeg`, `ffprobe` and `cwebp` for a release build. For a local preview with previously encoded films, `--no-encode --keep-posters` skips encoding and poster extraction.

| Tier | Where | Encode | Budget per film |
|---|---|---|---|
| `main` | Stiklur, at the top | 1280×720 | 23 MB |
| `archive` | Not in use since 24 December 2026 | 1024×576 | 8 MB |

All films together have an allowance of 118 MB. The remaining 2 MB of the 120 MB limit leaves room for subtitles. The bitrate cap follows the length of the film.

### Adding or resting a film

A rested film leaves the page: remove its `<li>` and its poster, and keep its master outside the checkout. A new slot is a copy of an existing `<li>` with its own `data-slot`, `data-video`, `data-href="media/<slot>.mp4"`, `data-title` and a committed poster `img/poster-<slot>.webp`. `data-optional hidden` keeps a slot off the page until its film exists. Links elsewhere on the page that start a film use `data-play="<slot>"`.

## Pictures

Use `img/<name>.webp` for the full picture (up to 1600 px wide), `<name>-thumb.webp` for its 360 px thumbnail and `<name>-md.webp` for a tile. A tile with `data-show="<name>"` opens that picture in the gallery. Keep the original game frame intact where it shows the HUD or character picker. The 41 pictures end with five of 1.6.0 (the new valley at Brekka, the workshop in the barn, the driver’s seat, the open heath and the headlamps at night) and the two Christmas adventures of 1.7.0, Heim fyrir jól and Jólakafbáturinn. Those two are also the first cards on the page, and the hero picture is the last picture of Heim fyrir jól. They show the game without its HUD, with no birds round the car. Since 1.6.0 the heath is open in every race and nothing says “Út fyrir braut” any more. The twelve tiles of race items keep their pictures. The farm’s ten are named in the line below them.

`test/site.test.ts` checks the slots, the song credits, the pictures, the links between tiles and gallery, the item names against `src/item-core.ts`, both download formats, and builds with no film, one film, or all six.

## Download buttons

The source links the Mac and Windows buttons to the latest release page. On load the page asks the GitHub API for the latest release and, when both files are there, points the buttons straight at them. `--version X.Y.Z` bakes direct links to `releases/download/vX.Y.Z/need-for-sandur-X.Y.Z-darwin-arm64.dmg` and `…-win32-x64-setup.exe` and hides the "which file" helper. The versioned site requests file sizes for that tag alone. An older or newer API response cannot replace those links. The downloads will return 404 until release vX.Y.Z exists.

## Publishing

Use the built folder for the website and a separate `FILMS_DIR` containing only the lead films for the release assets. Before publishing, check the build log for all ten durations, inspect each poster at desktop and phone widths, and confirm the installer links name the intended tag. Follow the [release checks](../scripts/release/README.md) and rehearse the exact version that passed local CI on private main.

```sh
scripts/release/publish-public.zsh --version 1.6.1 --films "$FILMS_DIR" --site .studio/site-161/candidate
```

After the dry run passes, publish that run with `--resume --publish`.

`site/` alone would ship this README, no films and no direct download links. Once release vX.Y.Z is out, `--site-only --publish` replaces the page alone, for example to add a film. The release script audits the supplied candidate folder for private data and commits it as the next `gh-pages` commit. The build itself refuses output that holds a home-folder path or an email address, or files outside the published set.
