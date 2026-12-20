import type {
  PcbCutout,
  PcbHole,
  PcbHoleRect,
  PcbPlatedHole,
  PcbVia,
} from "circuit-json"
import type { Direction, Ref, Repository } from "stepts"
import { createCircularHoleGeometry } from "../circular-hole-geometry"
import {
  createHoleGeometryFromSegments,
  getCutoutBoundarySegments,
} from "../cutout-geometry"
import { getOvalHolePoints } from "../oval-hole-geometry"
import { createPillHoleGeometry } from "../pill-geometry"
import { createRectangularHoleGeometry } from "../rectangular-hole-geometry"
import { buildMergedBoardOpenings } from "./build-merged-board-openings"
import { getOpeningRing } from "./get-opening-ring"
import type {
  BoardHoleLoopGeometry,
  BoardOpeningCandidate,
  HoleOpeningInput,
} from "./types"

type RuntimeBoardHole = (PcbHole | PcbPlatedHole) & HoleOpeningInput

export function collectBoardHoleGeometries(params: {
  repo: Repository
  holes: RuntimeBoardHole[]
  throughVias: PcbVia[]
  internalCutouts: PcbCutout[]
  zMin: number
  zMax: number
  zDir: Ref<Direction>
}): BoardHoleLoopGeometry[] {
  const { repo, holes, throughVias, internalCutouts, zMin, zMax, zDir } = params
  const candidates: BoardOpeningCandidate[] = []

  for (const hole of holes) {
    const holeRing = getOpeningRing({ kind: "hole", hole })
    if (!holeRing) continue
    const holeShape = hole.hole_shape ?? hole.shape
    const isRoundPillDrill =
      (holeShape === "pill" ||
        holeShape === "rotated_pill" ||
        (holeShape === "oval" && hole.type === "pcb_plated_hole")) &&
      typeof hole.hole_width === "number" &&
      typeof hole.hole_height === "number" &&
      hole.hole_width === hole.hole_height

    candidates.push({
      ring: holeRing,
      buildNative: () => {
        if (
          holeShape === "circle" ||
          holeShape === "circular_hole_with_rect_pad" ||
          isRoundPillDrill
        ) {
          return createCircularHoleGeometry({
            repo,
            hole: isRoundPillDrill
              ? { ...hole, hole_diameter: hole.hole_width }
              : hole,
            zMin,
            zMax,
            zDir,
          })
        }
        if (hole.type === "pcb_hole" && holeShape === "rect") {
          return createRectangularHoleGeometry({
            repo,
            hole: hole as PcbHoleRect,
            zMin,
            zMax,
          })
        }
        if (hole.type === "pcb_hole" && holeShape === "oval") {
          return createHoleGeometryFromSegments({
            repo,
            segments: getCutoutBoundarySegments({
              shape: "polygon",
              points: getOvalHolePoints(
                hole as Extract<PcbHole, { hole_shape: "oval" }>,
              ),
            })!,
            zMin,
            zMax,
          })
        }
        if (
          holeShape === "rotated_pill" ||
          holeShape === "pill" ||
          (holeShape === "oval" && hole.type === "pcb_plated_hole")
        ) {
          return createPillHoleGeometry({
            repo,
            hole,
            zMin,
            zMax,
            zDir,
          })
        }
        return null
      },
    })
  }

  for (const via of throughVias) {
    const viaRing = getOpeningRing({ kind: "via", via })
    if (!viaRing) continue
    candidates.push({
      ring: viaRing,
      buildNative: () =>
        createCircularHoleGeometry({
          repo,
          hole: via,
          zMin,
          zMax,
          zDir,
        }),
    })
  }

  for (const cutout of internalCutouts) {
    const cutoutRing = getOpeningRing({ kind: "cutout", cutout })
    if (!cutoutRing) continue
    candidates.push({
      ring: cutoutRing,
      buildNative: () => {
        if (cutout.shape === "circle") {
          return createCircularHoleGeometry({
            repo,
            hole: {
              x: cutout.center.x,
              y: cutout.center.y,
              hole_diameter: cutout.radius * 2,
            },
            zMin,
            zMax,
            zDir,
          })
        }
        const segments = getCutoutBoundarySegments(cutout)
        if (!segments?.length) return null
        return createHoleGeometryFromSegments({
          repo,
          segments,
          zMin,
          zMax,
        })
      },
    })
  }

  return buildMergedBoardOpenings({ repo, candidates, zMin, zMax })
}
