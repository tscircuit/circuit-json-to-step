import type { PcbCutout, PcbVia } from "circuit-json"
import type { Ring } from "polygon-clipping"
import { getCutoutBoundarySegments } from "../cutout-geometry"
import { getOvalHolePoints } from "../oval-hole-geometry"
import { coordinateOf, getPillGeometry, rotatePoint } from "../pill-geometry"
import { normalizeCounterClockwiseRing } from "./normalize-ccw-ring"
import type { CoordinatePair, HoleOpeningInput } from "./types"

const CURVE_SEGMENTS = 128

export type OpeningSource =
  | { kind: "hole"; hole: HoleOpeningInput }
  | { kind: "via"; via: PcbVia }
  | { kind: "cutout"; cutout: PcbCutout }

export function getOpeningRing(source: OpeningSource): Ring | null {
  if (source.kind === "via") {
    const radius = source.via.hole_diameter / 2
    if (!Number.isFinite(radius) || radius <= 0) return null
    const cx = coordinateOf(source.via.x)
    const cy = coordinateOf(source.via.y)
    const pts: CoordinatePair[] = []
    for (let step = 0; step < CURVE_SEGMENTS; step++) {
      const angle = (step / CURVE_SEGMENTS) * Math.PI * 2
      pts.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)])
    }
    return pts
  }

  if (source.kind === "cutout") {
    const { cutout } = source
    if (cutout.shape === "circle") {
      if (!Number.isFinite(cutout.radius) || cutout.radius <= 0) return null
      const pts: CoordinatePair[] = []
      for (let step = 0; step < CURVE_SEGMENTS; step++) {
        const angle = (step / CURVE_SEGMENTS) * Math.PI * 2
        pts.push([
          cutout.center.x + cutout.radius * Math.cos(angle),
          cutout.center.y + cutout.radius * Math.sin(angle),
        ])
      }
      return pts
    }
    const segments = getCutoutBoundarySegments(cutout)
    if (!segments || segments.length === 0) return null
    const quarterSteps = CURVE_SEGMENTS / 4
    const pts: CoordinatePair[] = []
    for (const seg of segments) {
      if (seg.kind === "line") {
        pts.push([seg.from.x, seg.from.y])
        continue
      }
      for (let step = 0; step < quarterSteps; step++) {
        const angle =
          seg.startAngle +
          ((seg.endAngle - seg.startAngle) * step) / quarterSteps
        pts.push([
          seg.center.x + seg.radius * Math.cos(angle),
          seg.center.y + seg.radius * Math.sin(angle),
        ])
      }
    }
    return normalizeCounterClockwiseRing(pts)
  }

  const { hole } = source
  const holeShape = hole.hole_shape ?? hole.shape
  const isRoundPillDrill =
    (holeShape === "pill" ||
      holeShape === "rotated_pill" ||
      (holeShape === "oval" && hole.type === "pcb_plated_hole")) &&
    typeof hole.hole_width === "number" &&
    typeof hole.hole_height === "number" &&
    hole.hole_width === hole.hole_height

  if (
    holeShape === "circle" ||
    holeShape === "circular_hole_with_rect_pad" ||
    isRoundPillDrill
  ) {
    const diameter = isRoundPillDrill
      ? (hole.hole_width ?? 0)
      : (hole.hole_diameter ?? 0)
    const radius = diameter / 2
    if (!Number.isFinite(radius) || radius <= 0) return null
    const cx = coordinateOf(hole.x) + (hole.hole_offset_x ?? 0)
    const cy = coordinateOf(hole.y) + (hole.hole_offset_y ?? 0)
    const pts: CoordinatePair[] = []
    for (let step = 0; step < CURVE_SEGMENTS; step++) {
      const angle = (step / CURVE_SEGMENTS) * Math.PI * 2
      pts.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)])
    }
    return pts
  }

  if (hole.type === "pcb_hole" && holeShape === "rect") {
    const width = hole.hole_width ?? 0
    const height = hole.hole_height ?? 0
    if (!(width > 0 && height > 0)) return null
    const cx = coordinateOf(hole.x)
    const cy = coordinateOf(hole.y)
    return [
      [cx - width / 2, cy - height / 2],
      [cx + width / 2, cy - height / 2],
      [cx + width / 2, cy + height / 2],
      [cx - width / 2, cy + height / 2],
    ]
  }

  if (hole.type === "pcb_hole" && holeShape === "oval") {
    const ovalPts = getOvalHolePoints({
      type: "pcb_hole",
      pcb_hole_id: "",
      hole_shape: "oval",
      x: coordinateOf(hole.x),
      y: coordinateOf(hole.y),
      hole_width: hole.hole_width ?? 0,
      hole_height: hole.hole_height ?? 0,
    }).map((pt): CoordinatePair => [pt.x, pt.y])
    return normalizeCounterClockwiseRing(ovalPts)
  }

  if (
    holeShape === "rotated_pill" ||
    holeShape === "pill" ||
    (holeShape === "oval" && hole.type === "pcb_plated_hole")
  ) {
    const geom = getPillGeometry(hole)
    if (!(geom.width > 0 && geom.height > 0)) return null
    const halfSteps = CURVE_SEGMENTS / 2
    const localPts: CoordinatePair[] = []
    for (let side = 0; side < 2; side++) {
      for (let step = 0; step <= halfSteps; step++) {
        const angle =
          -Math.PI / 2 + side * Math.PI + (step * Math.PI) / halfSteps
        localPts.push([
          (side === 0 ? geom.straightHalfLength : -geom.straightHalfLength) +
            geom.radius * Math.cos(angle),
          geom.radius * Math.sin(angle),
        ])
      }
    }
    const totalRotation =
      geom.ccwRotationRadians + (geom.isHorizontal ? 0 : Math.PI / 2)
    const worldPts = localPts.map(([lx, ly]): CoordinatePair => {
      const rotated = rotatePoint({
        x: lx,
        y: ly,
        centerX: 0,
        centerY: 0,
        ccwRotationRadians: totalRotation,
      })
      return [geom.centerX + rotated.x, geom.centerY + rotated.y]
    })
    return normalizeCounterClockwiseRing(worldPts)
  }

  return null
}
