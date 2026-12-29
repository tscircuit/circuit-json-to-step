import { expect, test } from "bun:test"
import { any_circuit_element } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { importStepWithOcct } from "../../utils/occt/importer"
import fixture from "./basics26.json"

test("basics26: reimport a PCB whose product name contains an apostrophe", async () => {
  const circuitJson = fixture.map((element) =>
    any_circuit_element.parse(element),
  )
  const productName = "O'Brien Sensor"
  const pcb = await circuitJsonToStep(circuitJson, {
    exportMode: "pcb",
    productName,
  })

  const assembly = await circuitJsonToStep(circuitJson, {
    fsMap: { "./sensor.step": pcb },
  })
  expect((await importStepWithOcct(assembly)).meshes).toHaveLength(2)
  expect((await importStepWithOcct(pcb)).root.children[0].name).toBe(
    productName,
  )
  expect(pcb).toMatch(/REPRESENTATION_CONTEXT\('O''Brien\s+Sensor','3D'\)/)
})
