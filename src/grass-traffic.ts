// Keep the same random selection at each eighth of the density range.
// Visit neighbouring blades together within it, so a group of vertices is
// likely either all on the road (early exit) or all in the same tuft.
export function groupBlades(order: number[]) {
  for (let part = 0; part < 8; part++) {
    const first = Math.round(part * order.length / 8)
    const end = Math.round((part + 1) * order.length / 8)
    const run = order.slice(first, end).sort((a, b) => a - b)
    for (let n = 0; n < run.length; n++) order[first + n] = run[n]
  }
}
