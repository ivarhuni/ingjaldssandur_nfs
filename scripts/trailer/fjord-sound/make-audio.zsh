#!/bin/zsh
set -eu
cd "${0:A:h}"
mkdir -p cache
for file in ../fjord-film/{camera.ts,drive.ts,edl.json,cameras/poses.json,final/poses.json,final/source.json} ../fjord-score/{score.wav,cues.csv} ../fjord-titles/chapters.json; do
  if [[ ! -s "$file" ]]; then
    print -u2 -- "Missing input $file"
    exit 1
  fi
done
nice -n 19 node render.mjs >render.log
nice -n 19 node listener.mjs >ambience.log
nice -n 19 node effects.mjs >effects.log
nice -n 19 node blend.mjs >blend.log
zsh finish.zsh
