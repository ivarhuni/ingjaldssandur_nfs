# Public snapshot releases

`publish-public.zsh` publishes this private game to the public repository [ivarhuni/ingjaldssandur_nfs](https://github.com/ivarhuni/ingjaldssandur_nfs). Each release is one new commit on public `main` whose tree is the private source minus the scrubbed paths, an annotated tag `vX.Y.Z` and a GitHub release marked Latest. Private history never reaches the public repository. Pushes are plain fast-forwards. The script never force-pushes or changes repository settings, apart from turning on Pages for `--site`.

This Mac is the CI. The public tree ships without `.github/`, so GitHub starts no Actions or Dependabot runs. The script runs every build and check locally.

## Run it

```sh
scripts/release/publish-public.zsh --version 1.2.0                        # dry run of HEAD
scripts/release/publish-public.zsh --version 1.2.0 --source <commit>      # dry run of another commit
scripts/release/publish-public.zsh --version 1.2.0 --resume --publish     # publish the checked dry run
scripts/release/publish-public.zsh --version 1.2.0 --site-only --site ../site/dist-site             # rehearse the site alone
scripts/release/publish-public.zsh --version 1.2.0 --site-only --site ../site/dist-site --publish   # publish it for a released version
```

| Option | Effect |
| --- | --- |
| `--version X.Y.Z` | Required. Sets `version` in the snapshot's `package.json` and `package-lock.json`, names the tag and the files. |
| `--source <rev>` | Private commit to snapshot. Default `HEAD`. Uncommitted changes are never included. |
| `--dry-run` | The default. Runs every local stage and pushes nothing. |
| `--publish` | After the local stages pass, pushes `main` and the tag, creates the release and checks it anonymously. Refuses a checkout with uncommitted changes, because the script, its lists and the notes are read from it, a checkout whose commit is not on private `origin`'s `main`, and a source commit that is not on it either. Each push step and **release** check again that the checkout is clean and at the commit preflight recorded. |
| `--site <dir>` | Audits a copy of a static site folder, commits that copy as the next `gh-pages` commit and turns on Pages from `gh-pages` at the root if Pages is off. |
| `--site-only` | With `--site`: publishes only the site for a version whose release is already out. No build, tag, release or asset upload. Runs in `.studio/release/<version>-site/`. |
| `--films <dir>` | Attaches the `.mp4` films in this folder to the release, after auditing them. Without it the release carries the films of the current Latest release. |
| `--notes <file>` | Release notes, Icelandic first and English second. Default `notes/vX.Y.Z.md` beside this file. Required with `--publish`. |
| `--title <text>` | Release title. Default `Need For Speed: Ingjaldssandur X.Y.Z`. |
| `--resume` | Reuses the run folder and skips build stages that already passed for the same candidate commit. With `--publish` the source must be the one the run was built from. Once **push-main** has pushed, `pushed.txt` records the candidate and source, and every later run in that folder, dry or not, must build the same ones. |

Run a dry run first, then publish with `--resume`. The candidate commit takes its date from the source commit, so an unchanged source and public `main` reproduce the same commit, and `--resume` skips the builds. If public `main` moved, the commit changes and every stage runs again. A publish that stopped partway resumes with `--resume --publish`: when public `main` or the tag already holds this run's candidate, or the release exists, that stage passes and **verify-release** checks the result. **verify-release** waits up to 30 minutes when other clients on the same address have used up GitHub's anonymous API limit.

Each run writes `.studio/release/<version>/`. `progress.log` lists every stage as START, PASS, FAIL or SKIP. `logs/<stage>.log` holds its output, `evidence/` the JSON and text records (`script.txt` names the script's commit and the private `origin` check), `candidate/` the public checkout with its builds, `rehearsal.git` the rehearsal remote and `notes.md` the composed release text. A new run without `--resume` moves an earlier folder aside with a timestamp and deletes all but the newest earlier one. A folder that pushed to the public repository (it holds `pushed.txt` or a PUBLISHED line) is the record of a release: a run for it needs `--resume`, and it is never moved aside or deleted. A `<version>.lock` folder holds a run directory while a run uses it; the script removes it on any exit, also on INT, TERM and HUP.

## Stages

1. **preflight** checks the tools and the GitHub login, the checkout and the source (see `--publish`), and that the destination is repository 1497103626, public, writable and defaulting to `main`. **audit-selftest** then runs `test_public_snapshot.py`, which builds a synthetic tree of every detail the audit must refuse and fails if one passes.
2. **baseline** clones the public repository anonymously and records `main`. Its last commit must carry the noreply identity used below.
3. **export** extracts `git archive` of the source, drops the paths in `public-exclude.txt` and sets the version.
4. **privacy** audits every exported file and fails closed (see below).
5. **candidate** commits the export on top of public `main` as `ivarhuni <7086317+ivarhuni@users.noreply.github.com>`, then checks that every other path keeps the source's exact blob and mode.
6. **npm-ci**, **package-desktop**, **package-installers**, **package-portable**, **test**, **check-mac**, **mac-launch**, **check-duel**, **check-portable** and **check-languages** build and check the candidate. `mac-launch` runs [`check-mac-launch.mjs`](../check-mac-launch.mjs), which opens the packaged app through `open -n` with disposable profiles. The first launch runs for 30 seconds and comes to the front like a player's. It is hidden, shown and refocused once. Eight relaunches of 8 seconds follow, because startup crashes do not happen on every launch. They open with `open -g` and `--sandur-launch-inactive`, so their windows appear without taking the keyboard. `NFS_LAUNCH_ROUNDS` changes the count for dry runs, and publishing needs at least 8. Each launch tracks the child of launchd that runs the app's executable on that launch's own profile, never the SDL input host, which runs the same executable. The stage fails if a launch exits. After the last round it waits 20 seconds for late crash reports, then fails on any new report in `~/Library/Logs/DiagnosticReports` with the app's name that comes from a launched process or its children, or that cannot be read. Only a readable report from another process, such as another copy of the game, is ignored. It runs again on every resume. **check-native-input** then runs the source's own `npm run check:native-input` when `package.json` defines it.
7. **release-check** runs `npm run release:check` for all five builds. **sha256sums** verifies `SHA256SUMS` and that the checkout is still clean at the candidate commit.
8. **artifact-privacy** scans every file of both unpacked apps, Electron's own files included, every member of both `app.asar` files, the offline HTML and the files beside the app in the DMG, which it mounts read-only as `darwin-dmg/`, for the same details. File names get the name rules, links are checked as their target text and text with a UTF-16 byte-order mark is decoded. Text files and text members get the email rule too; compiled binaries do not, since they carry upstream strings. The email rule skips upstream licence files at their exact places only: `LICENSE` and `LICENSES.chromium.html` at the top of an app folder, `resources/native/<name>-license.txt` (`Contents/Resources/native/` in the Mac app), and `LICENSE`, `LICENCE`, `COPYING`, `NOTICE` or `AUTHORS`, optionally with `.md`, `.txt` or `.markdown`, at the top of a package in `app.asar`'s `node_modules`. A similar name anywhere else gets the rule. `build-audit-allow.txt` names the exact upstream strings that ship, Chromium's examples and Koffi's author attribution, and the DMG's window layout file. Any other address stops the release.
9. **films** copies and audits the films in `--films`, or else downloads the MP4 assets of the current Latest release and checks them against GitHub's digests. They are attached to the new release. It runs again on every resume, so a changed `--films` folder is never skipped.
10. **notes** composes and scans `notes.md` and the title.
11. With `--site`, **site-audit** copies the site folder into the run folder, audits the copy (also refusing hidden files other than `.nojekyll`) and writes it as a Git tree with no line-ending or attribute filter. Every blob must hold the bytes of its audited file. Only that tree is published.
12. **rehearsal-remote** creates `rehearsal.git`, a local bare repository holding public `main` and `gh-pages`. **rehearse-main**, **rehearse-tag** and **rehearse-site** run the publish pushes against it. The site is pushed twice, and the second push must add no commit.

With `--publish`: **push-main** (it writes `pushed.txt`), **push-tag** (the annotated tag is written with `git mktag` and pushed by its id; the candidate clone keeps no local tags, so a rehearsal tag never clashes with the public one on a later resume), **release** (`gh release create --latest` with the five builds, `SHA256SUMS` and the films) and **verify-release**. The last stage reads the release anonymously, downloads every asset and compares its size and SHA-256 with the local file. It also requires zero GitHub Actions runs for the commit. If the release already exists as a draft or without every asset, **release** prints the commands to finish it and fails. With `--site`, **site-publish** pushes the audited tree as the next `gh-pages` commit, turns Pages on from `gh-pages` if it is off, waits up to 20 minutes for Pages to report that commit built, in its build list or as a successful `github-pages` deployment, and then up to 10 minutes for the live site to serve every file as published, checking again only the files that still differ.

`--site-only` runs preflight, audit-selftest, site-audit, the site rehearsal and, with `--publish`, site-publish. Its preflight requires the release `vX.Y.Z` to exist and not be a draft.

`mac-launch` drives the app through System Events. When macOS refuses that, or the game does not come to the front when asked, a dry run notes it and a publish fails, because the focus, hide and show steps did not run.

Both `mac-launch` and `check-native-input` borrow the front through [`mac-focus.mjs`](../mac-focus.mjs). A step that takes focus first waits for three seconds without a key or mouse movement, up to two minutes over the whole check, and then gives focus back to the app that was in front. Each check ends by printing how many seconds the game was in front. `node scripts/check-mac-launch.mjs <app> --dry-run` and `npm run check:native-input -- --dry-run` print every step and open nothing.

## What the scrub covers

The owner ruled on 16 December 2026 that only account and machine details stay private:

- email addresses other than GitHub noreply addresses
- home folder paths: macOS `/Users` and Linux `/home` folders, Windows `C:\Users` folders, also with JSON-escaped slashes, this Mac's home folder and login name
- machine details: this Mac's computer and host names, serial number and hardware UUID, temporary folders under `/var/folders` and mounted volumes under `/Volumes`
- credentials, tokens, keys and login state, by content and by file name
- the raw reference recordings and photos used to make assets that never ship in the game

Everything the private game ships goes public, including the synthetic family voices, films, names and the twelve songs.

The audit (`public_snapshot.py audit`) fails on any such detail in the exported tree. That covers file and folder names, text files, the bytes of binary files and the UTF-16 text inside them, the members of ZIP, tar, gzip, bzip2, xz and zstd files, decompressed Blender files, image and media metadata, the text chunks of images (PNG `zTXt` and `iTXt` inflated), the cover pictures attached to audio files, which get the photo checks, and the bytes of audio and video files. Email addresses on internationalised domains count too. It refuses 7z and RAR files, which it cannot open. It also checks every address that appears in the private Git history. It fails as well on raw source formats such as WAV, Opus, AAC, MOV, HEIC and PSD, on media inside `refs/` or `references/` folders, on photos whose EXIF names a camera (Make, Model or Artist) or a place, on `.DS_Store` and other desktop folder metadata, and on anything under `.github/`.

`python3 -I -B scripts/release/test_public_snapshot.py` tests the audit: one synthetic file per class above must fail, clean controls must pass, and the release tooling must pass its own audit.

## Extending it

- **A file that must stay private:** add a gitignore-style line with a comment giving the reason to `public-exclude.txt`. Prefer removing an embedded detail at its source in the private repository, so both trees stay alike.
- **A harmless match:** for example a fictional path in a test fixture. Add `<path><TAB><exact matched text><TAB><reason>` to `public-audit-allow.txt`, or to `build-audit-allow.txt` for a file of the packaged builds. The audit prints the exact text in each finding. A finding without matched text, such as `EXIF Make` on a photo that ships, is allowed by its label.
- **A new kind of detail:** extend the patterns at the top of `public_snapshot.py` and add a synthetic file for it to `test_public_snapshot.py`. Write each pattern and each test value so that neither file matches itself, because both ship in the public tree.

## GitHub access

Every `gh` call, push and the read of private `origin`'s `main` use the public account's GitHub CLI login in the main checkout's ignored `.studio/valley/gh` folder. `NFS_PUBLIC_GH_CONFIG_DIR` overrides the folder. Only those commands get it: npm and the builds do not. The script unsets `GH_TOKEN`, `GITHUB_TOKEN` and the `GIT_*` identity and repository variables, so neither the Mac's default GitHub login nor the calling shell steers a command. Pushes run `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push`. Reads of the public repository are anonymous. Never print, copy or delete the login folder.
