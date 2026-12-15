#!/bin/zsh
# Reconstruct the photographed build separately from the active game.
set -euo pipefail
root="${0:A:h:h:h}"
cd "$root"
if (( $# == 0 )); then
  print -u2 'Pass the original recording, or --preview followed by optional shot IDs.'
  exit 2
fi
if [[ "$1" != --preview ]]; then
  recording=${1:A}
  [[ -f "$recording" ]] || { print -u2 'The recording is missing.'; exit 2; }
fi
# The same vehicle snapshot exists in the private and local histories.
tree=4122b9193e0476c6c4b007dbea7b9161c3c0705a
if ! git cat-file -e "$tree^{tree}" 2>/dev/null; then
  print -u2 'The Lancer snapshot is missing. Fetch codex/lancer-peach-beige first.'
  exit 1
fi
mkdir -p .studio
work=$(mktemp -d "$root/.studio/sandur-capture-XXXXXX")
print -r -- "Scratch directory $work"
git archive "$tree" src scripts/trailer/fjord-film package.json tsconfig.json vite.config.ts | tar -xf - -C "$work"
# Use today's family plate spelling on the historical models.
sed -i '' 's/Siggi á [sS]æbóli/Siggi á Sæbóli/g' "$work/src/plates.ts"
cp -R scripts/promo "$work/scripts/"
cp -cR node_modules "$work/"
cd "$work"
node_modules/.bin/tsc -p scripts/promo
if [[ "$1" == --preview ]]; then
  shift
  node scripts/promo/render.mjs preview "$@"
  exit
fi
node scripts/promo/music.mjs "$recording"
node scripts/promo/foley/render.mjs
node scripts/promo/render.mjs encode
zsh scripts/promo/compact.zsh
node scripts/promo/finish.mjs
# Keep alternate masters in scratch until inspected.
