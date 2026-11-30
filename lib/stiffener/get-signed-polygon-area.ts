import type { Point2 } from "./get-stiffener-world-outline"

export function getSignedPolygonArea(points: Point2[]): number {
  let area2 = 0
  for (let i = 0; i < points.length; i++) {
    const curr = points[i]!
    const next = points[(i + 1) % points.length]!
    area2 += curr.x * next.y - next.x * curr.y
  }
  return area2 / 2
}
