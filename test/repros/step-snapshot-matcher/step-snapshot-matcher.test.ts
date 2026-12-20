import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { toMatchStepSnapshot } from "../../fixtures/step-snapshot"
import circuitJson from "./step-snapshot-matcher.json"

// An expect() nested inside a matcher does not resolve to the inner matcher's
// result: Bun 1.5 resolves it to undefined, and Bun 1.3 to the expect object,
// whose pass() method happened to be truthy. toMatchStepSnapshot must return
// the PNG matcher's own result, or every STEP snapshot test fails with
// "'undefined' was returned" on Bun 1.5.
test("toMatchStepSnapshot returns the PNG snapshot result", async () => {
  const step = await circuitJsonToStep(circuitJson as CircuitJson, {
    exportMode: "pcb",
  })
  const result = await toMatchStepSnapshot(
    step,
    import.meta.path,
    "step-snapshot-matcher",
  )
  expect(result.pass).toBe(true)
  expect(typeof result.message).toBe("function")

  await expect(step).toMatchStepSnapshot(
    import.meta.path,
    "step-snapshot-matcher",
  )
})
