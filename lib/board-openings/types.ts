import type { Ring } from "polygon-clipping"
import type { AdvancedFace, EdgeLoop, Ref } from "stepts"
import type { PillHole } from "../pill-geometry"

export type EdgePairKey = string
export type CoordinatePair = [number, number]

export interface BoardHoleLoopGeometry {
  bottomLoop: Ref<EdgeLoop>
  topLoop: Ref<EdgeLoop>
  wallFaces: Ref<AdvancedFace>[]
}

export interface BoardOpeningCandidate {
  ring: Ring
  buildNative: () => BoardHoleLoopGeometry | null
}

export interface HoleOpeningInput extends PillHole {
  type: "pcb_hole" | "pcb_plated_hole"
  hole_shape?: string
  shape?: string
  hole_diameter?: number
}
