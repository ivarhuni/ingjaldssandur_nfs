#!/bin/zsh
# Two-pass delivery for the local Git copy. Keep the full 60 fps master.
set -eu
cd "${0:A:h}/../../.studio/promo"
mkdir -p build
opts=(-v error -nostdin -y -i picture.mp4 -map 0:v -an -c:v libx264 -preset medium -b:v 4910k -pix_fmt yuv420p -passlogfile build/git-video)
ffmpeg "${opts[@]}" -pass 1 -f null /dev/null
ffmpeg "${opts[@]}" -pass 2 -movflags +faststart git-picture-new.mp4
mv git-picture-new.mp4 git-picture.mp4
