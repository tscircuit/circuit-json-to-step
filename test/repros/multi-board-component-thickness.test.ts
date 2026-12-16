import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../../lib/index"
import { importStepWithOcct } from "../utils/occt/importer"

test("multi-board assembly resolves component board thickness when one board omits explicit thickness", async () => {
  const circuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "LEFT_PCB",
      width: 10,
      height: 6,
      thickness: 1.6,
      center: { x: -15, y: 0 },
    },
    {
      type: "pcb_board",
      pcb_board_id: "RIGHT_PCB",
      width: 10,
      height: 6,
      // omitted thickness defaults to 1.6mm
      center: { x: 15, y: 0 },
    },
    {
      type: "source_component",
      source_component_id: "r1",
      name: "R1",
      ftype: "simple_resistor",
    },
    {
      type: "pcb_component",
      pcb_component_id: "r1_pcb",
      source_component_id: "r1",
      center: { x: 15, y: 0 },
      width: 2,
      height: 1,
      layer: "top",
      rotation: 0,
    },
    {
      type: "cad_component",
      cad_component_id: "r1_model",
      source_component_id: "r1",
      pcb_component_id: "r1_pcb",
      show_as_bounding_box: true,
      size: { x: 2, y: 1, z: 0.6 },
    },
  ] as unknown as CircuitJson

  const step = await circuitJsonToStep(circuitJson, { exportMode: "assembly" })
  const imported = await importStepWithOcct(step)
  expect(imported.success).toBe(true)
  expect(
    imported.root.children[0]!.children.map((child: any) => child.name),
  ).toEqual(["LEFT_PCB", "RIGHT_PCB", "R1"])
})

test("multi-board assembly with distinct board thicknesses resolves components via board ID or spatial bounds", async () => {
  const circuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "MAIN_PCB",
      width: 10,
      height: 6,
      thickness: 1.6,
      center: { x: -15, y: 0 },
    },
    {
      type: "pcb_board",
      pcb_board_id: "FLEX_PCB",
      width: 8,
      height: 4,
      thickness: 0.4,
      center: { x: 15, y: 0 },
    },
    {
      type: "source_component",
      source_component_id: "u1",
      name: "U1",
      ftype: "simple_chip",
    },
    {
      type: "pcb_component",
      pcb_component_id: "u1_pcb",
      source_component_id: "u1",
      positioned_relative_to_pcb_board_id: "MAIN_PCB",
      center: { x: -15, y: 0 },
      width: 2,
      height: 2,
      layer: "top",
      rotation: 0,
    },
    {
      type: "cad_component",
      cad_component_id: "u1_model",
      source_component_id: "u1",
      pcb_component_id: "u1_pcb",
      show_as_bounding_box: true,
      size: { x: 2, y: 2, z: 1 },
    },
    {
      type: "source_component",
      source_component_id: "r_flex",
      name: "R_FLEX",
      ftype: "simple_resistor",
    },
    {
      type: "pcb_component",
      pcb_component_id: "r_flex_pcb",
      source_component_id: "r_flex",
      // No subcircuit_id or board_id: resolved spatially onto FLEX_PCB (0.4mm thick)
      center: { x: 15, y: 0 },
      width: 2,
      height: 1,
      layer: "top",
      rotation: 0,
    },
    {
      type: "cad_component",
      cad_component_id: "r_flex_model",
      source_component_id: "r_flex",
      pcb_component_id: "r_flex_pcb",
      show_as_bounding_box: true,
      size: { x: 2, y: 1, z: 0.5 },
    },
  ] as unknown as CircuitJson

  const step = await circuitJsonToStep(circuitJson, { exportMode: "assembly" })
  const imported = await importStepWithOcct(step)
  expect(imported.success).toBe(true)
  const children = imported.root.children[0]!.children
  expect(children.map((child: any) => child.name)).toEqual([
    "MAIN_PCB",
    "FLEX_PCB",
    "U1",
    "R_FLEX",
  ])

  const u1MeshIndex = children.find((c: any) => c.name === "U1")!.meshes[0]!
  const u1Z = imported.meshes[u1MeshIndex]!.attributes.position.array.filter(
    (_: number, i: number) => i % 3 === 2,
  )
  expect(Math.min(...u1Z)).toBeCloseTo(0.8, 3)

  const flexMeshIndex = children.find((c: any) => c.name === "R_FLEX")!
    .meshes[0]!
  const flexZ = imported.meshes[
    flexMeshIndex
  ]!.attributes.position.array.filter((_: number, i: number) => i % 3 === 2)
  expect(Math.min(...flexZ)).toBeCloseTo(0.2, 3)

  await expect(step).toMatchStepSnapshot(
    import.meta.path,
    "multi-board-rigid-flex",
  )
})
