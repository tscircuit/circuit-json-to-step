import polygonClipping, { type Polygon, type Ring } from "polygon-clipping"
import {
  ClosedShell,
  ManifoldSolidBrep,
  type AdvancedFace,
  type EdgeCurve,
  type Ref,
  type Repository,
} from "stepts"
import { createFaceFromVertices, createVertex } from "./step-brep-utils"
import { coordinateOf, getPillGeometry, rotatePoint } from "./pill-geometry"
import { getOvalHolePoints } from "./oval-hole-geometry"
import { getCutoutRing } from "./cutout-geometry"

type Point = [number, number]

/**
 * Segments used to approximate circles and arcs as polygon rings when
 * openings must be unioned. 128 segments keep the area error of a
 * circle under 0.05%, far below the error crossing bounds produce.
 */
const CIRCLE_SEGMENTS = 128

function circleRing(centerX: number, centerY: number, radius: number): Ring {
  return Array.from({ length: CIRCLE_SEGMENTS }, (_, i): Point => {
    const angle = (i / CIRCLE_SEGMENTS) * Math.PI * 2
    return [
      centerX + radius * Math.cos(angle),
      centerY + radius * Math.sin(angle),
    ]
  })
}

function rectRing(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
): Ring {
  const halfWidth = width / 2
  const halfHeight = height / 2
  return [
    [centerX - halfWidth, centerY - halfHeight],
    [centerX + halfWidth, centerY - halfHeight],
    [centerX + halfWidth, centerY + halfHeight],
    [centerX - halfWidth, centerY + halfHeight],
  ]
}

/** Capsule outline of a pill drill, mirroring the panel exporter's ring. */
function capsuleRing(hole: any): Ring {
  const geom = getPillGeometry(hole)
  const points: Point[] = []
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= CIRCLE_SEGMENTS / 2; i++) {
      const angle =
        -Math.PI / 2 + side * Math.PI + (i * Math.PI * 2) / CIRCLE_SEGMENTS
      points.push([
        (side === 0 ? geom.straightHalfLength : -geom.straightHalfLength) +
          geom.radius * Math.cos(angle),
        geom.radius * Math.sin(angle),
      ])
    }
  }
  const rotation =
    geom.ccwRotationRadians + (geom.isHorizontal ? 0 : Math.PI / 2)
  return points.map(([a, b]): Point => {
    const point = rotatePoint({
      x: a,
      y: b,
      centerX: 0,
      centerY: 0,
      ccwRotationRadians: rotation,
    })
    return [geom.centerX + point.x, geom.centerY + point.y]
  })
}

/**
 * 2D ring for one board opening (hole, through via, or internal cutout),
 * or null when the opening has no usable area. Mirrors the shape routing
 * in the PCB exporter so the ring matches the native geometry it stands
 * in for.
 */
export function getOpeningRing(opening: any): Ring | null {
  if (opening.type === "pcb_cutout") {
    return getCutoutRing(opening)
  }

  const shape = opening.hole_shape ?? opening.shape
  const x = coordinateOf(opening.x) + (opening.hole_offset_x ?? 0)
  const y = coordinateOf(opening.y) + (opening.hole_offset_y ?? 0)
  const isRoundPillDrill =
    (shape === "pill" ||
      shape === "rotated_pill" ||
      (shape === "oval" && opening.type === "pcb_plated_hole")) &&
    "hole_width" in opening &&
    "hole_height" in opening &&
    opening.hole_width === opening.hole_height

  if (
    opening.type === "pcb_via" ||
    shape === "circle" ||
    shape === "circular_hole_with_rect_pad" ||
    isRoundPillDrill
  ) {
    const diameter = isRoundPillDrill
      ? opening.hole_width
      : opening.hole_diameter
    if (typeof diameter !== "number" || !(diameter > 0)) return null
    return circleRing(x, y, diameter / 2)
  }
  if (opening.type === "pcb_hole" && opening.hole_shape === "rect") {
    if (!(opening.hole_width > 0) || !(opening.hole_height > 0)) return null
    return rectRing(x, y, opening.hole_width, opening.hole_height)
  }
  if (opening.type === "pcb_hole" && opening.hole_shape === "oval") {
    return getOvalHolePoints(opening).map(({ x, y }): Point => [x, y])
  }
  if (
    shape === "rotated_pill" ||
    shape === "pill" ||
    (shape === "oval" && opening.type === "pcb_plated_hole")
  ) {
    return capsuleRing(opening)
  }
  return null
}

function ringBounds(ring: Ring) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const [x, y] of ring) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return { minX, minY, maxX, maxY }
}

/**
 * True when per-opening face bounds would cross: two openings overlap
 * each other, or an opening crosses (or misses) the board outline.
 * Crossing bounds make OCCT triangulate the top/bottom faces across
 * the intersection, silently removing the wrong volume, so those
 * boards are rebuilt from a 2D difference instead.
 */
export function openingsNeedUnion(outline: Ring, rings: Ring[]): boolean {
  const outlinePolygon: Polygon = [outline]
  for (const ring of rings) {
    if (polygonClipping.difference([ring], outlinePolygon).length > 0) {
      return true
    }
    // An opening that touches the outline (tangent hole, or a cutout
    // spanning the board) leaves bounds sharing boundary points or
    // splits the board; both need the difference construction.
    const remaining = polygonClipping.difference(outlinePolygon, [ring])
    if (remaining.length !== 1) return true
    const outer = remaining[0]![0]!
    const seen = new Set<string>()
    for (const [x, y] of outer.slice(0, -1)) {
      const key = `${x.toFixed(9)},${y.toFixed(9)}`
      if (seen.has(key)) return true
      seen.add(key)
    }
  }
  const bounds = rings.map(ringBounds)
  for (let i = 0; i < rings.length; i++) {
    for (let j = i + 1; j < rings.length; j++) {
      const a = bounds[i]!
      const b = bounds[j]!
      if (
        a.maxX < b.minX ||
        b.maxX < a.minX ||
        a.maxY < b.minY ||
        b.maxY < a.minY
      ) {
        continue
      }
      if (polygonClipping.intersection([rings[i]!], [rings[j]!]).length > 0) {
        return true
      }
    }
  }
  return false
}

/**
 * Builds board solids by subtracting every opening ring from the
 * outline in 2D and extruding the resulting loops, the same
 * construction the panel exporter uses. A difference can split the
 * board, so this returns one solid per remaining polygon.
 */
export function buildBoardSolidsFromDifference({
  repo,
  outline,
  rings,
  zMin,
  zMax,
  name,
}: {
  repo: Repository
  outline: Ring
  rings: Ring[]
  zMin: number
  zMax: number
  name: string
}): { solids: Ref<ManifoldSolidBrep>[]; faces: Ref<AdvancedFace>[] } {
  const polygons = rings.length
    ? polygonClipping.difference([outline], ...rings.map((ring) => [ring]))
    : [[outline]]

  const solids: Ref<ManifoldSolidBrep>[] = []
  const faces: Ref<AdvancedFace>[] = []

  for (const polygon of polygons) {
    const loops = polygon.map((ring) => {
      const first = ring[0]!
      const last = ring[ring.length - 1]!
      const points =
        first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring
      return {
        bottom: points.map(([x, y]) => createVertex(repo, { x, y, z: zMin })),
        top: points.map(([x, y]) => createVertex(repo, { x, y, z: zMax })),
      }
    })
    const edges = new Map<string, Ref<EdgeCurve>>()
    const polygonFaces = [
      createFaceFromVertices(
        repo,
        [...loops[0]!.bottom].reverse(),
        edges,
        loops.slice(1).map((loop) => [...loop.bottom].reverse()),
      ),
      createFaceFromVertices(
        repo,
        loops[0]!.top,
        edges,
        loops.slice(1).map((loop) => loop.top),
      ),
    ]
    for (const loop of loops) {
      for (let i = 0; i < loop.top.length; i++) {
        const next = (i + 1) % loop.top.length
        polygonFaces.push(
          createFaceFromVertices(
            repo,
            [
              loop.bottom[i]!,
              loop.bottom[next]!,
              loop.top[next]!,
              loop.top[i]!,
            ],
            edges,
          ),
        )
      }
    }
    const shell = repo.add(new ClosedShell("", polygonFaces))
    solids.push(repo.add(new ManifoldSolidBrep(name, shell)))
    faces.push(...polygonFaces)
  }

  return { solids, faces }
}
