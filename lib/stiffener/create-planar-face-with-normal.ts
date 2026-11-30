import type { Ref, Repository } from "stepts"
import {
  AdvancedFace,
  Axis2Placement3D,
  Direction,
  type EdgeCurve,
  FaceOuterBound,
  Plane,
  type VertexPoint,
} from "stepts"
import { createLoopFromVertices } from "../step-brep-utils"

export type SharedEdgeKey = string

export interface CreatePlanarFaceWithNormalOptions {
  repo: Repository
  vertices: Ref<VertexPoint>[]
  normalVec: [number, number, number]
  refVec: [number, number, number]
  sharedEdges: Map<SharedEdgeKey, Ref<EdgeCurve>>
}

export function createPlanarFaceWithNormal({
  repo,
  vertices,
  normalVec,
  refVec,
  sharedEdges,
}: CreatePlanarFaceWithNormalOptions): Ref<AdvancedFace> {
  const loop = createLoopFromVertices(repo, vertices, sharedEdges)
  const origin = vertices[0]!.resolve(repo).pnt
  const normal = repo.add(
    new Direction("", normalVec[0], normalVec[1], normalVec[2]),
  )
  const refDir = repo.add(new Direction("", refVec[0], refVec[1], refVec[2]))
  const placement = repo.add(new Axis2Placement3D("", origin, normal, refDir))
  const plane = repo.add(new Plane("", placement))
  return repo.add(
    new AdvancedFace(
      "",
      [repo.add(new FaceOuterBound("", loop, true))],
      plane,
      true,
    ),
  )
}
