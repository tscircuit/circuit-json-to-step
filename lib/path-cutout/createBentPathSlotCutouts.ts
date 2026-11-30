import polygonClipping, { type Polygon } from "polygon-clipping"
import { createDiskRing } from "./createDiskRing"
import { createSegmentRing } from "./createSegmentRing"
import type { ExpandedPolygonCutout, Point } from "./types"

/** Unions segments and interior vertex join disks of a multi-segment polyline into polygon cutouts. */
export function createBentPathSlotCutouts({
  points,
  slotWidth,
  slotCornerRadius,
}: {
  points: Point[]
  slotWidth: number
  slotCornerRadius?: number
}): ExpandedPolygonCutout[] {
  if (points.length < 3 || !(slotWidth > 0)) return []

  const halfWidth = slotWidth / 2
  const radius =
    typeof slotCornerRadius === "number" && Number.isFinite(slotCornerRadius)
      ? Math.max(slotCornerRadius, 0)
      : 0

  const pieces: Polygon[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const ring = createSegmentRing({
      from: points[i]!,
      to: points[i + 1]!,
      halfWidth,
      cornerRadius: radius,
    })
    if (ring) {
      pieces.push([ring])
    }
  }

  for (let i = 1; i < points.length - 1; i++) {
    const disk = createDiskRing({
      center: points[i]!,
      radius: halfWidth,
    })
    if (disk) {
      pieces.push([disk])
    }
  }

  if (pieces.length === 0) return []

  const merged =
    pieces.length === 1
      ? [pieces[0]!]
      : polygonClipping.union(pieces[0]!, ...pieces.slice(1))

  const result: ExpandedPolygonCutout[] = []
  for (const polygon of merged) {
    const outerRing = polygon[0]
    if (!outerRing || outerRing.length < 4) continue
    const first = outerRing[0]!
    const last = outerRing[outerRing.length - 1]!
    const openRing =
      first[0] === last[0] && first[1] === last[1]
        ? outerRing.slice(0, -1)
        : outerRing
    if (openRing.length < 3) continue
    result.push({
      shape: "polygon",
      points: openRing.map(([x, y]) => ({ x, y })),
    })
  }

  return result
}
