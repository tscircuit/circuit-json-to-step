import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import {
  ManifoldSolidBrep,
  Plane,
  parseRepository,
  type Repository,
} from "stepts"
import { circuitJsonToStep } from "../../../lib"
import { applyCutoutsToBoardOutline } from "../../../lib/cutout-geometry"
import realAltiumFixture from "../../fixtures/plated-hole-offset-real.json"
import { importStepWithOcct } from "../../utils/occt/importer"
import { readBoardShell } from "../bottom-face-winding/read-board-shell"

type Point2 = { x: number; y: number }
type Point3 = { x: number; y: number; z: number }

function signedArea2D(points: Point2[]): number {
  let area2 = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    area2 += a.x * b.y - b.x * a.y
  }
  return area2 / 2
}

/**
 * Compute Newell normal of a 3D polygon loop. For a planar loop wound CCW
 * around its outward normal, this points in the same direction as the face's
 * outward plane normal.
 */
function newellNormal(loop: Point3[]): Point3 {
  let nx = 0
  let ny = 0
  let nz = 0
  for (let i = 0; i < loop.length; i++) {
    const curr = loop[i]!
    const next = loop[(i + 1) % loop.length]!
    nx += (curr.y - next.y) * (curr.z + next.z)
    ny += (curr.z - next.z) * (curr.x + next.x)
    nz += (curr.x - next.x) * (curr.y + next.y)
  }
  return { x: nx, y: ny, z: nz }
}

/**
 * Signed volume of a closed planar polyhedral shell via the divergence theorem:
 * V = (1/6) * sum_faces (p0 . (2 * A_face)), where newellNormal(loop) = 2 * A_face.
 * Positive for an outward-oriented closed shell, negative for an inside-out shell.
 */
function closedShellSignedVolume(faces: { loop: Point3[] }[]): number {
  let volume6 = 0
  for (const face of faces) {
    const origin = face.loop[0]!
    const area2Vec = newellNormal(face.loop)
    volume6 +=
      origin.x * area2Vec.x + origin.y * area2Vec.y + origin.z * area2Vec.z
  }
  return volume6 / 6
}

/** Read outer loops and plane normals of every planar face on the board solid. */
function readPlanarFaceOrientations(step: string) {
  const repo: Repository = parseRepository(step)
  const solid = repo
    .entries()
    .map(([, entity]) => entity)
    .find((entity) => entity instanceof ManifoldSolidBrep) as ManifoldSolidBrep

  const planarFaces: {
    normal: Point3
    loop: Point3[]
  }[] = []

  for (const face of solid.outer
    .resolve(repo)
    .faces.map((f) => f.resolve(repo))) {
    const surface = face.surface.resolve(repo)
    if (!(surface instanceof Plane)) continue
    const axis = surface.placement.resolve(repo).axis!.resolve(repo)
    const sign = face.sameSense ? 1 : -1
    const normal = {
      x: axis.dx * sign,
      y: axis.dy * sign,
      z: axis.dz * sign,
    }
    const [outer] = face.bounds.map((bound) => bound.resolve(repo))
    const oriented = outer!.bound
      .resolve(repo)
      .edges.map((e) => e.resolve(repo))
    const ordered = outer!.sameSense ? oriented : [...oriented].reverse()
    const loop: Point3[] = ordered.map((use) => {
      const forward = use.orientation === outer!.sameSense
      const edge = use.edge.resolve(repo)
      const start = (forward ? edge.start : edge.end).resolve(repo)
      const { x, y, z } = start.pnt.resolve(repo)
      return { x, y, z }
    })
    planarFaces.push({ normal, loop })
  }

  return planarFaces
}

test("clockwise pcb_board outlines export with outward normals and positive shell volume", async () => {
  // Real Altium board from test/fixtures/plated-hole-offset-real.json has a
  // clockwise outline (area = -9600 mm^2).
  const altiumBoard = (realAltiumFixture as CircuitJson).find(
    (item) => item.type === "pcb_board",
  )!
  expect(signedArea2D(altiumBoard.outline!)).toBeLessThan(0)

  // 1. Real Altium board alone (both export modes)
  for (const exportMode of ["pcb", "assembly"] as const) {
    const step = await circuitJsonToStep([altiumBoard], { exportMode })
    const { faces, inconsistentEdges } = readBoardShell(step)

    expect(inconsistentEdges).toEqual([])

    const top = faces.find((face) => face.normal === "+Z")!
    const bottom = faces.find((face) => face.normal === "-Z")!
    // Top face loop must wind CCW viewed from +Z; bottom must wind CW in XY
    // (CCW viewed from -Z).
    expect(signedArea2D(top.loop)).toBeGreaterThan(0)
    expect(signedArea2D(bottom.loop)).toBeLessThan(0)

    // Side faces must point outward away from the board interior, not inward.
    const leftWall = faces.find(
      (face) =>
        face.normal !== "+Z" &&
        face.normal !== "-Z" &&
        face.loop.every((p) => Math.abs(p.x - 20.1168) < 1e-3),
    )!
    const rightWall = faces.find(
      (face) =>
        face.normal !== "+Z" &&
        face.normal !== "-Z" &&
        face.loop.every((p) => Math.abs(p.x - 142.0368) < 1e-3),
    )!
    expect(leftWall.normal).toBe("-X")
    expect(rightWall.normal).toBe("+X")

    // Raw STEP shell volume (without OCCT healing) must be positive.
    expect(closedShellSignedVolume(faces)).toBeCloseTo(121.92 * 78.74 * 1.6, 1)
    expect((await importStepWithOcct(step)).success).toBe(true)
  }

  // 2. Real Altium board WITH its 4 plated holes: top/bottom outer loops and
  // side walls must stay outward-oriented alongside the drilled holes.
  const fullStep = await circuitJsonToStep(
    structuredClone(realAltiumFixture) as CircuitJson,
    { exportMode: "pcb" },
  )
  const fullPlanarFaces = readPlanarFaceOrientations(fullStep)
  for (const face of fullPlanarFaces) {
    const loopNormal = newellNormal(face.loop)
    const dot =
      loopNormal.x * face.normal.x +
      loopNormal.y * face.normal.y +
      loopNormal.z * face.normal.z
    expect(dot).toBeGreaterThan(0)
  }

  // 3. Concave (L-shaped) clockwise board outline in both export modes
  const concaveCwOutline: Point2[] = [
    { x: 0, y: 0 },
    { x: 0, y: 30 },
    { x: 20, y: 30 },
    { x: 20, y: 15 },
    { x: 40, y: 15 },
    { x: 40, y: 0 },
  ]
  expect(signedArea2D(concaveCwOutline)).toBeLessThan(0)
  const concaveCircuit: CircuitJson = [
    {
      ...altiumBoard,
      width: 40,
      height: 30,
      center: { x: 20, y: 15 },
      thickness: 1.6,
      outline: concaveCwOutline,
    },
  ]
  for (const exportMode of ["pcb", "assembly"] as const) {
    const step = await circuitJsonToStep(concaveCircuit, { exportMode })
    const { faces, inconsistentEdges } = readBoardShell(step)
    expect(inconsistentEdges).toEqual([])
    const expectedLShapeArea = 40 * 15 + 20 * 15 // 900 mm^2
    expect(closedShellSignedVolume(faces)).toBeCloseTo(
      expectedLShapeArea * 1.6,
      1,
    )
    expect((await importStepWithOcct(step)).success).toBe(true)
  }

  // 4. Direct applyCutoutsToBoardOutline call with a clockwise outline and no
  // edge cutouts must also normalize to counter-clockwise.
  const cutoutResult = applyCutoutsToBoardOutline({
    outline: concaveCwOutline,
    cutouts: [],
  })
  expect(signedArea2D(cutoutResult.outline)).toBeGreaterThan(0)
})
