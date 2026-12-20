import type { Ring } from "polygon-clipping"
import type { CoordinatePair } from "./types"

const AREA_EPSILON = 1e-6
const DEDUP_EPSILON = 1e-7

export function normalizeCounterClockwiseRing(
  points: CoordinatePair[],
): Ring | null {
  const deduped: CoordinatePair[] = []
  for (let step = 0; step < points.length; step++) {
    const currentPt = points[step]!
    const prevPt = deduped[deduped.length - 1]
    if (
      !prevPt ||
      Math.hypot(currentPt[0] - prevPt[0], currentPt[1] - prevPt[1]) >
        DEDUP_EPSILON
    ) {
      deduped.push(currentPt)
    }
  }
  if (deduped.length >= 2) {
    const firstPt = deduped[0]!
    const lastPt = deduped[deduped.length - 1]!
    if (
      Math.hypot(firstPt[0] - lastPt[0], firstPt[1] - lastPt[1]) <=
      DEDUP_EPSILON
    ) {
      deduped.pop()
    }
  }
  if (deduped.length < 3) return null

  let twiceArea = 0
  for (let step = 0; step < deduped.length; step++) {
    const currentPt = deduped[step]!
    const nextPt = deduped[(step + 1) % deduped.length]!
    twiceArea += currentPt[0] * nextPt[1] - nextPt[0] * currentPt[1]
  }
  const signedArea = twiceArea / 2
  if (Math.abs(signedArea) <= AREA_EPSILON) return null
  return signedArea < 0 ? [...deduped].reverse() : deduped
}
