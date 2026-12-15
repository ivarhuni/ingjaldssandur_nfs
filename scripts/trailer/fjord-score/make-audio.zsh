#!/bin/zsh
set -eu
cd "${0:A:h}"
clang++ -O3 -std=c++20 -ffast-math -isysroot "$(xcrun --sdk macosx --show-sdk-path)" render.cpp -o render
./render "${1:-score.wav}"
