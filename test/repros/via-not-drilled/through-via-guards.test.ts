import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { isThroughVia } from "../../../lib/is-through-via"

test("isThroughVia rejects non-outer single drill bounds and zero-diameter via drills in panel export", async () => {
  const baseBoard: CircuitJson[number] = {
    type: "pcb_board",
    pcb_board_id: "board_1",
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    num_layers: 4,
    material: "fr4",
  }
  const partialTopBlindVia: CircuitJson[number] = {
    type: "pcb_via",
    pcb_via_id: "via_top_inner1",
    x: -3,
    y: 0,
    hole_diameter: 0.3,
    outer_diameter: 0.6,
    layers: ["top", "inner1", "inner2", "bottom"],
    topmost_drill_layer: "inner1",
  }
  const zeroDrillVia: CircuitJson[number] = {
    ...partialTopBlindVia,
    pcb_via_id: "via_zero_drill",
    x: 3,
    hole_diameter: 0,
    topmost_drill_layer: "top",
    bottommost_drill_layer: "bottom",
  }

  expect(isThroughVia(partialTopBlindVia)).toBe(false)
  expect(isThroughVia(zeroDrillVia)).toBe(false)

  const pcbStep = await circuitJsonToStep(
    [baseBoard, partialTopBlindVia, zeroDrillVia],
    { exportMode: "pcb" },
  )
  expect(pcbStep.match(/= CYLINDRICAL_SURFACE\(/g) ?? []).toHaveLength(0)

  const panelStep = await circuitJsonToStep([
    {
      type: "pcb_panel",
      pcb_panel_id: "panel_1",
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      thickness: 1.6,
      covered_with_solder_mask: true,
    },
    partialTopBlindVia,
    zeroDrillVia,
  ])
  expect(panelStep).toContain("PCB Panel")
})
