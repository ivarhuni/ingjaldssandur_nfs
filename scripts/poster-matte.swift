// Lift the Mazda's soft matte off the title poster with Apple Vision
// (macOS 14+). Output: an 8-bit mask the size of the poster, for
// scripts/poster-layers.py. Run: swift scripts/poster-matte.swift public/art/blue-hour.png matte.png

import Foundation
import Vision
import CoreImage
import AppKit

let args = CommandLine.arguments
let input = URL(fileURLWithPath: args[1])
let outMask = URL(fileURLWithPath: args[2])
let handler = VNImageRequestHandler(url: input)
let req = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([req])
guard let obs = req.results?.first else { print("no result"); exit(1) }
print("instances", obs.allInstances.count)
let buf = try obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
let ci = CIImage(cvPixelBuffer: buf)
let ctx = CIContext()
let cs = CGColorSpace(name: CGColorSpace.linearGray)!
try ctx.writePNGRepresentation(of: ci, to: outMask, format: .L8, colorSpace: cs)
print("ok", ci.extent)
