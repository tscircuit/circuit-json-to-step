import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import {
  PCB_SUBSTRATE_COLOR_RGB,
  getBoardColorRgb,
} from "../../../lib/step-style-utils"
import { expectColor } from "../../utils/step-colors"

const getColor = (solder_mask_color: unknown) =>
  getBoardColorRgb({ solder_mask_color })

test("solder_mask_color values resolve to STEP colors", async () => {
  // The non-green presets use the colors the 3D viewer shows for them.
  const presets = {
    red: "#650202",
    blue: "#003f7d",
    purple: "#4c1d69",
    black: "#071014",
    white: "#dddddd",
    yellow: "#dcc84a",
  }
  for (const [name, hex] of Object.entries(presets))
    expect(getColor(name)).toEqual(getColor(hex))
  expectColor(getColor("blue"), [0x00 / 255, 0x3f / 255, 0x7d / 255])
  expectColor(getColor(" Blue "), [0x00 / 255, 0x3f / 255, 0x7d / 255])

  // Other CSS colors, like the colors of CAD components.
  const hex123 = [0x11 / 255, 0x22 / 255, 0x33 / 255]
  expectColor(getColor("#123"), hex123)
  expectColor(getColor("#112233"), hex123)
  expectColor(getColor(" #AbCdEf "), [0xab / 255, 0xcd / 255, 0xef / 255])
  expectColor(getColor("orange"), [1, 0xa5 / 255, 0])
  expectColor(getColor("rgb(255, 0, 0)"), [1, 0, 0])
  expectColor(getColor("hsl(240, 100%, 50%)"), [0, 0, 1])
  // Only the name "green" means the default board color.
  expectColor(getColor("lime"), [0, 1, 0])
  // The mask is opaque, so a color's alpha is ignored...
  expectColor(getColor("rgba(0, 0, 255, 0.5)"), [0, 0, 1])

  // Values that are not a mask color keep the default green.
  for (const value of [
    "green",
    "GREEN",
    // ...but a fully transparent mask is no color.
    "transparent",
    "not_specified",
    "",
    "garbage",
    "#gggggg",
    "constructor",
    "__proto__",
    // These parse, but to NaN channels.
    "rgb(.%, .%, .%)",
    "hsl(1, .%, .%)",
    "hwb(1 .% .%)",
    "rgba(.%,.%,.%,.%)",
    undefined,
    null,
    123,
    true,
    {},
  ])
    expect(getColor(value)).toEqual(PCB_SUBSTRATE_COLOR_RGB)
  expect(getBoardColorRgb(undefined)).toEqual(PCB_SUBSTRATE_COLOR_RGB)

  // Values over 64 characters are not parsed: the color package takes
  // seconds on long runs of spaces like this one.
  const spaces = " ".repeat(400)
  expect(getColor(`rgb(1%${spaces}1%${spaces}1%${spaces}!`)).toEqual(
    PCB_SUBSTRATE_COLOR_RGB,
  )
  const padded = (length: number) => {
    const color = `rgb(0, 0, ${" ".repeat(length - 14)}255)`
    expect(color).toHaveLength(length)
    return color
  }
  expectColor(getColor(padded(64)), [0, 0, 1])
  expect(getColor(padded(65))).toEqual(PCB_SUBSTRATE_COLOR_RGB)

  // Channels are rounded to 8 bits, so a tiny one is never written to STEP
  // in exponent notation.
  expect(getColor("rgb(0.0001, 255, 128)")).toEqual([0, 1, 128 / 255])
  for (const value of [
    "rgb(0.0001, 255, 128)",
    "hsl(0, 100%, 0.00001%)",
    "hwb(0 0.00001% 99.99999%)",
  ])
    for (const channel of getColor(value))
      expect(String(channel)).not.toContain("e")
  const step = await circuitJsonToStep(
    [
      {
        type: "pcb_board",
        pcb_board_id: "pcb_board_0",
        center: { x: 0, y: 0 },
        width: 10,
        height: 8,
        thickness: 1.6,
        num_layers: 2,
        material: "fr4",
        solder_mask_color: "rgb(0.0001, 255, 128)",
      },
    ] as CircuitJson,
    { exportMode: "pcb" },
  )
  const colours = step.match(/COLOUR_RGB\([^;]*\);/g)
  expect(colours).toEqual(["COLOUR_RGB('',0,1,0.5019607843137255);"])
})
