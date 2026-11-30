import type { PcbStiffener } from "circuit-json"

const POLYIMIDE_COLOR_RGB: [number, number, number] = [
  0xbd / 255,
  0x7f / 255,
  0x27 / 255,
]
const FR4_COLOR_RGB: [number, number, number] = [
  0x87 / 255,
  0x95 / 255,
  0x68 / 255,
]
const METAL_STIFFENER_COLOR_RGB: [number, number, number] = [
  0xb8 / 255,
  0xbd / 255,
  0xc4 / 255,
]

export function getStiffenerMaterialColor(
  material: PcbStiffener["material"],
): [number, number, number] {
  if (material === "polyimide") return POLYIMIDE_COLOR_RGB
  if (material === "fr4") return FR4_COLOR_RGB
  return METAL_STIFFENER_COLOR_RGB
}
