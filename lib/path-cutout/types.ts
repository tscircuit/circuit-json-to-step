export interface Point {
  x: number
  y: number
}

export interface PathCutoutLike {
  shape: "path"
  route?: Point[]
  slot_width?: number
  slot_length?: number
  space_between_slots?: number
  slot_corner_radius?: number
}

export interface ExpandedRectCutout {
  shape: "rect"
  center: Point
  width: number
  height: number
  rotation: number
  corner_radius: number
}

export interface ExpandedPolygonCutout {
  shape: "polygon"
  points: Point[]
}

export type ExpandedCutout = ExpandedRectCutout | ExpandedPolygonCutout
