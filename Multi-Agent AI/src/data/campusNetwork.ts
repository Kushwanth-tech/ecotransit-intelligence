import {
  GRID_ROAD_SEGMENTS,
  LAYOUT_STOPS,
  SHUTTLE_GRID_PATROLS,
  type GridPoint,
  type PatrolLegSpec,
  type RouteId,
} from './campusLayout'

export type { RouteId, GridPoint, PatrolLegSpec }

export interface RouteDefinition {
  id: RouteId
  name: string
  shortName: string
  color: string
  badgeBg: string
  description: string
}

export const ROUTE_DEFINITIONS: Record<RouteId, RouteDefinition> = {
  A: {
    id: 'A',
    name: 'Main Gate Avenue',
    shortName: 'Main Gate Ave',
    color: '#059669',
    badgeBg: 'rgba(5, 150, 105, 0.14)',
    description: 'South Gate ↔ Central Plaza ↔ North Hostel',
  },
  B: {
    id: 'B',
    name: 'Academic West Loop',
    shortName: 'Academic Loop',
    color: '#0284C7',
    badgeBg: 'rgba(2, 132, 199, 0.14)',
    description: 'Central Plaza ↔ Academic ↔ Library ↔ North',
  },
  C: {
    id: 'C',
    name: 'Hostel East Loop',
    shortName: 'Hostel Loop',
    color: '#EA580C',
    badgeBg: 'rgba(234, 88, 12, 0.14)',
    description: 'Central Plaza ↔ Hostel ↔ Himalaya Mess',
  },
  D: {
    id: 'D',
    name: 'Express East-West Avenue',
    shortName: 'Express D',
    color: '#7C3AED',
    badgeBg: 'rgba(124, 58, 237, 0.14)',
    description: 'Direct shortcut: Academic ↔ Central ↔ Research Park',
  },
  E: {
    id: 'E',
    name: 'Outer Campus Perimeter',
    shortName: 'Perimeter E',
    color: '#D97706',
    badgeBg: 'rgba(217, 119, 6, 0.14)',
    description: 'Outer rectangular campus ring street',
  },
}

export const ROUTE_LIST: RouteDefinition[] = [
  ROUTE_DEFINITIONS.A,
  ROUTE_DEFINITIONS.B,
  ROUTE_DEFINITIONS.C,
  ROUTE_DEFINITIONS.D,
  ROUTE_DEFINITIONS.E,
]

/** Build undirected stop-to-stop graph edges strictly along the orthogonal campus grid */
export interface GraphEdge {
  id: string
  routeId: RouteId
  from: string
  to: string
  waypoints: GridPoint[]
  lengthKm: number
}

export const NETWORK_EDGES: GraphEdge[] = [
  {
    id: 'A-mg-gc',
    routeId: 'A',
    from: 'main-gate',
    to: 'gajendra-circle',
    waypoints: [{ x: 7.5, z: 20 }, { x: 0, z: 20 }, { x: 0, z: -6.5 }],
    lengthKm: 0.72,
  },
  {
    id: 'A-gc-hz',
    routeId: 'A',
    from: 'gajendra-circle',
    to: 'hostel-zone',
    waypoints: [{ x: 0, z: -6.5 }, { x: 0, z: -20 }, { x: 11, z: -20 }],
    lengthKm: 0.56,
  },
  {
    id: 'B-gc-cl',
    routeId: 'B',
    from: 'gajendra-circle',
    to: 'central-library',
    waypoints: [{ x: 0, z: -6.5 }, { x: 0, z: -20 }, { x: -13, z: -20 }],
    lengthKm: 0.6,
  },
  {
    id: 'B-cl-az',
    routeId: 'B',
    from: 'central-library',
    to: 'academic-zone',
    waypoints: [{ x: -13, z: -20 }, { x: -26, z: -20 }, { x: -26, z: -8.5 }],
    lengthKm: 0.58,
  },
  {
    id: 'B-cl-hz',
    routeId: 'E',
    from: 'central-library',
    to: 'hostel-zone',
    waypoints: [{ x: -13, z: -20 }, { x: 11, z: -20 }],
    lengthKm: 0.56,
  },
  {
    id: 'C-hz-hm',
    routeId: 'C',
    from: 'hostel-zone',
    to: 'himalaya-mess',
    waypoints: [{ x: 11, z: -20 }, { x: 26, z: -20 }, { x: 26, z: -10 }],
    lengthKm: 0.58,
  },
  {
    id: 'C-hm-rp',
    routeId: 'E',
    from: 'himalaya-mess',
    to: 'research-park',
    waypoints: [{ x: 26, z: -10 }, { x: 26, z: 6.5 }],
    lengthKm: 0.42,
  },
  {
    id: 'D-az-rp',
    routeId: 'D',
    from: 'academic-zone',
    to: 'research-park',
    waypoints: [{ x: -26, z: -8.5 }, { x: -26, z: 0 }, { x: 26, z: 0 }, { x: 26, z: 6.5 }],
    lengthKm: 1.18,
  },
  {
    id: 'E-rp-mg',
    routeId: 'E',
    from: 'research-park',
    to: 'main-gate',
    waypoints: [{ x: 26, z: 6.5 }, { x: 26, z: 20 }, { x: 7.5, z: 20 }],
    lengthKm: 0.74,
  },
  {
    id: 'E-mg-sc',
    routeId: 'E',
    from: 'main-gate',
    to: 'sports-complex',
    waypoints: [{ x: 7.5, z: 20 }, { x: -13, z: 20 }],
    lengthKm: 0.5,
  },
  {
    id: 'E-sc-az',
    routeId: 'E',
    from: 'sports-complex',
    to: 'academic-zone',
    waypoints: [{ x: -13, z: 20 }, { x: -26, z: 20 }, { x: -26, z: -8.5 }],
    lengthKm: 0.92,
  },
]

export interface PathStep {
  edgeId: string
  routeId: RouteId
  from: string
  to: string
  forward: boolean
  waypoints: GridPoint[]
  lengthKm: number
}

export interface PathResult {
  steps: PathStep[]
  totalKm: number
  usesExpressD: boolean
}

/**
 * Shortest-path Dijkstra routing across the strict orthogonal campus grid.
 * Pass `excludeRoutes: ['D']` for Fixed Schedule baseline so it ignores the E-W Express Avenue shortcut!
 */
export function findShortestPath(
  fromId: string,
  toId: string,
  excludeRoutes: RouteId[] = [],
): PathResult {
  if (fromId === toId) return { steps: [], totalKm: 0, usesExpressD: false }

  const excluded = new Set(excludeRoutes)
  const dist = new Map<string, number>()
  const prev = new Map<string, PathStep>()
  const visited = new Set<string>()
  const nodes = new Set<string>(LAYOUT_STOPS.map((s) => s.id))

  nodes.forEach((n) => dist.set(n, Infinity))
  dist.set(fromId, 0)

  while (visited.size < nodes.size) {
    let curr: string | null = null
    let bestD = Infinity
    for (const n of nodes) {
      if (visited.has(n)) continue
      const d = dist.get(n) ?? Infinity
      if (d < bestD) {
        bestD = d
        curr = n
      }
    }
    if (!curr || curr === toId || bestD === Infinity) break
    visited.add(curr)

    for (const e of NETWORK_EDGES) {
      if (excluded.has(e.routeId)) continue
      if (e.from !== curr && e.to !== curr) continue
      const forward = e.from === curr
      const neighbor = forward ? e.to : e.from
      if (visited.has(neighbor)) continue
      const alt = bestD + e.lengthKm
      if (alt < (dist.get(neighbor) ?? Infinity)) {
        dist.set(neighbor, alt)
        prev.set(neighbor, {
          edgeId: e.id,
          routeId: e.routeId,
          from: curr,
          to: neighbor,
          forward,
          waypoints: forward ? e.waypoints : [...e.waypoints].reverse(),
          lengthKm: e.lengthKm,
        })
      }
    }
  }

  const steps: PathStep[] = []
  let walk = toId
  while (walk !== fromId) {
    const step = prev.get(walk)
    if (!step) break
    steps.unshift(step)
    walk = step.from
  }

  return {
    steps,
    totalKm: Number(steps.reduce((s, st) => s + st.lengthKm, 0).toFixed(2)),
    usesExpressD: steps.some((st) => st.routeId === 'D'),
  }
}

export const SHUTTLE_PATROL_ROUTES: Record<string, PatrolLegSpec[]> = SHUTTLE_GRID_PATROLS

export const FIXED_SCHEDULE_ORDER = [
  'main-gate',
  'research-park',
  'himalaya-mess',
  'hostel-zone',
  'central-library',
  'academic-zone',
  'sports-complex',
] as const

export const TRAVEL_SPEED_KM_PER_MIN = 0.27

export function estimateTravelMin(distanceKm: number): number {
  return Math.max(1, Math.round(distanceKm / TRAVEL_SPEED_KM_PER_MIN))
}

export { GRID_ROAD_SEGMENTS }
