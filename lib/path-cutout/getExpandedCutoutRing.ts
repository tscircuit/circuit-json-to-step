import type { Ring } from "polygon-clipping"
import { createSegmentRing } from "./createSegmentRing"
import type { ExpandedCutout } from "./types"

/** Converts an expanded rect or polygon slot cutout into a 2D clipping ring for panel export. */
export function getExpandedCutoutRing(cutout: ExpandedCutout): Ring | null {
  if (cutout.shape === "polygon") {
    if (cutout.points.length < 3) return null
    return cutout.points.map((point): [number, number] => [point.x, point.y])
  }

  const halfLength = cutout.width / 2
  const halfWidth = cutout.height / 2
  const radians = (cutout.rotation * Math.PI) / 180
  const dx = Math.cos(radians) * halfLength
  const dy = Math.sin(radians) * halfLength

  return createSegmentRing({
    from: { x: cutout.center.x - dx, y: cutout.center.y - dy },
    to: { x: cutout.center.x + dx, y: cutout.center.y + dy },
    halfWidth,
    cornerRadius: cutout.corner_radius,
  })
}
