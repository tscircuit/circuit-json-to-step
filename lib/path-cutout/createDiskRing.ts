import type { Ring } from "polygon-clipping"
import type { Point } from "./types"

const JOIN_DISK_SEGMENTS = 24

/** Builds a CCW circular ring used to smoothly join adjacent path segments at an interior vertex. */
export function createDiskRing({
  center,
  radius,
}: {
  center: Point
  radius: number
}): Ring | null {
  if (!(radius > 0)) return null
  return Array.from(
    { length: JOIN_DISK_SEGMENTS },
    (_, i): [number, number] => {
      const angle = (i / JOIN_DISK_SEGMENTS) * Math.PI * 2
      return [
        center.x + radius * Math.cos(angle),
        center.y + radius * Math.sin(angle),
      ]
    },
  )
}
