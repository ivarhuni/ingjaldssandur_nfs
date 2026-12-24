#!/bin/zsh
# Takes the films and stills of the menus again, after the land, the sky or a machine has changed.
# Usage: zsh scripts/menu-pictures.zsh [modes] [tip] [piece] [day] [aurora] [snow] [cars]   (all of them without a word)
# About fifteen minutes for all on a quiet machine. Needs a headless Chromium (SANDUR_SHELL_PATH) and ffmpeg.
emulate -L zsh
cd ${0:A:h}/..
want=(${@:#--*}) flags=(${(M)@:#--*})
(( $#want )) || want=(modes tip piece day aurora snow cars)
for part in $want; do
  case $part in
    modes) node scripts/mode-films.mjs $flags ;;
    cars) node scripts/menu-renders.mjs cars $flags ;;
    *) node scripts/course-films.mjs --kinds $part $flags ;;
  esac || exit 1
done
