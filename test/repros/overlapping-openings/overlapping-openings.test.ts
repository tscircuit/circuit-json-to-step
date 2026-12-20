import { test, expect } from "bun:test"
import { circuitJsonToStep } from "../../../lib/index"
import { importStepWithOcct } from "../../utils/occt/importer"

/**
 * Regression tests for overlapping board openings (issue #233).
 *
 * Each opening used to become its own FACE_BOUND on the top/bottom
 * faces, so overlapping openings produced crossing bounds and OCCT
 * triangulated across the intersection, removing the wrong volume
 * (up to -20%). Expected volumes below are exact-geometry values:
 * plate area minus the union of the openings, times thickness.
 */

function meshVolume(meshes: any[]): number {
  let volume = 0
  for (const mesh of meshes) {
    const pos = mesh.attributes.position.array
    const idx = mesh.index.array
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3
      const b = idx[i + 1] * 3
      const c = idx[i + 2] * 3
      const ax = pos[a]
      const ay = pos[a + 1]
      const az = pos[a + 2]
      const bx = pos[b]
      const by = pos[b + 1]
      const bz = pos[b + 2]
      const cx = pos[c]
      const cy = pos[c + 1]
      const cz = pos[c + 2]
      volume +=
        (ax * (by * cz - bz * cy) -
          ay * (bx * cz - bz * cx) +
          az * (bx * cy - by * cx)) /
        6
    }
  }
  return Math.abs(volume)
}

const board = {
  type: "pcb_board",
  pcb_board_id: "b",
  center: { x: 0, y: 0 },
  width: 20,
  height: 10,
  thickness: 1.6,
  num_layers: 2,
}
const hole = (id: string, x: number, y: number, d = 2) => ({
  type: "pcb_hole",
  pcb_hole_id: id,
  hole_shape: "circle",
  hole_diameter: d,
  x,
  y,
})
const rectCutout = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
) => ({
  type: "pcb_cutout",
  pcb_cutout_id: id,
  shape: "rect",
  center: { x, y },
  width: w,
  height: h,
})

async function volumeOf(openings: any[]) {
  const step = await circuitJsonToStep([board, ...openings] as any, {
    exportMode: "pcb",
  })
  const result = await importStepWithOcct(step)
  expect(result.success).toBe(true)
  return { step, volume: meshVolume(result.meshes) }
}

function expectVolume(actual: number, expected: number) {
  // Unioned openings are polygon-approximated (128 segments per
  // circle), so allow half a percent for the approximation and
  // OCCT tessellation.
  expect(Math.abs(actual - expected) / expected).toBeLessThan(0.005)
}

test("two overlapping holes remove the union volume", async () => {
  const { volume } = await volumeOf([hole("h1", 0, 0), hole("h2", 1, 0)])
  expectVolume(volume, 311.91)
})

test("three overlapping holes (slot) remove the union volume", async () => {
  const { volume } = await volumeOf([
    hole("h1", -1, 0),
    hole("h2", 0, 0),
    hole("h3", 1, 0),
  ])
  expectVolume(volume, 308.85)
})

test("rect cutout overlapping a hole (keyhole) removes the union volume", async () => {
  const { volume } = await volumeOf([
    rectCutout("c1", 0, 0, 4, 2),
    hole("h1", 2, 0),
  ])
  expectVolume(volume, 304.69)
})

test("hole overlapping a via drill removes the union volume", async () => {
  const { volume } = await volumeOf([
    hole("h1", 0, 0),
    {
      type: "pcb_via",
      pcb_via_id: "v1",
      x: 0.9,
      y: 0,
      hole_diameter: 0.6,
      outer_diameter: 1.0,
      layers: ["top", "bottom"],
    },
  ])
  expectVolume(volume, 314.83)
})

test("two overlapping rect cutouts (L window) remove the union volume", async () => {
  const { volume } = await volumeOf([
    rectCutout("c1", -6, 0, 4, 2),
    rectCutout("c2", -5, 1, 2, 4),
  ])
  expectVolume(volume, 300.8)
})

test("hole fully inside a cutout adds nothing", async () => {
  const { volume } = await volumeOf([
    rectCutout("c1", 0, 0, 6, 4),
    hole("h1", 0, 0),
  ])
  expectVolume(volume, (200 - 24) * 1.6)
})

test("hole centered on the board edge cuts a notch", async () => {
  const { volume } = await volumeOf([hole("h1", 10, 0)])
  expectVolume(volume, (200 - Math.PI / 2) * 1.6)
})

test("cutout spanning the board splits it into two solids", async () => {
  const { step, volume } = await volumeOf([rectCutout("c1", 0, 0, 2, 10)])
  expectVolume(volume, (200 - 20) * 1.6)
  const solidCount = (step.match(/MANIFOLD_SOLID_BREP/g) || []).length
  expect(solidCount).toBe(2)
})

test("separate holes keep native circular geometry", async () => {
  const { step, volume } = await volumeOf([hole("h1", -5, 0), hole("h2", 5, 0)])
  expectVolume(volume, (200 - 2 * Math.PI) * 1.6)
  // No overlap: the exporter must not fall back to polygon loops.
  expect(step).toContain("CYLINDRICAL_SURFACE")
})
