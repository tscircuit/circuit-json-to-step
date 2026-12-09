import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { expectFaceCoverage } from "../../utils/mesh-coverage"
import { importStepWithOcct } from "../../utils/occt/importer"
import fixture from "./castellated-hole.json"

// Generated with @tscircuit/core@0.0.2211 (tscircuit@0.0.3030):
// <board width="20mm" height="10mm" outline={[
//   { x: -10, y: -5 }, { x: 10, y: -5 },
//   { x: 10, y: 0, isCastellatedHole: true, holeDiameter: "1mm", padDiameter: "1.6mm" },
//   { x: 10, y: 5 }, { x: -10, y: 5 },
// ]} />
// Core places the plated hole on the board edge, so half of the drill lies
// outside the outline and must notch the edge.
for (const exportMode of ["pcb", "assembly"] as const) {
  test(`${exportMode} export notches the board edge at a castellated hole`, async () => {
    const step = await circuitJsonToStep(fixture as CircuitJson, { exportMode })
    const imported = await importStepWithOcct(step)
    // One board body; no drill wall left standing outside the board.
    expect(imported.meshes).toHaveLength(1)
    const board = imported.meshes[0]!
    const positions = board.attributes.position.array
    const xs = positions.filter((_, index) => index % 3 === 0)
    expect(Math.max(...xs)).toBeCloseTo(10)

    const mesh = { positions, indices: board.index.array, zTop: 0.7 }
    // The half of the drill inside the board is open on both faces.
    expectFaceCoverage(
      mesh,
      [
        [9.8, 0],
        [9.7, 0.2],
        [9.7, -0.2],
      ],
      false,
    )
    // Board material next to the hole is kept.
    expectFaceCoverage(
      mesh,
      [
        [9.8, 1],
        [9.8, -1],
        [9, 0],
      ],
      true,
    )
    if (exportMode === "pcb") {
      await expect(step).toMatchStepSnapshot(
        import.meta.path,
        "castellated-hole",
        { camPos: [14, -8, 10], lookAt: [8, 0, 0], fov: 45 },
      )
    }
  })
}
