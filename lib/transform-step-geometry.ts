import {
  Axis2Placement3D,
  CartesianPoint,
  Circle,
  Direction2D,
  Ellipse,
  type Entity,
  Ref,
  Unknown,
  Vector,
} from "stepts"

const DIMENSIONAL_PROPERTY_KEYS = [
  "radius",
  "majorRadius",
  "minorRadius",
  "semiAxis1",
  "semiAxis2",
  "magnitude",
] as const

const UNKNOWN_SCALED_ARG_INDEXES: Readonly<Record<string, readonly number[]>> =
  {
    OFFSET_SURFACE: [2],
    OFFSET_CURVE_2D: [2],
    OFFSET_CURVE_3D: [2],
    DEGENERATE_TOROIDAL_SURFACE: [2, 3],
  }

function getReferencedEntity(
  entityById: ReadonlyMap<number, Entity>,
  reference: unknown,
): Entity | undefined {
  if (
    typeof reference === "object" &&
    reference !== null &&
    "id" in reference &&
    typeof reference.id === "number"
  ) {
    return entityById.get(reference.id)
  }
  return undefined
}

function extractStepRefId(arg: string | undefined): number | undefined {
  if (typeof arg !== "string") return undefined
  const match = /^#(\d+)$/.exec(arg.trim())
  return match ? Number(match[1]) : undefined
}

function collectIdsFromValue(
  value: unknown,
  ids: Set<number>,
  seen: Set<object>,
) {
  if (!value) return
  if (value instanceof Ref) {
    ids.add(Number(value.id))
    return
  }
  if (value instanceof Unknown) {
    for (const arg of value.args) {
      if (typeof arg !== "string") continue
      const unquoted = arg.replace(/'(?:''|[^'])*'/g, "")
      for (const match of unquoted.matchAll(/#(\d+)/g)) {
        ids.add(Number(match[1]))
      }
    }
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectIdsFromValue(item, ids, seen)
    }
    return
  }
  if (typeof value === "object") {
    if (seen.has(value)) return
    seen.add(value)
    for (const fieldValue of Object.values(value as Record<string, unknown>)) {
      collectIdsFromValue(fieldValue, ids, seen)
    }
  }
}

function isConsistentEntityMap(
  entries: ReadonlyArray<readonly [number, Entity]>,
  entityById: ReadonlyMap<number, Entity>,
  referencedIds: ReadonlySet<number>,
): boolean {
  for (const id of referencedIds) {
    if (!entityById.has(id)) return false
  }
  for (const [, entity] of entries) {
    if (entity instanceof Axis2Placement3D) {
      if (
        getReferencedEntity(entityById, entity.location)?.type !==
        "CARTESIAN_POINT"
      ) {
        return false
      }
      if (
        entity.axis instanceof Ref &&
        getReferencedEntity(entityById, entity.axis)?.type !== "DIRECTION"
      ) {
        return false
      }
      if (
        entity.refDirection instanceof Ref &&
        getReferencedEntity(entityById, entity.refDirection)?.type !==
          "DIRECTION"
      ) {
        return false
      }
    } else if (entity instanceof Vector) {
      if (
        getReferencedEntity(entityById, entity.orientation)?.type !==
        "DIRECTION"
      ) {
        return false
      }
    } else if (entity instanceof Circle || entity instanceof Ellipse) {
      const placementType = getReferencedEntity(
        entityById,
        entity.placement,
      )?.type
      if (
        placementType !== "AXIS2_PLACEMENT_3D" &&
        placementType !== "AXIS2_PLACEMENT_2D"
      ) {
        return false
      }
    } else if (
      entity instanceof Unknown &&
      entity.type === "AXIS2_PLACEMENT_2D"
    ) {
      const locationId = extractStepRefId(entity.args[1])
      if (
        locationId === undefined ||
        entityById.get(locationId)?.type !== "CARTESIAN_POINT"
      ) {
        return false
      }
      const refDirId = extractStepRefId(entity.args[2])
      if (
        refDirId !== undefined &&
        entityById.get(refDirId)?.type !== "DIRECTION"
      ) {
        return false
      }
    }
  }
  return true
}

function resolveEntityMap(
  entries: ReadonlyArray<readonly [number, Entity]>,
): ReadonlyMap<number, Entity> {
  const directMap = new Map<number, Entity>(entries)
  const referencedIds = new Set<number>()
  const seen = new Set<object>()
  for (const [, entity] of entries) {
    collectIdsFromValue(entity, referencedIds, seen)
  }
  if (
    referencedIds.size === 0 ||
    isConsistentEntityMap(entries, directMap, referencedIds)
  ) {
    return directMap
  }
  // importStepModelGeometry remaps Ref IDs to sequential targetRepo IDs while keeping oldIds in entries.
  let minRef = Number.POSITIVE_INFINITY
  let maxRef = Number.NEGATIVE_INFINITY
  for (const id of referencedIds) {
    if (id < minRef) minRef = id
    if (id > maxRef) maxRef = id
  }
  const minBaseId = Math.max(1, maxRef - entries.length + 1)
  for (let baseId = minBaseId; baseId <= minRef; baseId++) {
    const candidateMap = new Map<number, Entity>()
    for (let index = 0; index < entries.length; index++) {
      candidateMap.set(baseId + index, entries[index][1])
    }
    if (isConsistentEntityMap(entries, candidateMap, referencedIds)) {
      return candidateMap
    }
  }
  return directMap
}

/** Bake local origin and uniform scale into BREP geometry, preserving analytic surfaces. */
export function transformStepGeometry(
  entries: ReadonlyArray<readonly [number, Entity]>,
  origin: { x: number; y: number; z: number },
  scale: number,
) {
  if (
    !Number.isFinite(origin.x) ||
    !Number.isFinite(origin.y) ||
    !Number.isFinite(origin.z)
  ) {
    throw new Error("STEP model origin must contain finite coordinates")
  }
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error("STEP model scale must be a positive finite number")
  }
  const entityById = resolveEntityMap(entries)
  for (const [, entity] of entries) {
    if (entity instanceof CartesianPoint) {
      entity.x = (entity.x - origin.x) * scale
      entity.y = (entity.y - origin.y) * scale
      entity.z = (entity.z - origin.z) * scale
    }
    const is2dUvVector =
      entity instanceof Vector &&
      getReferencedEntity(entityById, entity.orientation) instanceof Direction2D
    const is2dUvConic =
      (entity instanceof Circle || entity instanceof Ellipse) &&
      getReferencedEntity(entityById, entity.placement)?.type ===
        "AXIS2_PLACEMENT_2D"
    if (!is2dUvVector && !is2dUvConic) {
      // Dimensional parameters of the 3D analytic entities supported by stepts.
      for (const key of DIMENSIONAL_PROPERTY_KEYS) {
        const properties = entity as unknown as Record<string, unknown>
        if (typeof properties[key] === "number") properties[key] *= scale
      }
    }
    if (entity instanceof Unknown) {
      const scaledArgIndexes = UNKNOWN_SCALED_ARG_INDEXES[entity.type]
      if (scaledArgIndexes) {
        for (const argIndex of scaledArgIndexes) {
          const raw = entity.args[argIndex]
          const numericValue =
            typeof raw === "number"
              ? raw
              : typeof raw === "string" && raw.trim() !== ""
                ? Number(raw)
                : Number.NaN
          if (Number.isFinite(numericValue)) {
            entity.args[argIndex] = String(numericValue * scale)
          }
        }
      }
    }
  }
}
