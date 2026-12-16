# Website

The public page for Need For Speed: Ingjaldssandur, served by GitHub Pages at https://ivarhuni.github.io/ingjaldssandur_nfs/. It is a static page: `index.html`, `css/`, `js/`, `img/` and `fonts/`, Icelandic first, with English swapped in by `js/site.js` from the `data-en*` attributes. Without JavaScript the page still shows every section, the five controller cards and plain links.

This README is not published. The films are not committed here either: `scripts/build-site.mjs` adds them to a separate output folder.

## Preview

```sh
node scripts/build-site.mjs --serve
```

builds `dist-site/` (gitignored) and serves it on http://127.0.0.1:4780/. Opening `site/index.html` straight from disk also works, but the trailer tiles then stay "On its way".

## Trailer slots

Each `<li class="trailer" data-slot="…">` in `index.html` is one slot. The build looks for `<slot>.mp4` in the media folder (`--media <dir>`, else `$SITE_MEDIA_DIR`, else `media/`).

| Slot | Film | Poster frame |
|---|---|---|
| `saman` | Saman, the story film; its Icelandic subtitle stream becomes `media/saman.is.vtt` | 46 s |
| `a-fullri-ferd` | Á fullri ferð, the racing film | 20 s |

When the film is there, the build re-encodes it for the web (1280x720 H.264, AAC, faststart; at most 28 MB per film and 60 MB in all), caches the result under `.studio/site-media/`, takes a new poster from the film and writes the duration into the tile. When it is missing, the tile keeps its committed poster and says "On its way" with no link, so a build never waits on a render. Nothing plays or downloads until the visitor presses Play. Needs `ffmpeg`, `ffprobe` and `cwebp`; without them use `--no-encode --keep-posters`.

To add a slot, copy an existing `<li class="trailer">`, give it a new `data-slot`, a `data-href="media/<slot>.mp4"` and a poster `img/poster-<slot>.webp`.

## Download buttons

The source links the Mac and Windows buttons to the latest release page. On load the page asks the GitHub API for the latest release and, when both files are there, points the buttons straight at them. `--version X.Y.Z` bakes direct links to `releases/download/vX.Y.Z/need-for-sandur-X.Y.Z-darwin-arm64.dmg` and `…-win32-x64-setup.exe` and hides the "which file" helper. The links name the tag, so they keep working after a later release becomes latest; they 404 until release vX.Y.Z exists.

## Publishing

Publish the built folder, never `site/` itself:

```sh
node scripts/build-site.mjs --version X.Y.Z
scripts/release/publish-public.zsh --version X.Y.Z --site dist-site
```

`site/` alone would ship this README, no films and no direct download links. The release script audits `dist-site/` for private data and commits it as the next `gh-pages` commit. The build itself refuses output that holds a home-folder path or an email address, or files outside the published set.
