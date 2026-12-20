import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../../lib"
import { PCB_SUBSTRATE_COLOR_RGB } from "../../../lib/step-style-utils"
import { expectColor, getStyledColors } from "../../utils/step-colors"
import circuitJson from "./board-solder-mask-color.json"

const board = circuitJson.find((item) => item.type === "pcb_board")!
const blue = [0x00 / 255, 0x3f / 255, 0x7d / 255]
const hex123 = [0x11 / 255, 0x22 / 255, 0x33 / 255]
const green = PCB_SUBSTRATE_COLOR_RGB

test("a panel has the solder_mask_color of its first board", async () => {
  const panel = {
    type: "pcb_panel",
    pcb_panel_id: "panel",
    center: { x: -7.5, y: 0 },
    width: 30,
    height: 12,
    thickness: 1.6,
    covered_with_solder_mask: true,
  }
  // The panel is one solid, styled with one color.
  const getPanelColor = async (
    boards: { color?: string; panelId?: string }[],
    panelProps = {},
  ) => {
    const pcbBoards = boards.map(({ color, panelId }, index) => ({
      ...board,
      pcb_board_id: `pcb_board_${index}`,
      pcb_panel_id: panelId,
      center: { x: -15 + 13 * index, y: 0 },
      solder_mask_color: color,
    }))
    const styled = getStyledColors(
      await circuitJsonToStep([
        ...pcbBoards,
        { ...panel, ...panelProps },
      ] as CircuitJson),
    )
    expect(styled).toHaveLength(1)
    return styled[0]!
  }
  const inPanel = (color?: string) => ({ color, panelId: "panel" })

  // Like the 3D viewer, the first board in the panel gives its color.
  expectColor(await getPanelColor([inPanel("blue"), inPanel("#123")]), blue)
  expectColor(await getPanelColor([inPanel("#123"), inPanel("blue")]), hex123)
  expectColor(await getPanelColor([{ color: "blue" }, inPanel("#123")]), hex123)
  expectColor(await getPanelColor([inPanel("green"), inPanel("blue")]), green)
  expectColor(await getPanelColor([inPanel(), inPanel("blue")]), green)
  // Without a board in the panel, the panel keeps the default color.
  expectColor(await getPanelColor([{ color: "blue" }]), green)
  // covered_with_solder_mask defaults to true.
  expectColor(
    await getPanelColor([inPanel("blue")], {
      covered_with_solder_mask: undefined,
    }),
    blue,
  )
  // A panel without solder mask keeps the default color, as before.
  expectColor(
    await getPanelColor([inPanel("blue")], { covered_with_solder_mask: false }),
    green,
  )
})
