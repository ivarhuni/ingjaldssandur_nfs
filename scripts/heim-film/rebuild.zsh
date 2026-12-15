#!/bin/zsh
# Use a clean disposable browser context and only the local game source.
# All captures stay in ignored scratch until the two exports pass inspection.
set -euo pipefail
cd "${0:A:h:h:h}"
if (( $# == 0 )); then
  print -u2 'Supply the local recording, --check, or --preview followed by shot IDs.'
  exit 2
fi
node_modules/.bin/tsc -p scripts/heim-film
node --import tsx scripts/heim-film/check.ts
case "$1" in
  --check) exit 0 ;;
  --preview)
    shift
    node scripts/heim-film/render.mjs preview "$@"
    exit 0 ;;
esac
recording=${1:A}
[[ -f "$recording" ]] || { print -u2 'Recording not found.'; exit 2; }
node scripts/heim-film/render.mjs encode
node scripts/heim-film/music.mjs "$recording"
zsh scripts/heim-film/compact.zsh
node scripts/heim-film/finish.mjs

node scripts/heim-film/verify.mjs "$recording"
