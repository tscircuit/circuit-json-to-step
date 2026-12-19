import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import {
  Circle,
  CylindricalSurface,
  ManifoldSolidBrep,
  Plane,
  parseRepository,
  type Repository,
} from "stepts"
import { circuitJsonToStep } from "../lib"
import { importStepWithOcct } from "./utils/occt/importer"

interface TopologyAudit {
  disconnectedLoops: number
  inconsistentEdges: number
  invertedPlanarBounds: number
  invertedArcSenses: number
  invertedCylindricalWalls: number
}

function getArcMidpoint(
  repo: Repository,
  circle: Circle,
  start: { x: number; y: number; z: number },
  end: { x: number; y: number; z: number },
  edgeForwardWithCircle: boolean,
) {
  const placement = circle.placement.resolve(repo)
  const center = placement.location.resolve(repo)
  const axis = placement.axis!.resolve(repo)
  const ref = placement.refDirection!.resolve(repo)
  const refLen = Math.hypot(ref.dx, ref.dy, ref.dz)
  const xAxis = [ref.dx / refLen, ref.dy / refLen, ref.dz / refLen] as const
  const axisLen = Math.hypot(axis.dx, axis.dy, axis.dz)
  const zAxis = [
    axis.dx / axisLen,
    axis.dy / axisLen,
    axis.dz / axisLen,
  ] as const
  const yAxis = [
    zAxis[1] * xAxis[2] - zAxis[2] * xAxis[1],
    zAxis[2] * xAxis[0] - zAxis[0] * xAxis[2],
    zAxis[0] * xAxis[1] - zAxis[1] * xAxis[0],
  ] as const

  const angleOf = (p: { x: number; y: number; z: number }) => {
    const dx = p.x - center.x
    const dy = p.y - center.y
    const dz = p.z - center.z
    const lx = dx * xAxis[0] + dy * xAxis[1] + dz * xAxis[2]
    const ly = dx * yAxis[0] + dy * yAxis[1] + dz * yAxis[2]
    return Math.atan2(ly, lx)
  }

  const a1 = angleOf(start)
  const a2 = angleOf(end)
  let delta = a2 - a1
  if (edgeForwardWithCircle) {
    while (delta <= 1e-9) delta += Math.PI * 2
  } else {
    while (delta >= -1e-9) delta -= Math.PI * 2
  }
  const mid = a1 + delta / 2
  const r = circle.radius
  return {
    x: center.x + r * (Math.cos(mid) * xAxis[0] + Math.sin(mid) * yAxis[0]),
    y: center.y + r * (Math.cos(mid) * xAxis[1] + Math.sin(mid) * yAxis[1]),
    z: center.z + r * (Math.cos(mid) * xAxis[2] + Math.sin(mid) * yAxis[2]),
  }
}

function auditBoardShellTopology(
  stepText: string,
  pillCenter?: { x: number; y: number },
): TopologyAudit {
  const repo = parseRepository(stepText)
  const solid = repo
    .entries()
    .map(([, entity]) => entity)
    .find((entity) => entity instanceof ManifoldSolidBrep) as ManifoldSolidBrep

  const edgeUses = new Map<number, boolean[]>()
  let disconnectedLoops = 0
  let invertedPlanarBounds = 0
  let invertedArcSenses = 0
  let invertedCylindricalWalls = 0

  const faces = solid.outer.resolve(repo).faces.map((f) => f.resolve(repo))
  for (const face of faces) {
    const surface = face.surface.resolve(repo)
    for (const boundRef of face.bounds) {
      const bound = boundRef.resolve(repo)
      const isOuter = bound.type === "FACE_OUTER_BOUND"
      const oriented = bound.bound
        .resolve(repo)
        .edges.map((e) => e.resolve(repo))
      const ordered = bound.sameSense ? oriented : [...oriented].reverse()

      const sampledLoop: { x: number; y: number; z: number }[] = []
      let loopDisconnected = false

      for (let i = 0; i < ordered.length; i++) {
        const use = ordered[i]!
        const nextUse = ordered[(i + 1) % ordered.length]!
        const forward = use.orientation === bound.sameSense
        const nextForward = nextUse.orientation === bound.sameSense
        const edge = use.edge.resolve(repo)
        const nextEdge = nextUse.edge.resolve(repo)

        const start = (forward ? edge.start : edge.end)
          .resolve(repo)
          .pnt.resolve(repo)
        const end = (forward ? edge.end : edge.start)
          .resolve(repo)
          .pnt.resolve(repo)
        const nextStart = (nextForward ? nextEdge.start : nextEdge.end)
          .resolve(repo)
          .pnt.resolve(repo)

        if (
          Math.hypot(
            end.x - nextStart.x,
            end.y - nextStart.y,
            end.z - nextStart.z,
          ) > 1e-5
        ) {
          loopDisconnected = true
        }

        sampledLoop.push({ x: start.x, y: start.y, z: start.z })

        const curve = edge.curve.resolve(repo)
        if (curve instanceof Circle) {
          const edgeForwardWithCircle = forward === edge.sameSense
          const mid = getArcMidpoint(
            repo,
            curve,
            start,
            end,
            edgeForwardWithCircle,
          )
          sampledLoop.push(mid)

          // For a pill cap arc (circle center offset from pill center), the
          // arc midpoint must bulge away from the pill center, not inward.
          if (pillCenter) {
            const circleCenter = curve.placement
              .resolve(repo)
              .location.resolve(repo)
            const dxCenter = circleCenter.x - pillCenter.x
            const dyCenter = circleCenter.y - pillCenter.y
            if (Math.hypot(dxCenter, dyCenter) > 1e-5) {
              const dot =
                (mid.x - circleCenter.x) * dxCenter +
                (mid.y - circleCenter.y) * dyCenter
              if (dot <= 0) {
                invertedArcSenses++
              }
            }
          }
        }

        edgeUses.set(use.edge.id, [
          ...(edgeUses.get(use.edge.id) ?? []),
          forward,
        ])
      }

      if (loopDisconnected) {
        disconnectedLoops++
        continue
      }

      if (surface instanceof Plane && sampledLoop.length >= 3) {
        const axis = surface.placement.resolve(repo).axis!.resolve(repo)
        const sign = face.sameSense ? 1 : -1
        const fn = [axis.dx * sign, axis.dy * sign, axis.dz * sign]
        const fnLen = Math.hypot(fn[0]!, fn[1]!, fn[2]!)
        const newell = [0, 0, 0]
        for (let i = 0; i < sampledLoop.length; i++) {
          const p = sampledLoop[i]!
          const q = sampledLoop[(i + 1) % sampledLoop.length]!
          newell[0]! += (p.y - q.y) * (p.z + q.z)
          newell[1]! += (p.z - q.z) * (p.x + q.x)
          newell[2]! += (p.x - q.x) * (p.y + q.y)
        }
        const nLen = Math.hypot(newell[0]!, newell[1]!, newell[2]!)
        if (nLen > 1e-8 && fnLen > 1e-8) {
          const dot =
            (newell[0]! * fn[0]! + newell[1]! * fn[1]! + newell[2]! * fn[2]!) /
            (nLen * fnLen)
          const expectedSign = isOuter ? 1 : -1
          if (dot * expectedSign < 0) {
            invertedPlanarBounds++
          }
        }
      }

      if (surface instanceof CylindricalSurface) {
        // The bottom arc edge of a cylindrical hole wall must traverse CW in XY
        // so that (bottom tangent) x (+Z) points radially inward (-r_hat),
        // matching CylindricalSurface with face.sameSense === false.
        const axis = surface.position.resolve(repo).axis!.resolve(repo)
        const center = surface.position.resolve(repo).location.resolve(repo)
        const firstUse = ordered[0]!
        const forward = firstUse.orientation === bound.sameSense
        const edge = firstUse.edge.resolve(repo)
        const curve = edge.curve.resolve(repo)
        if (curve instanceof Circle) {
          const start = (forward ? edge.start : edge.end)
            .resolve(repo)
            .pnt.resolve(repo)
          const end = (forward ? edge.end : edge.start)
            .resolve(repo)
            .pnt.resolve(repo)
          const mid = getArcMidpoint(
            repo,
            curve,
            start,
            end,
            forward === edge.sameSense,
          )
          // Cross product of (mid - start) x (+Z) should align with inward face normal
          const tx = end.x - start.x
          const ty = end.y - start.y
          const rOutX = mid.x - center.x
          const rOutY = mid.y - center.y
          const faceNormalSign = face.sameSense ? 1 : -1
          // Outward face normal at arc midpoint:
          const nx = rOutX * faceNormalSign
          const ny = rOutY * faceNormalSign
          // Loop tangent along bottom arc x axis (+Z):
          const loopNormalX = ty * axis.dz
          const loopNormalY = -tx * axis.dz
          if (loopNormalX * nx + loopNormalY * ny <= 0) {
            invertedCylindricalWalls++
          }
        }
      }
    }
  }

  const inconsistentEdges = [...edgeUses.values()].filter(
    (uses) => uses.length !== 2 || uses[0] === uses[1],
  ).length

  return {
    disconnectedLoops,
    inconsistentEdges,
    invertedPlanarBounds,
    invertedArcSenses,
    invertedCylindricalWalls,
  }
}

async function computeOcctSignedVolume(stepText: string): Promise<number> {
  const occt = await importStepWithOcct(stepText)
  expect(occt.success).toBe(true)
  expect(occt.meshes.length).toBeGreaterThan(0)
  const pos = occt.meshes[0]!.attributes.position.array
  const idx = occt.meshes[0]!.index.array
  let volume = 0
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i]! * 3
    const i1 = idx[i + 1]! * 3
    const i2 = idx[i + 2]! * 3
    const ax = pos[i0]!,
      ay = pos[i0 + 1]!,
      az = pos[i0 + 2]!
    const bx = pos[i1]!,
      by = pos[i1 + 1]!,
      bz = pos[i1 + 2]!
    const cx = pos[i2]!,
      cy = pos[i2 + 1]!,
      cz = pos[i2 + 2]!
    volume +=
      (ax * (by * cz - bz * cy) +
        ay * (bz * cx - bx * cz) +
        az * (bx * cy - by * cx)) /
      6
  }
  return volume
}

const baseBoard = {
  type: "pcb_board" as const,
  pcb_board_id: "board1",
  center: { x: 0, y: 0 },
  width: 20,
  height: 14,
  thickness: 1.6,
  num_layers: 2,
  material: "fr4" as const,
}

for (const exportMode of ["pcb", "assembly"] as const) {
  test(`horizontal pill hole forms a closed, consistently oriented STEP shell (${exportMode})`, async () => {
    const circuitJson: CircuitJson = [
      baseBoard,
      {
        type: "pcb_hole",
        pcb_hole_id: "h_horiz",
        hole_shape: "pill",
        x: 1,
        y: -0.5,
        hole_width: 4,
        hole_height: 1.5,
      },
    ]

    const step = await circuitJsonToStep(circuitJson, { exportMode })
    expect(auditBoardShellTopology(step, { x: 1, y: -0.5 })).toEqual({
      disconnectedLoops: 0,
      inconsistentEdges: 0,
      invertedPlanarBounds: 0,
      invertedArcSenses: 0,
      invertedCylindricalWalls: 0,
    })

    const expectedVolume = (20 * 14 - (Math.PI * 0.75 * 0.75 + 2.5 * 1.5)) * 1.6
    expect(await computeOcctSignedVolume(step)).toBeCloseTo(expectedVolume, 0)
  })

  test(`vertical pill hole forms a closed, consistently oriented STEP shell (${exportMode})`, async () => {
    const circuitJson: CircuitJson = [
      baseBoard,
      {
        type: "pcb_hole",
        pcb_hole_id: "h_vert",
        hole_shape: "pill",
        x: -2,
        y: 1,
        hole_width: 1.5,
        hole_height: 4,
      },
    ]

    const step = await circuitJsonToStep(circuitJson, { exportMode })
    expect(auditBoardShellTopology(step, { x: -2, y: 1 })).toEqual({
      disconnectedLoops: 0,
      inconsistentEdges: 0,
      invertedPlanarBounds: 0,
      invertedArcSenses: 0,
      invertedCylindricalWalls: 0,
    })

    const expectedVolume = (20 * 14 - (Math.PI * 0.75 * 0.75 + 2.5 * 1.5)) * 1.6
    expect(await computeOcctSignedVolume(step)).toBeCloseTo(expectedVolume, 0)
  })
}

test("rotated horizontal and vertical pill holes preserve closed topology and outward cap arcs", async () => {
  for (const [hole_width, hole_height, ccw_rotation] of [
    [4, 1.5, 35],
    [1.5, 4, 120],
    [5, 2, -45],
  ] as const) {
    const circuitJson: CircuitJson = [
      baseBoard,
      {
        type: "pcb_hole",
        pcb_hole_id: "h_rot",
        hole_shape: "rotated_pill",
        x: 0.5,
        y: 0.25,
        hole_width,
        hole_height,
        ccw_rotation,
      },
    ]

    const step = await circuitJsonToStep(circuitJson, { exportMode: "pcb" })
    expect(auditBoardShellTopology(step, { x: 0.5, y: 0.25 })).toEqual({
      disconnectedLoops: 0,
      inconsistentEdges: 0,
      invertedPlanarBounds: 0,
      invertedArcSenses: 0,
      invertedCylindricalWalls: 0,
    })

    const r = Math.min(hole_width, hole_height) / 2
    const straight = Math.abs(hole_width - hole_height)
    const expectedVolume =
      (20 * 14 - (Math.PI * r * r + straight * 2 * r)) * 1.6
    expect(await computeOcctSignedVolume(step)).toBeCloseTo(expectedVolume, 0)
  }
})

test("circular holes and through-vias have consistent inner-bound winding and inward cylindrical wall orientation", async () => {
  const circuitJson: CircuitJson = [
    baseBoard,
    {
      type: "pcb_hole",
      pcb_hole_id: "h_circ",
      hole_shape: "circle",
      x: -3,
      y: 0,
      hole_diameter: 3,
    },
    {
      type: "pcb_via",
      pcb_via_id: "v1",
      x: 3,
      y: 0,
      hole_diameter: 1,
      outer_diameter: 1.6,
      layers: ["top", "bottom"],
    },
  ]

  const step = await circuitJsonToStep(circuitJson, { exportMode: "pcb" })
  expect(auditBoardShellTopology(step)).toEqual({
    disconnectedLoops: 0,
    inconsistentEdges: 0,
    invertedPlanarBounds: 0,
    invertedArcSenses: 0,
    invertedCylindricalWalls: 0,
  })

  const expectedVolume =
    (20 * 14 - Math.PI * 1.5 * 1.5 - Math.PI * 0.5 * 0.5) * 1.6
  expect(await computeOcctSignedVolume(step)).toBeCloseTo(expectedVolume, 0)
})
