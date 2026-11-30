import type { Point } from "./types"

const DUPLICATE_EPSILON = 1e-6

/** Validates finite route points and collapses consecutive duplicates. */
export function cleanPathRoute(route: Point[]): Point[] {
  if (route.length < 2) return []

  const cleaned: Point[] = []
  for (const point of route) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return []
    }
    const prev = cleaned[cleaned.length - 1]
    if (
      !prev ||
      Math.hypot(point.x - prev.x, point.y - prev.y) > DUPLICATE_EPSILON
    ) {
      cleaned.push({ x: point.x, y: point.y })
    }
  }

  return cleaned.length >= 2 ? cleaned : []
}
