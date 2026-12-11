import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { importStepWithOcct } from "../../utils/occt/importer"
import fixture from "./rotated-mesh-component.json"

// An L-shaped OBJ part: a 4 x 1 x 1 mm base with a 2 mm tall tower on its
// +X end, offset to +Y so that a mirrored model would also be visible.
const vertices = [
  [-2, 2, -0.5, 0.5, 0, 1],
  [1, 2, 0, 0.5, 1, 3],
].flatMap(([x0, x1, y0, y1, z0, z1]) =>
  [z0, z1].flatMap((z) =>
    [y0, y1].flatMap((y) => [x0, x1].map((x) => `v ${x} ${y} ${z}`)),
  ),
)
const faces = [0, 8].flatMap((offset) =>
  [
    [1, 3, 4, 2],
    [5, 6, 8, 7],
    [1, 2, 6, 5],
    [3, 7, 8, 4],
    [1, 5, 7, 3],
    [2, 4, 8, 6],
  ].map((face) => `f ${face.map((index) => index + offset).join(" ")}`),
)
const objUrl = `data:text/plain,${encodeURIComponent(
  [...vertices, ...faces].join("\n"),
)}`

// Center of the tower's top face, relative to the component center.
const getTowerTop = async (rotation: number) => {
  const circuitJson = (fixture as CircuitJson).map((element) => {
    if (element.type === "pcb_component") return { ...element, rotation }
    if (element.type === "cad_component")
      return {
        ...element,
        rotation: { x: 0, y: 0, z: rotation },
        model_obj_url: objUrl,
      }
    return element
  })
  const { meshes } = await importStepWithOcct(
    await circuitJsonToStep(circuitJson),
  )
  const top: [number, number][] = []
  for (const mesh of meshes) {
    const positions = mesh.attributes.position.array
    for (let i = 0; i < positions.length; i += 3) {
      // Board top is at z = 0.8, so the tower top is at z = 3.8.
      if (positions[i + 2]! > 3.79) top.push([positions[i]!, positions[i + 1]!])
    }
  }
  expect(top.length).toBeGreaterThan(0)
  const center = (values: number[]) =>
    (Math.min(...values) + Math.max(...values)) / 2
  return [center(top.map(([x]) => x)) - 5, center(top.map(([, y]) => y)) - 2]
}

test("mesh components turn counterclockwise like their pads and STEP models", async () => {
  // Unrotated, the tower stays at local (+1.5, +0.25).
  const [x0, y0] = await getTowerTop(0)
  expect(x0).toBeCloseTo(1.5, 1)
  expect(y0).toBeCloseTo(0.25, 1)

  // A 90 degree counterclockwise turn maps local (x, y) to (-y, x).
  const [x90, y90] = await getTowerTop(90)
  expect(x90).toBeCloseTo(-0.25, 1)
  expect(y90).toBeCloseTo(1.5, 1)

  const [x270, y270] = await getTowerTop(270)
  expect(x270).toBeCloseTo(0.25, 1)
  expect(y270).toBeCloseTo(-1.5, 1)
}, 30000)
