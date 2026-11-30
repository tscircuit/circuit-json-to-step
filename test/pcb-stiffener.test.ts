import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { circuitJsonToStep } from "../lib/index"
import { getMeshBounds } from "./utils/get-mesh-bounds"
import { importStepWithOcct } from "./utils/occt/importer"

const srgbToLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4

test("exports rotated rect and polygon pcb_stiffener solids on top and bottom layers", async () => {
  const circuit: CircuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "board_1",
      width: 30,
      height: 20,
      thickness: 0.2,
      num_layers: 2,
      material: "flex",
      center: { x: 10, y: -5 },
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "stiff_top_rect",
      pcb_board_id: "board_1",
      name: "Top Polyimide",
      layer: "top",
      material: "polyimide",
      shape: "rect",
      center: { x: 2, y: 3 },
      width: 8,
      height: 4,
      rotation: 90,
      thickness: 0.25,
      adhesive_thickness: 0.05,
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "stiff_bottom_poly",
      pcb_board_id: "board_1",
      layer: "bottom",
      material: "fr4",
      shape: "polygon",
      outline: [
        { x: -6, y: -2 },
        { x: -6, y: 2 },
        { x: -2, y: 2 },
        { x: -4, y: -2 },
        { x: -6, y: -2 },
      ],
      thickness: 0.8,
    },
  ]

  const imported = await importStepWithOcct(await circuitJsonToStep(circuit))
  expect(imported.meshes.map((mesh) => mesh.name)).toEqual([
    "PCB",
    "Top Polyimide",
    "stiff_bottom_poly",
  ])

  const topMesh = imported.meshes.find((mesh) => mesh.name === "Top Polyimide")!
  const topBounds = getMeshBounds(topMesh)
  expect(topBounds.minX).toBeCloseTo(10, 3)
  expect(topBounds.maxX).toBeCloseTo(14, 3)
  expect(topBounds.minY).toBeCloseTo(-6, 3)
  expect(topBounds.maxY).toBeCloseTo(2, 3)
  expect(topBounds.minZ).toBeCloseTo(0.15, 3)
  expect(topBounds.maxZ).toBeCloseTo(0.4, 3)
  expect(topMesh.color![0]).toBeCloseTo(srgbToLinear(0xbd / 255), 3)
  expect(topMesh.color![1]).toBeCloseTo(srgbToLinear(0x7f / 255), 3)
  expect(topMesh.color![2]).toBeCloseTo(srgbToLinear(0x27 / 255), 3)

  const bottomMesh = imported.meshes.find(
    (mesh) => mesh.name === "stiff_bottom_poly",
  )!
  const bottomBounds = getMeshBounds(bottomMesh)
  expect(bottomBounds.minX).toBeCloseTo(4, 3)
  expect(bottomBounds.maxX).toBeCloseTo(8, 3)
  expect(bottomBounds.minY).toBeCloseTo(-7, 3)
  expect(bottomBounds.maxY).toBeCloseTo(-3, 3)
  expect(bottomBounds.minZ).toBeCloseTo(-0.9, 3)
  expect(bottomBounds.maxZ).toBeCloseTo(-0.1, 3)
  expect(bottomMesh.color![0]).toBeCloseTo(srgbToLinear(0x87 / 255), 3)
  expect(bottomMesh.color![1]).toBeCloseTo(srgbToLinear(0x95 / 255), 3)
  expect(bottomMesh.color![2]).toBeCloseTo(srgbToLinear(0x68 / 255), 3)
})

test("respects per-board thickness, boardThickness override, metal colors, and panel thickness", async () => {
  const multiBoardCircuit: CircuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "thin_board",
      width: 10,
      height: 10,
      thickness: 0.4,
      num_layers: 2,
      material: "fr4",
      center: { x: -10, y: 0 },
    },
    {
      type: "pcb_board",
      pcb_board_id: "thick_board",
      width: 10,
      height: 10,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
      center: { x: 10, y: 0 },
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "steel_stiffener",
      pcb_board_id: "thin_board",
      layer: "top",
      material: "stainless_steel",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      thickness: 0.5,
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "aluminum_stiffener",
      pcb_board_id: "thick_board",
      layer: "top",
      material: "aluminum",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      thickness: 0.5,
    },
  ]

  const defaultImported = await importStepWithOcct(
    await circuitJsonToStep(multiBoardCircuit),
  )
  const steelBounds = getMeshBounds(
    defaultImported.meshes.find((m) => m.name === "steel_stiffener")!,
  )
  const aluMesh = defaultImported.meshes.find(
    (m) => m.name === "aluminum_stiffener",
  )!
  const aluBounds = getMeshBounds(aluMesh)
  expect(steelBounds.minZ).toBeCloseTo(0.2, 3)
  expect(steelBounds.maxZ).toBeCloseTo(0.7, 3)
  expect(aluBounds.minZ).toBeCloseTo(0.8, 3)
  expect(aluBounds.maxZ).toBeCloseTo(1.3, 3)
  expect(aluMesh.color![0]).toBeCloseTo(srgbToLinear(0xb8 / 255), 3)
  expect(aluMesh.color![1]).toBeCloseTo(srgbToLinear(0xbd / 255), 3)
  expect(aluMesh.color![2]).toBeCloseTo(srgbToLinear(0xc4 / 255), 3)

  const overrideImported = await importStepWithOcct(
    await circuitJsonToStep(multiBoardCircuit, { boardThickness: 2.0 }),
  )
  const overrideSteelBounds = getMeshBounds(
    overrideImported.meshes.find((m) => m.name === "steel_stiffener")!,
  )
  expect(overrideSteelBounds.minZ).toBeCloseTo(1.0, 3)
  expect(overrideSteelBounds.maxZ).toBeCloseTo(1.5, 3)

  const panelCircuit: CircuitJson = [
    {
      type: "pcb_panel",
      pcb_panel_id: "panel_1",
      width: 40,
      height: 30,
      thickness: 1.2,
      covered_with_solder_mask: true,
      center: { x: 0, y: 0 },
    },
    {
      type: "pcb_board",
      pcb_board_id: "board_in_panel",
      width: 10,
      height: 10,
      thickness: 0.4,
      num_layers: 2,
      material: "fr4",
      center: { x: 5, y: 0 },
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "panel_stiffener",
      pcb_board_id: "board_in_panel",
      layer: "top",
      material: "fr4",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      thickness: 0.3,
    },
  ]
  const panelImported = await importStepWithOcct(
    await circuitJsonToStep(panelCircuit),
  )
  const panelStiffBounds = getMeshBounds(
    panelImported.meshes.find((m) => m.name === "panel_stiffener")!,
  )
  expect(panelStiffBounds.minZ).toBeCloseTo(0.6, 3)
  expect(panelStiffBounds.maxZ).toBeCloseTo(0.9, 3)
})

test("safely skips invalid or orphaned pcb_stiffener elements", async () => {
  const circuit: CircuitJson = [
    {
      type: "pcb_board",
      pcb_board_id: "board_1",
      width: 20,
      height: 10,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
      center: { x: 0, y: 0 },
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "orphan_stiffener",
      pcb_board_id: "missing_board",
      layer: "top",
      material: "fr4",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      thickness: 0.3,
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "zero_thickness",
      pcb_board_id: "board_1",
      layer: "top",
      material: "fr4",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      thickness: 0,
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "negative_adhesive",
      pcb_board_id: "board_1",
      layer: "top",
      material: "fr4",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      thickness: 0.3,
      adhesive_thickness: -0.1,
    },
    {
      type: "pcb_stiffener",
      pcb_stiffener_id: "degenerate_polygon",
      pcb_board_id: "board_1",
      layer: "top",
      material: "fr4",
      shape: "polygon",
      outline: [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 4, y: 0 },
      ],
      thickness: 0.3,
    },
  ]

  const imported = await importStepWithOcct(await circuitJsonToStep(circuit))
  expect(imported.meshes.map((mesh) => mesh.name)).toEqual(["PCB"])
})
