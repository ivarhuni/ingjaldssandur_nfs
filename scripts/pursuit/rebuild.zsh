#!/bin/zsh
# Capture privately on macOS. Nothing in the working game or the previous
# release is edited, and the supplied recording never enters version control.
set -euo pipefail
root="${0:A:h:h:h}"
cd "$root"
if (( $# == 0 )); then
  print -u2 'Pass the original stereo master, --check, or --preview followed by optional shot IDs.'
  exit 2
fi
case "$1" in
  --check|--preview) ;;
  *) recording=${1:A}
    [[ -f "$recording" ]] || { print -u2 'Recording not found.'; exit 2; } ;;
esac
# The recorded race predates the new Pro pilot, lane markings and oil grip.
# Use the source tree shared by both Git histories, plus the four small
# uncommitted changes that shipped on the capture rig.
tree=0f6af64903129b3d5bee83cdd0e4513be21ceb8b
if ! git cat-file -e "${tree}:src/race.ts" 2>/dev/null; then
  print -u2 'Fetch the private codex/harvest-racing history before rebuilding this film.'
  exit 1
fi
mkdir -p .studio/harvest/pursuit
work=$(mktemp -d "$root/.studio/harvest/pursuit/rebuild-XXXXXX")
print -r -- "Scratch directory $work"
mkdir -p "$work/scripts"
cp -cR package.json tsconfig.json node_modules "$work/"
cp -R scripts/pursuit "$work/scripts/"
git archive "$tree" src | tar -xf - -C "$work"
cd "$work"
patch -s -p1 < scripts/pursuit/performance.patch
node_modules/.bin/tsc -p scripts/pursuit
node --import tsx scripts/pursuit/check.ts
if [[ "$1" == --check ]]; then exit; fi
if [[ "$1" == --preview ]]; then
  shift
  node scripts/pursuit/render.mjs preview "$@"
  exit
fi
node scripts/pursuit/render.mjs encode
node scripts/pursuit/music.mjs "$recording"
zsh scripts/pursuit/compact.zsh
node scripts/pursuit/finish.mjs
print -r -- "Films in $work/.studio/pursuit"
