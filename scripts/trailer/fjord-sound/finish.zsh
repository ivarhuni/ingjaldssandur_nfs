#!/bin/zsh
set -eu
cd "${0:A:h}"
nice -n 19 node conform.mjs >conform.log
zsh master.zsh fjord 1.38 >master.log
nice -n 19 node qa.mjs fjord >qa.log
zsh aac.zsh fjord >aac.log
nice -n 19 node check-mux.mjs >aac-check.log
shasum -a 256 fjord.wav *.ts *.mjs *.zsh ../fjord-film/{camera.ts,drive.ts,edl.json,cameras/poses.json,final/poses.json,final/source.json} ../fjord-score/{score.wav,cues.csv} ../fjord-titles/chapters.json ../../src/{audio.ts,descent-audio.ts,induction.ts,rain-audio.ts,race.ts,cars.ts,tracks.ts,road.ts,road-surface.ts,terrain-height.ts,descent.ts,descent-props.ts} >sha256.txt
head -1 sha256.txt
tail -12 aac-check.log
