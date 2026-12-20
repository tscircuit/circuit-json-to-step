import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { PCB_SUBSTRATE_COLOR_RGB } from "../../../lib/step-style-utils"
import { importStepWithOcct } from "../../utils/occt/importer"
import { expectColor, getSolidColors } from "../../utils/step-colors"
import circuitJson from "./board-solder-mask-color.json"

// Three 10x8 mm boards whose solder_mask_color is a preset name ("blue"), a
// CSS hex color ("#123") and "green", which keeps the default color. The blue
// board has a hole, so its faces include the hole wall.
const blueBoard = circuitJson.slice(0, 2) as CircuitJson
const blue = [0x00 / 255, 0x3f / 255, 0x7d / 255]
const hex123 = [0x11 / 255, 0x22 / 255, 0x33 / 255]
const green = PCB_SUBSTRATE_COLOR_RGB
const BLUE_BOARD_FACES = 8
const PLAIN_BOARD_FACES = 6

// OCCT reports colors in linear RGB.
const expectOcctColor = (
  actual: number[] | null | undefined,
  srgb: number[],
) => {
  expect(actual).toHaveLength(3)
  for (const [index, value] of actual!.entries()) {
    const c = srgb[index]!
    expect(value).toBeCloseTo(
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
      4,
    )
  }
}

const expectSolid = (
  solid: { solid: number[][]; faces: number[][] } | undefined,
  expected: number[],
  { faces, styledSolid }: { faces: number; styledSolid: boolean },
) => {
  expect(solid).toBeDefined()
  expect(solid!.faces).toHaveLength(faces)
  for (const color of solid!.faces) expectColor(color, expected)
  expect(solid!.solid).toHaveLength(styledSolid ? 1 : 0)
  for (const color of solid!.solid) expectColor(color, expected)
}

test("boards are colored with their solder_mask_color", async () => {
  // A board exported on its own has its color on every face.
  const pcbStep = await circuitJsonToStep(blueBoard, { exportMode: "pcb" })
  expectSolid(getSolidColors(pcbStep).get("PCB"), blue, {
    faces: BLUE_BOARD_FACES,
    styledSolid: false,
  })
  const pcbMeshes = (await importStepWithOcct(pcbStep)).meshes
  expect(pcbMeshes).toHaveLength(1)
  expect(pcbMeshes[0]!.brep_faces).toHaveLength(BLUE_BOARD_FACES)
  for (const face of pcbMeshes[0]!.brep_faces) expectOcctColor(face.color, blue)
  await expect(pcbStep).toMatchStepSnapshot(
    import.meta.path,
    "board-solder-mask-color",
    { camPos: [-15, -14, 18], lookAt: [-15, 0, 0], fov: 45 },
  )

  // The default export wraps the board in an assembly, and styles the solid
  // as well as its faces.
  const assemblyStep = await circuitJsonToStep(blueBoard)
  expectSolid(getSolidColors(assemblyStep).get("PCB"), blue, {
    faces: BLUE_BOARD_FACES,
    styledSolid: true,
  })

  // Several boards in one assembly each keep their own color.
  const multiBoardStep = await circuitJsonToStep(circuitJson as CircuitJson)
  const solids = getSolidColors(multiBoardStep)
  expectSolid(solids.get("pcb_board_0"), blue, {
    faces: BLUE_BOARD_FACES,
    styledSolid: true,
  })
  expectSolid(solids.get("pcb_board_1"), hex123, {
    faces: PLAIN_BOARD_FACES,
    styledSolid: true,
  })
  expectSolid(solids.get("pcb_board_2"), green, {
    faces: PLAIN_BOARD_FACES,
    styledSolid: true,
  })
  const multiBoardMeshes = (await importStepWithOcct(multiBoardStep)).meshes
  expect(multiBoardMeshes.map((mesh) => mesh.name)).toEqual([
    "pcb_board_0",
    "pcb_board_1",
    "pcb_board_2",
  ])
  expectOcctColor(multiBoardMeshes[0]!.color, blue)
  expectOcctColor(multiBoardMeshes[1]!.color, hex123)
  expectOcctColor(multiBoardMeshes[2]!.color, green)
})
