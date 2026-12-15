#!/bin/zsh
# Use the exact game from the film, even if the working copy has newer scenery.
set -eu
setopt pipefail
here=${0:A:h}
root=${here:h:h}
cd "$root"
revision=6bac35dff1561df8a12aee86c1a10038d32f785a
[[ -x node_modules/.bin/tsx ]] || { print -u2 'Run npm ci in the game checkout first.'; exit 1; }
mkdir -p .studio
job=$(mktemp -d "$root/.studio/trailer-XXXXXX")
print -r -- "$job"
git archive "$revision" src public package.json package-lock.json tsconfig.json | tar -x -C "$job"
cmp package-lock.json "$job/package-lock.json"
ln -s "$root/node_modules" "$job/node_modules"
mkdir -p "$job/.studio"
cp -R "$here"/fjord-{film,titles,score,sound} "$job/.studio/"
cd "$job"
node .studio/fjord-film/plan.mjs
node_modules/.bin/tsx .studio/fjord-film/cpu.ts
python3 .studio/fjord-film/verify.py --cpu
zsh .studio/fjord-score/make-audio.zsh
if [[ ${1:-} == --plan-only ]]; then exit 0; fi
node .studio/fjord-film/render.mjs encode
python3 .studio/fjord-film/verify.py
zsh .studio/fjord-sound/make-audio.zsh
node "$here/master.mjs" .studio release
zsh .studio/fjord-sound/check-release.zsh
python3 "$here/audit.py" release/need-for-sandur-trailer{,-small}.mp4
print -r -- "Films in $job/release"
