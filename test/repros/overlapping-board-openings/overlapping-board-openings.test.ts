import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { importStepWithOcct } from "../../utils/occt/importer"
import { computeMeshVolume } from "./compute-mesh-volume"
import { findInconsistentShellEdges } from "./find-inconsistent-shell-edges"
import fixtures from "./overlapping-board-openings.json"

test("#233: overlapping holes, vias, and cutouts export valid unioned board solids", async () => {
  const twoHolesStep = await circuitJsonToStep(
    fixtures.twoHoles as CircuitJson,
    { exportMode: "pcb" },
  )
  const twoHolesImported = await importStepWithOcct(twoHolesStep)
  expect(twoHolesImported.success).toBe(true)
  expect(computeMeshVolume(twoHolesImported.meshes[0]!)).toBeCloseTo(311.91, 2)
  expect(findInconsistentShellEdges(twoHolesStep)).toEqual([])
  expect((twoHolesStep.match(/FACE_BOUND\(/g) || []).length).toBe(2)

  const twoHolesAssembly = await circuitJsonToStep(
    fixtures.twoHoles as CircuitJson,
    { exportMode: "assembly" },
  )
  const twoHolesAssemblyImported = await importStepWithOcct(twoHolesAssembly)
  expect(computeMeshVolume(twoHolesAssemblyImported.meshes[0]!)).toBeCloseTo(
    311.91,
    2,
  )

  const slotStep = await circuitJsonToStep(
    fixtures.threeHoleSlot as CircuitJson,
    { exportMode: "pcb" },
  )
  expect(
    computeMeshVolume((await importStepWithOcct(slotStep)).meshes[0]!),
  ).toBeCloseTo(308.85, 2)
  expect(findInconsistentShellEdges(slotStep)).toEqual([])

  const keyholeStep = await circuitJsonToStep(fixtures.keyhole as CircuitJson, {
    exportMode: "pcb",
  })
  expect(
    computeMeshVolume((await importStepWithOcct(keyholeStep)).meshes[0]!),
  ).toBeCloseTo(304.69, 2)
  expect(findInconsistentShellEdges(keyholeStep)).toEqual([])

  const holeViaStep = await circuitJsonToStep(
    fixtures.holeAndVia as CircuitJson,
    { exportMode: "pcb" },
  )
  expect(
    computeMeshVolume((await importStepWithOcct(holeViaStep)).meshes[0]!),
  ).toBeCloseTo(314.83, 2)
  expect(findInconsistentShellEdges(holeViaStep)).toEqual([])

  const lWindowStep = await circuitJsonToStep(fixtures.lWindow as CircuitJson, {
    exportMode: "pcb",
  })
  expect(
    computeMeshVolume((await importStepWithOcct(lWindowStep)).meshes[0]!),
  ).toBeCloseTo(300.8, 2)
  expect(findInconsistentShellEdges(lWindowStep)).toEqual([])
})
