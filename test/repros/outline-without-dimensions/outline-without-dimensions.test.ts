import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { importStepWithOcct } from "../../utils/occt/importer"
import circuitJson from "./outline-without-dimensions.json"

test("exports pcb_board with polygon outline when width and height are omitted", async () => {
  for (const exportMode of ["pcb", "assembly"] as const) {
    const stepText = await circuitJsonToStep(circuitJson as CircuitJson, {
      exportMode,
    })

    expect(stepText).toContain("ISO-10303-21")
    expect(stepText).toContain("MANIFOLD_SOLID_BREP")
    expect(stepText).toContain("CYLINDRICAL_SURFACE")

    const occtResult = await importStepWithOcct(stepText)
    expect(occtResult.success).toBe(true)
    expect(occtResult.meshes.length).toBeGreaterThan(0)
  }

  // Still reject boards that provide neither width/height nor a valid outline.
  await expect(
    circuitJsonToStep(
      [
        {
          type: "pcb_board",
          pcb_board_id: "pcb_board_missing_dims",
          center: { x: 0, y: 0 },
          thickness: 1.6,
          num_layers: 2,
          material: "fr4",
        },
      ] as CircuitJson,
      { exportMode: "pcb" },
    ),
  ).rejects.toThrow("Board dimensions not found")
})
