import { expect } from "bun:test"
import { renderStepToPNG } from "./step-snapshot"

expect.extend({
  async toMatchStepSnapshot(received: unknown, ...rest: unknown[]) {
    if (
      typeof received !== "string" &&
      !(received instanceof Uint8Array) &&
      !(received instanceof ArrayBuffer)
    ) {
      throw new Error(
        "Expected STEP content to be a string, Uint8Array, or ArrayBuffer",
      )
    }
    const testPathOriginal = typeof rest[0] === "string" ? rest[0] : ""
    const pngName = typeof rest[1] === "string" ? rest[1] : undefined
    const renderOpts =
      typeof rest[2] === "object" && rest[2] !== null ? rest[2] : undefined
    const png = await renderStepToPNG(received, renderOpts)
    await expect(png).toMatchPngSnapshot(testPathOriginal, pngName)
    return { message: () => "STEP snapshot matches", pass: true }
  },
})
