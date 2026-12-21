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

| Slot | Tier | Film | Poster frame |
|---|---|---|---|
| `ljosin-i-dalnum` | main | Ljósin í dalnum · Lights in the Valley | 8.7 s, provisional |
| `grjot-og-glod` | main | Grjót og glóð · Gravel and Fire | 35.03 s, provisional |
| `heim-fyrir-jol` | archive | Heim fyrir jól, 1.4.0 | 88.27 s |
| `allt-i-botn` | archive | Allt í botn!, 1.4.0 | 69.33 s |
| `megatrailer` | archive | Stóra stiklan, 1.4.0 | 60 s |
| `saman` | archive | Saman, 1.3.0 | 46 s |
| `a-fullri-ferd` | archive | Á fullri ferð, 1.3.0 | 20 s |

Stage all seven masters under their slot names in a single local media folder outside source control. The two new posters are game captures from the wink at Vonaland and a Massey kicking up gravel at sunset. Check the proposed frame times against the final cuts. Use `--poster-at <slot>=<seconds>` for each adjustment, then save the chosen times in `data-poster-at` and the final WebP posters in `site/img/`.

The build encodes H.264 and AAC with faststart, caches the result under `.studio/site-media/`, takes a poster from the film and writes its duration into the tile. It extracts Icelandic subtitle tracks, including `media/saman.is.vtt` when present. A missing or oversized film keeps its committed poster and says "On its way" with no link. Visitors download a film only when they press Play. Use `ffmpeg`, `ffprobe` and `cwebp` for a release build. For a local preview with previously encoded films, `--no-encode --keep-posters` skips encoding and poster extraction.

| Tier | Where | Encode | Budget per film |
|---|---|---|---|
| `main` | Stiklur, at the top | 1280×720 | 28 MB |
| `archive` | Eldri stiklur, below the pictures | 1024×576 | 12.5 MB |

The seven films have a combined allowance of 118.5 MB. The remaining 1.5 MB of the 120 MB limit leaves room for subtitles. The bitrate cap follows the length of the film.

### Moving a film to the archive

Move its `<li>` from the list in `#stiklur` to the list in `#safn` and change `data-tier` to `archive`. A new slot is a copy of an existing `<li>` with its own `data-slot`, `data-video`, `data-href="media/<slot>.mp4"`, `data-title` and a committed poster `img/poster-<slot>.webp`. `data-optional hidden` keeps a slot off the page until its film exists. Links elsewhere on the page that start a film use `data-play="<slot>"`.

## Pictures

Use `img/<name>.webp` for the full picture (up to 1600 px wide), `<name>-thumb.webp` for its 360 px thumbnail and `<name>-md.webp` for a tile. A tile with `data-show="<name>"` opens that picture in the gallery. Keep the original game frame intact where it shows the HUD or character picker. The gallery includes staged game captures from the 1.5.0 feature branches and pictures from earlier versions.

`test/site.test.ts` checks the slots, the pictures, the links between tiles and gallery, the item names against `src/item-core.ts`, both download formats, and builds with all seven films and with none.

## Download buttons

The source links the Mac and Windows buttons to the latest release page. On load the page asks the GitHub API for the latest release and, when both files are there, points the buttons straight at them. `--version X.Y.Z` bakes direct links to `releases/download/vX.Y.Z/need-for-sandur-X.Y.Z-darwin-arm64.dmg` and `…-win32-x64-setup.exe` and hides the "which file" helper. The versioned site requests file sizes for that tag alone. An older or newer API response cannot replace those links. The downloads will return 404 until release vX.Y.Z exists.

## Publishing

Set `SITE_MEDIA_DIR` to the folder containing the seven masters. Before publishing, check the build log for all seven durations, check each poster at desktop and phone widths, and confirm the installer links name the intended tag. Publish the built folder only.

```sh
node scripts/build-site.mjs --media "$SITE_MEDIA_DIR" --version X.Y.Z
scripts/release/publish-public.zsh --version X.Y.Z --site dist-site
```

`site/` alone would ship this README, no films and no direct download links. Once release vX.Y.Z is out, `--site-only --publish` replaces the page alone, for example to add a film. The release script audits `dist-site/` for private data and commits it as the next `gh-pages` commit. The build itself refuses output that holds a home-folder path or an email address, or files outside the published set.
