import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../lib"
import { readBoardShell } from "./bottom-face-winding/read-board-shell"

test("notched pcb_panel caps keep outward -Z bottom and +Z top normals when clipped rings start at reflex corners", async () => {
  for (const notchCenter of [
    { x: -10, y: -10 },
    { x: -10, y: 0 },
  ]) {
    const circuit: CircuitJson = [
      {
        type: "pcb_panel",
        pcb_panel_id: "panel_1",
        width: 20,
        height: 20,
        thickness: 1.6,
        center: { x: 0, y: 0 },
        covered_with_solder_mask: true,
      },
      {
        type: "pcb_cutout",
        pcb_cutout_id: "cutout_1",
        shape: "rect",
        center: notchCenter,
        width: 10,
        height: 10,
      },
    ]

    const step = await circuitJsonToStep(circuit)
    const { faces, inconsistentEdges } = readBoardShell(step)
    const bottomFace = faces.find((face) => face.loop[0]?.z === -0.8)
    const topFace = faces.find((face) => face.loop[0]?.z === 0.8)

    expect(bottomFace?.normal).toBe("-Z")
    expect(topFace?.normal).toBe("+Z")
    expect(inconsistentEdges).toEqual([])
  }
})
