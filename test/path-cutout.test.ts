import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../lib/index"
import { expectFaceCoverage } from "./utils/mesh-coverage"
import { importStepWithOcct } from "./utils/occt/importer"

const BOARD: CircuitJson[number] = {
  type: "pcb_board",
  pcb_board_id: "pcb_board_0",
  center: { x: 0, y: 0 },
  width: 40,
  height: 30,
  thickness: 1.6,
  num_layers: 2,
  material: "fr4",
}

test("straight rounded path pcb_cutout cuts an internal slot with cylindrical corners", async () => {
  const circuitJson: CircuitJson = [
    BOARD,
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_straight",
      shape: "path",
      route: [
        { x: -8, y: 0 },
        { x: 8, y: 0 },
      ],
      slot_width: 4,
      slot_corner_radius: 1,
    },
  ]

  const stepText = await circuitJsonToStep(circuitJson, {
    productName: "PathCutoutStraight",
  })
  const occtResult = await importStepWithOcct(stepText)
  expect(occtResult.success).toBe(true)

  const mesh = {
    positions: occtResult.meshes[0]!.attributes.position.array as number[],
    indices: occtResult.meshes[0]!.index.array as number[],
    zTop: 0.8,
  }

  expectFaceCoverage(
    mesh,
    [
      [-6, 0],
      [0, 0],
      [6, 0],
    ],
    false,
  )
  expectFaceCoverage(
    mesh,
    [
      [-12, 0],
      [12, 0],
      [0, 5],
      [0, -5],
      [7.9, 1.9],
    ],
    true,
  )
  expect((stepText.match(/CYLINDRICAL_SURFACE/g) || []).length).toBe(4)
  expect((stepText.match(/= FACE_BOUND\(/g) || []).length).toBe(2)
}, 20000)

test("dashed path pcb_cutout cuts separate slots and preserves bridges", async () => {
  const circuitJson: CircuitJson = [
    BOARD,
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_dashed",
      shape: "path",
      route: [
        { x: -12, y: 0 },
        { x: 12, y: 0 },
      ],
      slot_width: 2,
      slot_length: 6,
      space_between_slots: 3,
      slot_corner_radius: 0.5,
    },
  ]

  const stepText = await circuitJsonToStep(circuitJson, {
    productName: "PathCutoutDashed",
  })
  const occtResult = await importStepWithOcct(stepText)
  expect(occtResult.success).toBe(true)

  const mesh = {
    positions: occtResult.meshes[0]!.attributes.position.array as number[],
    indices: occtResult.meshes[0]!.index.array as number[],
    zTop: 0.8,
  }

  expectFaceCoverage(
    mesh,
    [
      [-9, 0],
      [0, 0],
      [9, 0],
    ],
    false,
  )
  expectFaceCoverage(
    mesh,
    [
      [-4.5, 0],
      [4.5, 0],
      [0, 5],
    ],
    true,
  )
  expect((stepText.match(/= FACE_BOUND\(/g) || []).length).toBe(6)
}, 20000)

test("bent multi-segment path pcb_cutout cuts an L-shaped internal slot", async () => {
  const circuitJson: CircuitJson = [
    BOARD,
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_bent",
      shape: "path",
      route: [
        { x: -10, y: -5 },
        { x: 6, y: -5 },
        { x: 6, y: 8 },
      ],
      slot_width: 2.5,
      slot_corner_radius: 0.5,
    },
  ]

  const stepText = await circuitJsonToStep(circuitJson, {
    productName: "PathCutoutBent",
  })
  const occtResult = await importStepWithOcct(stepText)
  expect(occtResult.success).toBe(true)

  const mesh = {
    positions: occtResult.meshes[0]!.attributes.position.array as number[],
    indices: occtResult.meshes[0]!.index.array as number[],
    zTop: 0.8,
  }

  expectFaceCoverage(
    mesh,
    [
      [-4, -5],
      [6, -5],
      [6, 3],
    ],
    false,
  )
  expectFaceCoverage(
    mesh,
    [
      [0, 3],
      [12, 0],
      [-15, -5],
    ],
    true,
  )
  expect((stepText.match(/= FACE_BOUND\(/g) || []).length).toBe(2)
}, 20000)

test("edge-crossing path pcb_cutout notches board outline and degenerate paths are ignored", async () => {
  const circuitJson: CircuitJson = [
    BOARD,
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_notch",
      shape: "path",
      route: [
        { x: 14, y: 0 },
        { x: 24, y: 0 },
      ],
      slot_width: 4,
    },
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_degenerate_short",
      shape: "path",
      route: [{ x: 0, y: 0 }],
      slot_width: 2,
    },
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_degenerate_width",
      shape: "path",
      route: [
        { x: -5, y: 5 },
        { x: 5, y: 5 },
      ],
      slot_width: 0,
    },
  ]

  const stepText = await circuitJsonToStep(circuitJson, {
    productName: "PathCutoutNotch",
  })
  const occtResult = await importStepWithOcct(stepText)
  expect(occtResult.success).toBe(true)

  const mesh = {
    positions: occtResult.meshes[0]!.attributes.position.array as number[],
    indices: occtResult.meshes[0]!.index.array as number[],
    zTop: 0.8,
  }

  expectFaceCoverage(mesh, [[17, 0]], false)
  expectFaceCoverage(
    mesh,
    [
      [17, 5],
      [17, -5],
      [0, 0],
    ],
    true,
  )
  expect((stepText.match(/= FACE_BOUND\(/g) || []).length).toBe(0)
}, 20000)
