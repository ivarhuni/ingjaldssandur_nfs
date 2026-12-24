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
| `dyfan` | main | Dýfan · The Plunge, 92.0 s | Freeland · Mind Killer | 26.4 s |
| `leidarljos` | main | Leiðarljós · Guiding Light, 67.5 s | Fluke · Switch/Twitch | 16.83 s |
| `hjolfor` | archive | Hjólför, 1.5.1, 66.3 s | Killing Joke · The Death & Resurrection Show | 21.67 s |
| `heim-i-hlad` | archive | Heim í hlað, 1.5.1, 82.3 s | Septembre · I Am Weightless | 66.23 s |
| `ljosin-i-dalnum` | archive | Ljósin í dalnum, 1.5.0, 93.4 s | Cirrus · Back on a Mission | 8.07 s |
| `grjot-og-glod` | archive | Grjót og glóð, 1.5.0, 75.7 s | Killradio · Scavenger | 24.6 s |
| `heim-fyrir-jol` | archive | Heim fyrir jól, 1.4.0 | Paul van Dyk · Nothing but You | 88.27 s |
| `allt-i-botn` | archive | Allt í botn!, 1.4.0 | Rise Against · Give It All | 69.33 s |
| `megatrailer` | archive | Stóra stiklan, 1.4.0 | Christopher Lawrence · Rush Hour | 60 s |
| `saman` | archive | Saman, 1.3.0 | Snoop Dogg feat. The Doors · Riders on the Storm | 46 s |
| `a-fullri-ferd` | archive | Á fullri ferð, 1.3.0, 86.7 s | Spiderbait · Black Betty | 18.03 s |

Every new trailer runs on a song from the game playlist, at the song's own speed and pitch. Never score one with composed music. The `.song` line in each tile credits it, and `test/site.test.ts` checks the credits against the release playlist in `src/soundtrack-list.ts`. Four archive films still run on songs that left the game on 24 December 2026: `hjolfor`, `heim-i-hlad`, `grjot-og-glod` and `allt-i-botn`. They stand in `waitingForASong` in that test until they have been made again. The seven films with a length in the table were recut on 22 December 2026 ([cue notes](../production/trailer.md#trailers-recut-to-the-playlist--v152)). The 1.6.0 site was the first to go out with these cuts. Keep all eleven original masters outside the checkout. Dýfan follows the racers into the ford at Brekka. Leiðarljós follows Aron Máni as he signals with his torch. Both slots stay marked “Á leiðinni” or “On its way” until their movies are present. The archive retains all nine earlier films.

### Offline staging

Use a new media folder for this version. Keep the older release and its cache separate; a copy of its cache saves encoding the same films again. Re-encode from the original masters to avoid compressing earlier web copies twice. An archive-only rehearsal uses that folder with the nine finished films and no new leads. Check all nine archive links and the two waiting messages.

With the approved cuts, set `SITE_MEDIA_DIR` to the folder containing all eleven named MP4s. The two trailer slots store the approved frame times. Stage into a fresh local folder with no server or network access.

```sh
node scripts/build-site.mjs --media "$SITE_MEDIA_DIR" --version 1.6.1 \
  --out .studio/site-161/candidate --cache .studio/site-161/cache
```

The builder may skip dark frames and leave oversized films pending. Confirm all eleven links, the two exact poster times in its log, the Icelandic and English titles, the tagged installers and the media total before handing off. Only the approved final cut can establish the exact durations. Never publish the rehearsal folder.

The build encodes H.264 and AAC with faststart, caches the result under `.studio/site-media/`, takes each 1280×720 poster directly from the original master and writes the film duration into the tile. It extracts Icelandic subtitle tracks, including `media/saman.is.vtt` when present. A missing or oversized film keeps its committed poster and says "On its way" with no link. Visitors download a film only when they press Play. Use `ffmpeg`, `ffprobe` and `cwebp` for a release build. For a local preview with previously encoded films, `--no-encode --keep-posters` skips encoding and poster extraction.

| Tier | Where | Encode | Budget per film |
|---|---|---|---|
| `main` | Stiklur, at the top | 1280×720 | 23 MB |
| `archive` | Eldri stiklur, below the pictures | 1024×576 | 8 MB |

The two lead films and nine archive films have a combined allowance of 118 MB. The remaining 2 MB of the 120 MB limit leaves room for subtitles. The bitrate cap follows the length of the film.

### Moving a film to the archive

Move its `<li>` from the list in `#stiklur` to the list in `#safn` and change `data-tier` to `archive`. A new slot is a copy of an existing `<li>` with its own `data-slot`, `data-video`, `data-href="media/<slot>.mp4"`, `data-title` and a committed poster `img/poster-<slot>.webp`. `data-optional hidden` keeps a slot off the page until its film exists. Links elsewhere on the page that start a film use `data-play="<slot>"`.

## Pictures

Use `img/<name>.webp` for the full picture (up to 1600 px wide), `<name>-thumb.webp` for its 360 px thumbnail and `<name>-md.webp` for a tile. A tile with `data-show="<name>"` opens that picture in the gallery. Keep the original game frame intact where it shows the HUD or character picker. The 39 pictures end with five of 1.6.0: the new valley at Brekka, the workshop in the barn, the driver’s seat, the open heath and the headlamps at night. They show the game without its HUD, with no birds round the car. Since 1.6.0 the heath is open in every race and nothing says “Út fyrir braut” any more. The twelve tiles of race items keep their pictures. The farm’s ten are named in the line below them.

`test/site.test.ts` checks the slots, the song credits, the pictures, the links between tiles and gallery, the item names against `src/item-core.ts`, both download formats, and builds with zero films, nine archive films, or all eleven films.

## Download buttons

The source links the Mac and Windows buttons to the latest release page. On load the page asks the GitHub API for the latest release and, when both files are there, points the buttons straight at them. `--version X.Y.Z` bakes direct links to `releases/download/vX.Y.Z/need-for-sandur-X.Y.Z-darwin-arm64.dmg` and `…-win32-x64-setup.exe` and hides the "which file" helper. The versioned site requests file sizes for that tag alone. An older or newer API response cannot replace those links. The downloads will return 404 until release vX.Y.Z exists.

## Publishing

Use the built folder for the website and a separate `FILMS_DIR` containing only Dýfan and Leiðarljós for the release assets. Before publishing, check the build log for all eleven durations, inspect each poster at desktop and phone widths, and confirm the installer links name the intended tag. Follow the [release checks](../scripts/release/README.md) and rehearse the exact version that passed local CI on private main.

```sh
scripts/release/publish-public.zsh --version 1.6.1 --films "$FILMS_DIR" --site .studio/site-161/candidate
```

After the dry run passes, publish that run with `--resume --publish`.

`site/` alone would ship this README, no films and no direct download links. Once release vX.Y.Z is out, `--site-only --publish` replaces the page alone, for example to add a film. The release script audits the supplied candidate folder for private data and commits it as the next `gh-pages` commit. The build itself refuses output that holds a home-folder path or an email address, or files outside the published set.
