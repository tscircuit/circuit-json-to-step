import type { PcbStiffener } from "circuit-json"
import { getSignedPolygonArea } from "./get-signed-polygon-area"

export interface Point2 {
  x: number
  y: number
}

const POINT_EPSILON = 1e-9
const AREA_EPSILON = 1e-9

export function getStiffenerWorldOutline(
  stiffener: PcbStiffener,
  boardCenter: Point2,
): Point2[] | null {
  if (!Number.isFinite(boardCenter.x) || !Number.isFinite(boardCenter.y)) {
    return null
  }

  let rawPoints: Point2[]
  if (stiffener.shape === "rect") {
    const cx = stiffener.center?.x
    const cy = stiffener.center?.y
    const width = stiffener.width
    const height = stiffener.height
    const rotationDeg = stiffener.rotation ?? 0
    if (
      !Number.isFinite(cx) ||
      !Number.isFinite(cy) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(rotationDeg) ||
      width <= 0 ||
      height <= 0
    ) {
      return null
    }
    const rad = (rotationDeg * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const halfW = width / 2
    const halfH = height / 2
    const corners: [number, number][] = [
      [-halfW, -halfH],
      [halfW, -halfH],
      [halfW, halfH],
      [-halfW, halfH],
    ]
    rawPoints = corners.map(([lx, ly]) => ({
      x: boardCenter.x + cx + lx * cos - ly * sin,
      y: boardCenter.y + cy + lx * sin + ly * cos,
    }))
  } else if (stiffener.shape === "polygon") {
    if (!Array.isArray(stiffener.outline) || stiffener.outline.length < 3) {
      return null
    }
    rawPoints = []
    for (const pt of stiffener.outline) {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        return null
      }
      rawPoints.push({
        x: boardCenter.x + pt.x,
        y: boardCenter.y + pt.y,
      })
    }
  } else {
    return null
  }

  const deduped: Point2[] = []
  for (const pt of rawPoints) {
    const prev = deduped.at(-1)
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) <= POINT_EPSILON) {
      continue
    }
    deduped.push(pt)
  }
  while (
    deduped.length > 1 &&
    Math.hypot(
      deduped[0]!.x - deduped.at(-1)!.x,
      deduped[0]!.y - deduped.at(-1)!.y,
    ) <= POINT_EPSILON
  ) {
    deduped.pop()
  }

  if (deduped.length < 3) return null

  const signedArea = getSignedPolygonArea(deduped)
  if (!Number.isFinite(signedArea) || Math.abs(signedArea) <= AREA_EPSILON) {
    return null
  }

  return signedArea < 0 ? deduped.reverse() : deduped
}
