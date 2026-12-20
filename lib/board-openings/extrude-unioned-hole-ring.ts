import type { Ring } from "polygon-clipping"
import type { AdvancedFace, EdgeCurve, Ref, Repository } from "stepts"
import {
  createFaceFromVertices,
  createLoopFromVertices,
  createVertex,
} from "../step-brep-utils"
import { normalizeCounterClockwiseRing } from "./normalize-ccw-ring"
import type { BoardHoleLoopGeometry, EdgePairKey } from "./types"

export function extrudeUnionedHoleRing(params: {
  repo: Repository
  outerRing: Ring
  zMin: number
  zMax: number
}): BoardHoleLoopGeometry | null {
  const { repo, outerRing, zMin, zMax } = params
  const ccwRing = normalizeCounterClockwiseRing(outerRing)
  if (!ccwRing) return null

  const clockwisePts = [...ccwRing].reverse()
  const bottomVertices = clockwisePts.map(([px, py]) =>
    createVertex(repo, { x: px, y: py, z: zMin }),
  )
  const topVertices = clockwisePts.map(([px, py]) =>
    createVertex(repo, { x: px, y: py, z: zMax }),
  )
  const sharedEdges = new Map<EdgePairKey, Ref<EdgeCurve>>()

  const bottomLoop = createLoopFromVertices(
    repo,
    [...bottomVertices].reverse(),
    sharedEdges,
  )
  const topLoop = createLoopFromVertices(repo, topVertices, sharedEdges)
  const wallFaces: Ref<AdvancedFace>[] = []

  for (let step = 0; step < bottomVertices.length; step++) {
    const nextStep = (step + 1) % bottomVertices.length
    wallFaces.push(
      createFaceFromVertices(
        repo,
        [
          bottomVertices[step]!,
          bottomVertices[nextStep]!,
          topVertices[nextStep]!,
          topVertices[step]!,
        ],
        sharedEdges,
      ),
    )
  }

  return { bottomLoop, topLoop, wallFaces }
}
