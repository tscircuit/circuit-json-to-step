import type { ExpandedRectCutout, Point } from "./types"

const LENGTH_EPSILON = 1e-6

/** Converts a single straight path segment into an oriented (optionally rounded) rect cutout. */
export function createStraightPathSlotCutout({
  from,
  to,
  slotWidth,
  slotCornerRadius,
}: {
  from: Point
  to: Point
  slotWidth: number
  slotCornerRadius?: number
}): ExpandedRectCutout | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length <= LENGTH_EPSILON || !(slotWidth > 0)) return null

  const rawRadius =
    typeof slotCornerRadius === "number" && Number.isFinite(slotCornerRadius)
      ? Math.max(slotCornerRadius, 0)
      : 0

  return {
    shape: "rect",
    center: {
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2,
    },
    width: length,
    height: slotWidth,
    rotation: (Math.atan2(dy, dx) * 180) / Math.PI,
    corner_radius: Math.min(rawRadius, length / 2, slotWidth / 2),
  }
}
