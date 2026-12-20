import polygonClipping, { type Polygon } from "polygon-clipping"
import type { Repository } from "stepts"
import { extrudeUnionedHoleRing } from "./extrude-unioned-hole-ring"
import type { BoardHoleLoopGeometry, BoardOpeningCandidate } from "./types"

const OVERLAP_AREA_EPSILON = 1e-6
const BOX_EPSILON = 1e-7

export function buildMergedBoardOpenings(params: {
  repo: Repository
  candidates: BoardOpeningCandidate[]
  zMin: number
  zMax: number
}): BoardHoleLoopGeometry[] {
  const { repo, candidates, zMin, zMax } = params
  if (candidates.length === 0) return []

  const boxes = candidates.map((entry) => {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const pt of entry.ring) {
      if (pt[0] < minX) minX = pt[0]
      if (pt[1] < minY) minY = pt[1]
      if (pt[0] > maxX) maxX = pt[0]
      if (pt[1] > maxY) maxY = pt[1]
    }
    return { minX, minY, maxX, maxY }
  })

  const adjacency: number[][] = Array.from(
    { length: candidates.length },
    () => [],
  )

  for (let left = 0; left < candidates.length; left++) {
    const boxA = boxes[left]!
    for (let right = left + 1; right < candidates.length; right++) {
      const boxB = boxes[right]!
      if (
        boxA.maxX <= boxB.minX + BOX_EPSILON ||
        boxB.maxX <= boxA.minX + BOX_EPSILON ||
        boxA.maxY <= boxB.minY + BOX_EPSILON ||
        boxB.maxY <= boxA.minY + BOX_EPSILON
      ) {
        continue
      }
      const overlap = polygonClipping.intersection(
        [candidates[left]!.ring],
        [candidates[right]!.ring],
      )
      let overlapArea = 0
      for (const poly of overlap) {
        for (let ringIdx = 0; ringIdx < poly.length; ringIdx++) {
          const ring = poly[ringIdx]!
          let twice = 0
          for (let step = 0; step < ring.length; step++) {
            const cur = ring[step]!
            const nxt = ring[(step + 1) % ring.length]!
            twice += cur[0] * nxt[1] - nxt[0] * cur[1]
          }
          const ringArea = Math.abs(twice) / 2
          overlapArea += ringIdx === 0 ? ringArea : -ringArea
        }
      }
      if (overlapArea > OVERLAP_AREA_EPSILON) {
        adjacency[left]!.push(right)
        adjacency[right]!.push(left)
      }
    }
  }

  const visited = new Uint8Array(candidates.length)
  const geometries: BoardHoleLoopGeometry[] = []

  for (let seed = 0; seed < candidates.length; seed++) {
    if (visited[seed]) continue
    visited[seed] = 1

    if (adjacency[seed]!.length === 0) {
      const nativeGeometry = candidates[seed]!.buildNative()
      if (nativeGeometry) geometries.push(nativeGeometry)
      continue
    }

    const queue = [seed]
    const clusterPolygons: Polygon[] = []
    while (queue.length > 0) {
      const current = queue.shift()!
      clusterPolygons.push([candidates[current]!.ring])
      for (const neighbor of adjacency[current]!) {
        if (!visited[neighbor]) {
          visited[neighbor] = 1
          queue.push(neighbor)
        }
      }
    }

    const [firstPoly, ...restPolys] = clusterPolygons
    const unioned = polygonClipping.union(firstPoly!, ...restPolys)
    for (const poly of unioned) {
      const mergedGeometry = extrudeUnionedHoleRing({
        repo,
        outerRing: poly[0]!,
        zMin,
        zMax,
      })
      if (mergedGeometry) geometries.push(mergedGeometry)
    }
  }

  return geometries
}
