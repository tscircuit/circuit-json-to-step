import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../lib/index"
import { expectFaceCoverage } from "./utils/mesh-coverage"
import { importStepWithOcct } from "./utils/occt/importer"

test("panel export cuts dashed path pcb_cutout instead of throwing", async () => {
  const circuitJson: CircuitJson = [
    {
      type: "pcb_panel",
      pcb_panel_id: "pcb_panel_0",
      center: { x: 0, y: 0 },
      width: 50,
      height: 40,
      thickness: 1.6,
      covered_with_solder_mask: true,
    },
    {
      type: "pcb_cutout",
      pcb_cutout_id: "pcb_cutout_panel_path",
      shape: "path",
      route: [
        { x: -10, y: 0 },
        { x: 10, y: 0 },
      ],
      slot_width: 3,
      slot_length: 8,
      space_between_slots: 4,
      slot_corner_radius: 0.5,
    },
  ]

  const stepText = await circuitJsonToStep(circuitJson, {
    productName: "PanelPathCutout",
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
      [6, 0],
    ],
    false,
  )
  expectFaceCoverage(
    mesh,
    [
      [0, 0],
      [0, 10],
      [-20, 0],
    ],
    true,
  )
}, 20000)
