#!/bin/zsh
set -eu
cd "${0:A:h}/../../.studio/pursuit"
mkdir -p build
opts=(-v error -nostdin -y -i picture.mp4 -map 0:v -an -c:v libx264 -preset medium -b:v 4590k -profile:v high -level 4.2 -pix_fmt yuv420p -passlogfile build/mobile)
ffmpeg "${opts[@]}" -pass 1 -f null /dev/null
ffmpeg "${opts[@]}" -pass 2 -movflags +faststart phone-next.mp4
mv phone-next.mp4 phone.mp4
