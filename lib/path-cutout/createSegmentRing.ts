import type { Ring } from "polygon-clipping"
import type { Point } from "./types"

const ARC_SEGMENTS_PER_QUARTER = 8
const LENGTH_EPSILON = 1e-6

/** Builds a CCW 2D ring for a single straight path segment, optionally with rounded corners. */
export function createSegmentRing({
  from,
  to,
  halfWidth,
  cornerRadius,
}: {
  from: Point
  to: Point
  halfWidth: number
  cornerRadius: number
}): Ring | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length === 0 || length <= LENGTH_EPSILON || !(halfWidth > 0)) return null

  const halfLength = length / 2
  const radius = Math.min(Math.max(cornerRadius, 0), halfLength, halfWidth)
  const centerX = (from.x + to.x) / 2
  const centerY = (from.y + to.y) / 2
  const cos = dx / length
  const sin = dy / length

  if (radius <= 1e-9) {
    const localCorners: [number, number][] = [
      [halfLength, -halfWidth],
      [halfLength, halfWidth],
      [-halfLength, halfWidth],
      [-halfLength, -halfWidth],
    ]
    return localCorners.map(([lx, ly]): [number, number] => [
      centerX + lx * cos - ly * sin,
      centerY + lx * sin + ly * cos,
    ])
  }

  const insetX = halfLength - radius
  const insetY = halfWidth - radius
  const cornerCenters: [number, number][] = [
    [insetX, insetY],
    [-insetX, insetY],
    [-insetX, -insetY],
    [insetX, -insetY],
  ]

  const ring: Ring = []
  for (let corner = 0; corner < 4; corner++) {
    const [cx, cy] = cornerCenters[corner]!
    const startAngle = (corner * Math.PI) / 2
    for (let step = 0; step <= ARC_SEGMENTS_PER_QUARTER; step++) {
      const angle =
        startAngle + ((Math.PI / 2) * step) / ARC_SEGMENTS_PER_QUARTER
      const lx = cx + radius * Math.cos(angle)
      const ly = cy + radius * Math.sin(angle)
      const wx = centerX + lx * cos - ly * sin
      const wy = centerY + lx * sin + ly * cos
      const prev = ring[ring.length - 1]
      if (!prev || Math.hypot(wx - prev[0], wy - prev[1]) > 1e-9) {
        ring.push([wx, wy])
      }
    }
  }

  return ring.length >= 3 ? ring : null
}
