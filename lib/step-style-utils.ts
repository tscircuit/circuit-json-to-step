import Color from "color"
import type { Entity, Ref, Repository } from "stepts"
import {
  ColourRgb,
  FillAreaStyle,
  FillAreaStyleColour,
  PresentationStyleAssignment,
  StyledItem,
  SurfaceSideStyle,
  SurfaceStyleFillArea,
  SurfaceStyleUsage,
} from "stepts"

export const PCB_SUBSTRATE_COLOR_RGB: [number, number, number] = [0.2, 0.6, 0.2]

// Colors of the non-green solderMaskColor presets, as the 3D viewer shows them
// (tscircuit/3d-viewer src/utils/soldermask-color.ts).
const SOLDER_MASK_PRESET_HEX: Record<string, string> = {
  red: "#650202",
  blue: "#003f7d",
  purple: "#4c1d69",
  black: "#071014",
  white: "#dddddd",
  yellow: "#dcc84a",
}

const MAX_COLOR_LENGTH = 64

/**
 * Color of a board in STEP: its solder_mask_color, as a preset name or any
 * CSS color the color package parses (#rrggbb, rgb(), hsl(), color names).
 * A green, missing, "not_specified", transparent, over-long or unparseable
 * mask color keeps the default green substrate color, as before
 * solder_mask_color was read.
 */
export function getBoardColorRgb(board?: {
  solder_mask_color?: unknown
}): [number, number, number] {
  const maskColor = board?.solder_mask_color
  if (typeof maskColor !== "string") return PCB_SUBSTRATE_COLOR_RGB
  const requested = maskColor.trim().toLowerCase()
  // CSS colors are short. Longer strings are not parsed at all, because the
  // color package's regular expressions slow down sharply on long input.
  if (
    requested === "green" ||
    requested === "not_specified" ||
    requested.length > MAX_COLOR_LENGTH
  )
    return PCB_SUBSTRATE_COLOR_RGB
  const css = Object.hasOwn(SOLDER_MASK_PRESET_HEX, requested)
    ? SOLDER_MASK_PRESET_HEX[requested]!
    : requested
  let color: ReturnType<typeof Color>
  try {
    color = Color(css)
  } catch {
    // Not a color: keep the default, as the export did before.
    return PCB_SUBSTRATE_COLOR_RGB
  }
  // A fully transparent mask has no color to show.
  if (color.alpha() === 0) return PCB_SUBSTRATE_COLOR_RGB
  const [r, g, b] = color.rgb().unitArray()
  // Values such as "rgb(.%, .%, .%)" parse to NaN channels.
  if (![r, g, b].every(Number.isFinite)) return PCB_SUBSTRATE_COLOR_RGB
  // Round to 8 bits per channel. A tiny channel such as 4e-7 would otherwise
  // be written in exponent notation, which STEP readers reject.
  return [r!, g!, b!].map((channel) => Math.round(channel * 255) / 255) as [
    number,
    number,
    number,
  ]
}

export type StyleCache = Map<string, Ref<PresentationStyleAssignment>>

type StyledItemOptions = {
  itemRef: Ref<Entity>
  rgb: [number, number, number]
  styleCache: StyleCache
  name?: string
}

type StyledItemsOptions = {
  itemRefs: ReadonlyArray<Ref<Entity>>
  rgb: [number, number, number]
  styleCache: StyleCache
  name?: string
}

export function createStyleCache(): StyleCache {
  return new Map<string, Ref<PresentationStyleAssignment>>()
}

export function createStyledItem(
  repo: Repository,
  options: StyledItemOptions,
): Ref<StyledItem> {
  const { itemRef, rgb, styleCache, name = "color" } = options
  const key = rgb.map((value) => value.toFixed(6)).join(",")
  let presStyle = styleCache.get(key)

  if (!presStyle) {
    const color = repo.add(new ColourRgb("", rgb[0], rgb[1], rgb[2]))
    const fillColor = repo.add(new FillAreaStyleColour("", color))
    const fillStyle = repo.add(new FillAreaStyle("", [fillColor]))
    const surfaceFill = repo.add(new SurfaceStyleFillArea(fillStyle))
    const surfaceSide = repo.add(new SurfaceSideStyle("", [surfaceFill]))
    const surfaceUsage = repo.add(new SurfaceStyleUsage(".BOTH.", surfaceSide))
    presStyle = repo.add(new PresentationStyleAssignment([surfaceUsage]))
    styleCache.set(key, presStyle)
  }

  return repo.add(new StyledItem(name, [presStyle], itemRef))
}

export function createStyledItems(
  repo: Repository,
  options: StyledItemsOptions,
): Ref<StyledItem>[] {
  const { itemRefs, rgb, styleCache, name } = options
  return itemRefs.map((itemRef) =>
    createStyledItem(repo, { itemRef, rgb, styleCache, name }),
  )
}
