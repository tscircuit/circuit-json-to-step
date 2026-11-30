import { cleanPathRoute } from "./cleanPathRoute"
import { createBentPathSlotCutouts } from "./createBentPathSlotCutouts"
import { createStraightPathSlotCutout } from "./createStraightPathSlotCutout"
import { slicePathCutoutPolyline } from "./slicePathCutoutPolyline"
import type { ExpandedCutout, PathCutoutLike } from "./types"

/** Expands a path pcb_cutout into one or more rect/polygon cutouts for board and panel clipping. */
export function expandPathCutout(cutout: PathCutoutLike): ExpandedCutout[] {
  const slotWidth = cutout.slot_width
  if (
    typeof slotWidth !== "number" ||
    !Number.isFinite(slotWidth) ||
    !(slotWidth > 0)
  ) {
    return []
  }

  if (!Array.isArray(cutout.route)) return []

  const cleanedRoute = cleanPathRoute(cutout.route)
  if (cleanedRoute.length < 2) return []

  const dashes = slicePathCutoutPolyline({
    points: cleanedRoute,
    slotLength: cutout.slot_length,
    spaceBetweenSlots: cutout.space_between_slots,
  })

  const expanded: ExpandedCutout[] = []
  for (const dash of dashes) {
    if (dash.length === 2) {
      const rect = createStraightPathSlotCutout({
        from: dash[0]!,
        to: dash[1]!,
        slotWidth,
        slotCornerRadius: cutout.slot_corner_radius,
      })
      if (rect) expanded.push(rect)
    } else if (dash.length >= 3) {
      expanded.push(
        ...createBentPathSlotCutouts({
          points: dash,
          slotWidth,
          slotCornerRadius: cutout.slot_corner_radius,
        }),
      )
    }
  }

  return expanded
}
