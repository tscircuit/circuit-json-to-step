import type { CircuitJson, PcbBoard, PcbStiffener } from "circuit-json"
import { getStiffenerMaterialColor } from "./get-stiffener-material-color"
import {
  getStiffenerWorldOutline,
  type Point2,
} from "./get-stiffener-world-outline"

export interface ResolvedStiffenerEntry {
  id: string
  name: string
  outline: Point2[]
  bottomZ: number
  topZ: number
  color: [number, number, number]
}

export interface ResolveStiffenerEntriesOptions {
  circuitJson: CircuitJson
  fallbackBoardThickness: number
  boardThicknessOverride?: number
}

type PcbBoardId = PcbBoard["pcb_board_id"]

export function resolveStiffenerEntries({
  circuitJson,
  fallbackBoardThickness,
  boardThicknessOverride,
}: ResolveStiffenerEntriesOptions): ResolvedStiffenerEntry[] {
  const hasPanel = circuitJson.some((item) => item.type === "pcb_panel")
  const boardsById = new Map<PcbBoardId, PcbBoard>()
  for (const item of circuitJson) {
    if (item.type === "pcb_board" && item.pcb_board_id) {
      boardsById.set(item.pcb_board_id, item)
    }
  }

  const entries: ResolvedStiffenerEntry[] = []
  for (const item of circuitJson) {
    if (item.type !== "pcb_stiffener") continue
    const stiffener = item as PcbStiffener
    const board = boardsById.get(stiffener.pcb_board_id)
    if (!board) continue

    const thickness = stiffener.thickness
    const adhesive = stiffener.adhesive_thickness ?? 0
    if (
      !Number.isFinite(thickness) ||
      thickness <= 0 ||
      !Number.isFinite(adhesive) ||
      adhesive < 0 ||
      (stiffener.layer !== "top" && stiffener.layer !== "bottom")
    ) {
      continue
    }

    const boardThickness =
      typeof boardThicknessOverride === "number" &&
      Number.isFinite(boardThicknessOverride) &&
      boardThicknessOverride > 0
        ? boardThicknessOverride
        : hasPanel
          ? fallbackBoardThickness
          : typeof board.thickness === "number" &&
              Number.isFinite(board.thickness) &&
              board.thickness > 0
            ? board.thickness
            : fallbackBoardThickness
    if (!Number.isFinite(boardThickness) || boardThickness <= 0) continue

    const outline = getStiffenerWorldOutline(
      stiffener,
      board.center ?? { x: 0, y: 0 },
    )
    if (!outline) continue

    const near = boardThickness / 2 + adhesive
    const far = near + thickness
    const bottomZ = stiffener.layer === "top" ? near : -far
    const topZ = stiffener.layer === "top" ? far : -near

    entries.push({
      id: stiffener.pcb_stiffener_id,
      name: stiffener.name?.trim() || stiffener.pcb_stiffener_id,
      outline,
      bottomZ,
      topZ,
      color: getStiffenerMaterialColor(stiffener.material),
    })
  }

  return entries
}
