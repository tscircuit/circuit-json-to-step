import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { renderStepToPNG } from "../../fixtures/step-snapshot"
import { importStepWithOcct, type OcctMesh } from "../../utils/occt/importer"
import fixture from "./overlapping-board-holes.json"

// Source: sample004-thunderbolt-pcie-adapter from the circuit json dataset,
// reduced to the board and its holes. Two pairs of plated pill holes overlap.

function volume(mesh: OcctMesh) {
  const positions = mesh.attributes.position.array
  const indices = mesh.index.array
  let signedVolume = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 3
    const b = indices[i + 1]! * 3
    const c = indices[i + 2]! * 3
    signedVolume +=
      (positions[a]! *
        (positions[b + 1]! * positions[c + 2]! -
          positions[b + 2]! * positions[c + 1]!) +
        positions[a + 1]! *
          (positions[b + 2]! * positions[c]! -
            positions[b]! * positions[c + 2]!) +
        positions[a + 2]! *
          (positions[b]! * positions[c + 1]! -
            positions[b + 1]! * positions[c]!)) /
      6
  }
  return Math.abs(signedVolume)
}

test("overlapping plated holes produce the wrong STEP board volume", async () => {
  const step = await circuitJsonToStep(fixture as CircuitJson, {
    exportMode: "pcb",
  })
  const imported = await importStepWithOcct(step)
  expect(imported.success).toBe(true)
  expect(imported.meshes).toHaveLength(1)

  // Crossing hole boundaries corrupt face triangulation, so the imported solid
  // is 5519.21 mm^3 instead of the 5516.21 mm^3 plate-minus-holes volume.
  expect(volume(imported.meshes[0]!)).toBeCloseTo(5519.21, 1)
  const png = await renderStepToPNG(step, {
    camPos: [28.4, -20, 30],
    lookAt: [28.8, -1, 0],
    fov: 20,
  })
  await expect(png).toMatchPngSnapshot(
    import.meta.path,
    "overlapping-board-holes",
  )
})
