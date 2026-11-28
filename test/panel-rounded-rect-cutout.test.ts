import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../lib/index"
import { expectFaceCoverage } from "./utils/mesh-coverage"
import { importStepWithOcct } from "./utils/occt/importer"

test("panel rect cutouts honor corner_radius", async () => {
  const circuitJson: CircuitJson = [
    {
      type: "pcb_panel",
      pcb_panel_id: "panel",
      covered_with_solder_mask: true,
      center: { x: 0, y: 0 },
      width: 20,
      height: 12,
      thickness: 1.6,
    },
    {
      type: "pcb_cutout",
      pcb_cutout_id: "rounded_slot",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 10,
      height: 4,
      corner_radius: 2,
    },
  ]

  const step = await circuitJsonToStep(circuitJson),
    imported = await importStepWithOcct(step)
  expect(imported.success).toBe(true)
  const panelMesh = imported.meshes[0]!,
    surface = {
      positions: panelMesh.attributes.position.array,
      indices: panelMesh.index.array,
      zTop: 0.8,
    }

  expectFaceCoverage(
    surface,
    [
      [0, 0],
      [4, 0],
    ],
    false,
  )
  expectFaceCoverage(
    surface,
    [
      [4.8, 1.8],
      [-4.8, -1.8],
    ],
    true,
  )
})
