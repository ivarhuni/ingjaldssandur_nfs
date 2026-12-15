#!/bin/zsh
set -eu
cd "${0:A:h}"
movie=${1:-../../release/need-for-sandur-trailer.mp4}
nice -n 19 node check-mux.mjs "$movie" >mux.log
nice -n 19 ffmpeg -nostdin -hide_banner -v info -nostats -threads 1 -filter_threads 1 -i "$movie" -vn -map 0:a:0 -af ebur128=peak=true -f null - >mux-levels.log 2>&1
tail -12 mux.log
tail -16 mux-levels.log
