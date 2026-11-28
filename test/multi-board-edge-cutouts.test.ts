import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../lib/index"
import boards from "./basics/basics23/basics23.json"
import { readBoardShell } from "./repros/bottom-face-winding/read-board-shell"

type Cutout = Extract<CircuitJson[number], { type: "pcb_cutout" }>

test("scopes edge-notched pcb_cutouts to their intersecting board in multi-board assemblies", async () => {
  const [leftBoard, rightBoard] = boards as CircuitJson
  if (leftBoard?.type !== "pcb_board" || rightBoard?.type !== "pcb_board") {
    throw new Error("Expected two board fixtures")
  }

  const outlinedLeftBoard = {
    ...leftBoard,
    outline: [
      { x: -20, y: -3 },
      { x: -10, y: -3 },
      { x: -10, y: 3 },
      { x: -20, y: 3 },
    ],
  }
  const rightEdgeNotch: Cutout = {
    type: "pcb_cutout",
    pcb_cutout_id: "left_board_right_edge_notch",
    shape: "rect",
    center: { x: -10, y: 0 },
    width: 2,
    height: 2,
  }
  const outsideCenterNotch: Cutout = {
    ...rightEdgeNotch,
    pcb_cutout_id: "left_board_outer_edge_notch",
    center: { x: -20.5, y: 0 },
  }

  const assemblyStep = await circuitJsonToStep(
    [outlinedLeftBoard, rightBoard, rightEdgeNotch, outsideCenterNotch],
    { exportMode: "assembly" },
  )
  expect(assemblyStep).toContain("PRODUCT('LEFT_PCB'")
  expect(assemblyStep).toContain("PRODUCT('RIGHT_PCB'")
  const planeCount = assemblyStep.match(/= PLANE\(/g)?.length ?? 0
  expect(planeCount).toBe(6 + 6 + 8)

  const spanningBothBoards: Cutout = {
    ...rightEdgeNotch,
    pcb_cutout_id: "ambiguous_spanning_cutout",
    center: { x: 0, y: 0 },
    width: 30,
    height: 2,
  }
  await expect(
    circuitJsonToStep([outlinedLeftBoard, rightBoard, spanningBothBoards], {
      exportMode: "assembly",
    }),
  ).rejects.toThrow("Cannot determine which PCB owns a hole or cutout")

  const singleLeftStep = await circuitJsonToStep(
    [outlinedLeftBoard, rightEdgeNotch, outsideCenterNotch],
    { exportMode: "pcb" },
  )
  expect(readBoardShell(singleLeftStep).inconsistentEdges).toEqual([])
})
