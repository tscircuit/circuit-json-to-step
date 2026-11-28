import type { PcbCutoutRect } from "circuit-json"
import type { Ring } from "polygon-clipping"
import { rotatePoint } from "./pill-geometry"

const QUARTER_ARC_SEGMENTS = 16

export function getPanelRectCutoutRing(cutout: PcbCutoutRect): Ring {
  const halfWidth = cutout.width / 2,
    halfHeight = cutout.height / 2,
    radius = Math.min(
      Math.max(cutout.corner_radius ?? 0, 0),
      halfWidth,
      halfHeight,
    ),
    insetX = halfWidth - radius,
    insetY = halfHeight - radius,
    ccwRotationRadians = ((cutout.rotation ?? 0) * Math.PI) / 180,
    cornerCenters: readonly [number, number][] = [
      [insetX, insetY],
      [-insetX, insetY],
      [-insetX, -insetY],
      [insetX, -insetY],
    ],
    ring: Ring = []

  for (let corner = 0; corner < 4; corner++) {
    const cornerCenter = cornerCenters[corner]!,
      cornerX = cornerCenter[0],
      cornerY = cornerCenter[1],
      startAngle = (corner * Math.PI) / 2,
      steps = radius > 1e-9 ? QUARTER_ARC_SEGMENTS : 0
    for (let step = 0; step <= steps; step++) {
      const angle = startAngle + (step * Math.PI) / (2 * QUARTER_ARC_SEGMENTS),
        localX = radius > 1e-9 ? cornerX + radius * Math.cos(angle) : cornerX,
        localY = radius > 1e-9 ? cornerY + radius * Math.sin(angle) : cornerY,
        world = rotatePoint({
          x: cutout.center.x + localX,
          y: cutout.center.y + localY,
          centerX: cutout.center.x,
          centerY: cutout.center.y,
          ccwRotationRadians,
        }),
        previous = ring[ring.length - 1]
      if (
        !previous ||
        Math.hypot(world.x - previous[0], world.y - previous[1]) > 1e-9
      ) {
        ring.push([world.x, world.y])
      }
    }
  }

  if (ring.length > 1) {
    const first = ring[0]!,
      last = ring[ring.length - 1]!
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9) {
      ring.pop()
    }
  }

  return ring
}
