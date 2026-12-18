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
| `heim-fyrir-jol` | main | Heim fyrir jól, the story film | 88.27 s |
| `allt-i-botn` | main | Allt í botn!, racing and modes | 69.33 s |
| `megatrailer` | main, optional | The third main film. Absent from the page until its film exists | 60 s |
| `saman` | archive | Saman, the 1.3.0 story film; an Icelandic subtitle stream, when the file has one, becomes `media/saman.is.vtt` | 46 s |
| `a-fullri-ferd` | archive | Á fullri ferð, the 1.3.0 racing film | 20 s |

When the film is there, the build re-encodes it for the web (H.264, AAC, faststart), caches the result under `.studio/site-media/`, takes a new poster from the film at `data-poster-at` and writes the duration into the tile. `--poster-at <slot>=<seconds>` overrides the time for one build. When the film is missing, the tile keeps its committed poster and says "On its way" with no link, so a build never waits on a render. Nothing plays or downloads until the visitor presses Play. Needs `ffmpeg`, `ffprobe` and `cwebp`; without them use `--no-encode --keep-posters`.

| Tier | Where | Encode | Budget per film |
|---|---|---|---|
| `main` | Stiklur, at the top | 1280x720 | 28 MB |
| `archive` | Eldri stiklur, below the pictures | 1024x576 | 18 MB |

All films together stay within 120 MB. The bitrate cap follows the length of the film, so a longer film still fits its budget.

### The third main film

Put `megatrailer.mp4` in the media folder, check its poster time, title and line in `index.html`, and build. The tile then appears across the full width below the other two. To publish it alone, use the site-only step under Publishing.

### Moving a film to the archive

Move its `<li>` from the list in `#stiklur` to the list in `#safn` and change `data-tier` to `archive`. A new slot is a copy of an existing `<li>` with its own `data-slot`, `data-video`, `data-href="media/<slot>.mp4"`, `data-title` and a committed poster `img/poster-<slot>.webp`. `data-optional hidden` keeps a slot off the page until its film exists. Links elsewhere on the page that start a film use `data-play="<slot>"`.

## Pictures

Every gallery picture is `img/<name>.webp` (1600x900) with `<name>-thumb.webp` (360x203); tiles use `<name>-md.webp`. A tile with `data-show="<name>"` opens that picture in the gallery. Pictures are frames of the game itself, taken at the released commit.

`test/site.test.ts` checks the slots, the pictures, the links between tiles and gallery, the item names against `src/item-core.ts`, and a build with and without films.

## Download buttons

The source links the Mac and Windows buttons to the latest release page. On load the page asks the GitHub API for the latest release and, when both files are there, points the buttons straight at them. `--version X.Y.Z` bakes direct links to `releases/download/vX.Y.Z/need-for-sandur-X.Y.Z-darwin-arm64.dmg` and `…-win32-x64-setup.exe` and hides the "which file" helper. The links name the tag, so they keep working after a later release becomes latest; they 404 until release vX.Y.Z exists.

## Publishing

Publish the built folder, never `site/` itself:

```sh
node scripts/build-site.mjs --version X.Y.Z
scripts/release/publish-public.zsh --version X.Y.Z --site dist-site
```

`site/` alone would ship this README, no films and no direct download links. Once release vX.Y.Z is out, `--site-only --publish` replaces the page alone, for example to add a film. The release script audits `dist-site/` for private data and commits it as the next `gh-pages` commit. The build itself refuses output that holds a home-folder path or an email address, or files outside the published set.
