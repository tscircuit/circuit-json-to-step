import type { Ref, Repository } from "stepts"
import {
  type AdvancedFace,
  ClosedShell,
  type EdgeCurve,
  ManifoldSolidBrep,
} from "stepts"
import type { GeneratedSceneSolid } from "../scene-geometry"
import { createVertex } from "../step-brep-utils"
import {
  createPlanarFaceWithNormal,
  type SharedEdgeKey,
} from "./create-planar-face-with-normal"
import type { Point2 } from "./get-stiffener-world-outline"

export interface CreateExtrudedPrismSolidOptions {
  repo: Repository
  outline: Point2[]
  bottomZ: number
  topZ: number
  name: string
}

export function createExtrudedPrismSolid({
  repo,
  outline,
  bottomZ,
  topZ,
  name,
}: CreateExtrudedPrismSolidOptions): GeneratedSceneSolid {
  const bottomVertices = outline.map((pt) =>
    createVertex(repo, { x: pt.x, y: pt.y, z: bottomZ }),
  )
  const topVertices = outline.map((pt) =>
    createVertex(repo, { x: pt.x, y: pt.y, z: topZ }),
  )
  const sharedEdges = new Map<SharedEdgeKey, Ref<EdgeCurve>>()

  const bottomFace = createPlanarFaceWithNormal({
    repo,
    vertices: [...bottomVertices].reverse(),
    normalVec: [0, 0, -1],
    refVec: [1, 0, 0],
    sharedEdges,
  })
  const topFace = createPlanarFaceWithNormal({
    repo,
    vertices: topVertices,
    normalVec: [0, 0, 1],
    refVec: [1, 0, 0],
    sharedEdges,
  })

  const sideFaces: Ref<AdvancedFace>[] = []
  for (let i = 0; i < outline.length; i++) {
    const next = (i + 1) % outline.length
    const p1 = outline[i]!
    const p2 = outline[next]!
    const dx = p2.x - p1.x
    const dy = p2.y - p1.y
    const len = Math.hypot(dx, dy)
    if (len === 0 || len <= 1e-10) continue

    const invLen = 1 / len
    sideFaces.push(
      createPlanarFaceWithNormal({
        repo,
        vertices: [
          bottomVertices[i]!,
          bottomVertices[next]!,
          topVertices[next]!,
          topVertices[i]!,
        ],
        normalVec: [dy * invLen, -dx * invLen, 0],
        refVec: [dx * invLen, dy * invLen, 0],
        sharedEdges,
      }),
    )
  }

  const allFaces = [bottomFace, topFace, ...sideFaces]
  const shell = repo.add(new ClosedShell("", allFaces))
  const solid = repo.add(new ManifoldSolidBrep(name, shell))
  return {
    solid,
    styleTargets: [solid],
    styledItems: [],
    usesIntrinsicFaceStyles: false,
  }
}
