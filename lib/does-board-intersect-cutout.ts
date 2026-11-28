import type { CircuitJson } from "circuit-json"
import { applyCutoutsToBoardOutline } from "./cutout-geometry"

type Board = Extract<CircuitJson[number], { type: "pcb_board" }>
type Cutout = Extract<CircuitJson[number], { type: "pcb_cutout" }>

export function doesBoardIntersectCutout(
  board: Board,
  cutout: Cutout,
): boolean {
  const halfWidth = (board.width ?? Number.NaN) / 2
  const halfHeight = (board.height ?? Number.NaN) / 2
  const boardOutline = board.outline?.length
    ? board.outline
    : Number.isFinite(halfWidth) && Number.isFinite(halfHeight)
      ? [
          { x: board.center.x - halfWidth, y: board.center.y - halfHeight },
          { x: board.center.x + halfWidth, y: board.center.y - halfHeight },
          { x: board.center.x + halfWidth, y: board.center.y + halfHeight },
          { x: board.center.x - halfWidth, y: board.center.y + halfHeight },
        ]
      : null
  if (!boardOutline || boardOutline.length < 3) return false

  const clipped = applyCutoutsToBoardOutline({
    outline: boardOutline,
    cutouts: [cutout],
  })
  return clipped.internalCutouts.length > 0 || clipped.outline !== boardOutline
}
