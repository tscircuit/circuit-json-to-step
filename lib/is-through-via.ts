import type { CircuitJson, PcbVia } from "circuit-json"

/**
 * Whether an element is a via whose barrel runs from the top copper layer to
 * the bottom one, and so is drilled through the board.
 *
 * Blind vias (an outer layer to an inner layer) and buried vias (inner layers
 * only) stop inside the board. The STEP substrate is a single solid with no
 * inner-layer depths, so they are not drilled at all rather than cut through.
 */
export function isThroughVia(element: CircuitJson[number]): element is PcbVia {
  if (element.type !== "pcb_via") return false
  if (
    typeof element.hole_diameter !== "number" ||
    !Number.isFinite(element.hole_diameter) ||
    element.hole_diameter <= 0
  ) {
    return false
  }
  if (element.through_hole !== undefined) return element.through_hole
  if (
    element.topmost_drill_layer !== undefined &&
    element.topmost_drill_layer !== "top"
  ) {
    return false
  }
  if (
    element.bottommost_drill_layer !== undefined &&
    element.bottommost_drill_layer !== "bottom"
  ) {
    return false
  }
  if (
    element.topmost_drill_layer === "top" &&
    element.bottommost_drill_layer === "bottom"
  ) {
    return true
  }
  // `layers` lists every copper layer the barrel crosses; core writes it and
  // the Gerber drill export reads it. The deprecated from/to pair may only
  // describe a trace's layer change, so it is a fallback for older JSON.
  const layers = element.layers?.length
    ? element.layers
    : [element.from_layer, element.to_layer].filter(
        (layer) => layer !== undefined,
      )
  // No span information: assume a through via, as the drill export does.
  if (layers.length === 0) return true
  return layers.includes("top") && layers.includes("bottom")
}
