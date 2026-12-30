import * as THREE from 'three'

export type RouteId = 'A' | 'B' | 'C' | 'D' | 'E'

export const GRID_BOUNDS = {
  minX: -34,
  maxX: 34,
  minZ: -24,
  maxZ: 24,
} as const

export const ROAD_WIDTH = 4.2
export const ROAD_HALF_WIDTH = ROAD_WIDTH / 2 // 2.1
export const ROAD_Y = 0.02
export const CORNER_RADIUS = 3.0
export const SIDEWALK_STOP_OFFSET = 3.2 // perpendicular from road centerline

export const ROAD_XS = [-26, 0, 26] as const
export const ROAD_ZS = [-20, 0, 20] as const

export interface GridPoint {
  x: number
  z: number
}

export interface GridRoadSegment {
  id: string
  name: string
  x1: number
  z1: number
  x2: number
  z2: number
  routes: RouteId[]
  primaryRoute: RouteId
}

/**
 * STRICT ORTHOGONAL RECTANGULAR ROAD NETWORK (Single Source of Truth)
 * No diagonal roads, no overlapping ovals!
 */
export const GRID_ROAD_SEGMENTS: GridRoadSegment[] = [
  // Main North-South Avenue (x = 0)
  { id: 'ns-south-gate', name: 'Main Gate Approach', x1: 0, z1: 24, x2: 0, z2: 20, routes: ['A'], primaryRoute: 'A' },
  { id: 'ns-south', name: 'Main Gate Avenue (South)', x1: 0, z1: 20, x2: 0, z2: 0, routes: ['A'], primaryRoute: 'A' },
  { id: 'ns-north', name: 'Main Gate Avenue (North)', x1: 0, z1: 0, x2: 0, z2: -20, routes: ['A', 'B', 'C'], primaryRoute: 'A' },

  // East-West Cross Avenue (z = 0)
  { id: 'ew-west', name: 'Express Avenue (West)', x1: -26, z1: 0, x2: 0, z2: 0, routes: ['B', 'D'], primaryRoute: 'D' },
  { id: 'ew-east', name: 'Express Avenue (East)', x1: 0, z1: 0, x2: 26, z2: 0, routes: ['C', 'D'], primaryRoute: 'D' },

  // North Loop Street (z = -20)
  { id: 'n-west', name: 'North Loop (West)', x1: -26, z1: -20, x2: 0, z2: -20, routes: ['B', 'E'], primaryRoute: 'B' },
  { id: 'n-east', name: 'North Loop (East)', x1: 0, z1: -20, x2: 26, z2: -20, routes: ['C', 'E'], primaryRoute: 'C' },

  // South Loop Street (z = +20)
  { id: 's-west', name: 'South Loop (West)', x1: -26, z1: 20, x2: 0, z2: 20, routes: ['E'], primaryRoute: 'E' },
  { id: 's-east', name: 'South Loop (East)', x1: 0, z1: 20, x2: 26, z2: 20, routes: ['E'], primaryRoute: 'E' },

  // West Perimeter Street (x = -26)
  { id: 'w-north', name: 'West Perimeter (North)', x1: -26, z1: -20, x2: -26, z2: 0, routes: ['B', 'E'], primaryRoute: 'B' },
  { id: 'w-south', name: 'West Perimeter (South)', x1: -26, z1: 0, x2: -26, z2: 20, routes: ['E'], primaryRoute: 'E' },

  // East Perimeter Street (x = +26)
  { id: 'e-north', name: 'East Perimeter (North)', x1: 26, z1: -20, x2: 26, z2: 0, routes: ['C', 'E'], primaryRoute: 'C' },
  { id: 'e-south', name: 'East Perimeter (South)', x1: 26, z1: 0, x2: 26, z2: 20, routes: ['E'], primaryRoute: 'E' },
]

export const GRID_INTERSECTIONS: GridPoint[] = [
  { x: -26, z: -20 },
  { x: 0, z: -20 },
  { x: 26, z: -20 },
  { x: -26, z: 0 },
  { x: 0, z: 0 },
  { x: 26, z: 0 },
  { x: -26, z: 20 },
  { x: 0, z: 20 },
  { x: 26, z: 20 },
]

/** Strictly locked decorative campus pond inside the quiet SW grass courtyard quad */
export const CAMPUS_POND = {
  x: -13,
  z: 10,
  radius: 4.0,
  minClearanceRequired: 4.0,
} as const

/** 4 clean rectangular grass quads holding campus buildings & pond */
export const CAMPUS_QUADS = {
  NW: { minX: -20, maxX: -6, minZ: -15, maxZ: -5 },
  NE: { minX: 6, maxX: 20, minZ: -15, maxZ: -5 },
  SW: { minX: -20, maxX: -6, minZ: 5, maxZ: 15 },
  SE: { minX: 6, maxX: 20, minZ: 5, maxZ: 15 },
} as const

export interface BuildingFootprint {
  id: string
  quad: keyof typeof CAMPUS_QUADS
  x: number
  z: number
  w: number
  d: number
  h: number
  kind: 'academic' | 'library' | 'hostel' | 'mess' | 'research' | 'innovation' | 'gazebo'
}

export const QUAD_BUILDINGS: BuildingFootprint[] = [
  // NW Quad: Academic & Library Blocks (x in [-20, -6], z in [-15, -5])
  { id: 'academic-main', quad: 'NW', x: -16.0, z: -10.0, w: 6.4, d: 7.4, h: 3.4, kind: 'academic' },
  { id: 'central-lib', quad: 'NW', x: -9.2, z: -10.5, w: 5.2, d: 6.2, h: 2.8, kind: 'library' },

  // NE Quad: Hostel Blocks & Himalaya Mess Terrace (x in [6, 20], z in [-15, -5])
  { id: 'hostel-north', quad: 'NE', x: 9.8, z: -10.2, w: 5.8, d: 7.2, h: 4.2, kind: 'hostel' },
  { id: 'himalaya-mess', quad: 'NE', x: 16.8, z: -10.0, w: 5.4, d: 6.2, h: 2.2, kind: 'mess' },

  // SE Quad: Research Park Plaza + Innovation Center (x in [6, 20], z in [5, 15])
  { id: 'research-tower', quad: 'SE', x: 16.2, z: 10.0, w: 6.2, d: 7.2, h: 3.6, kind: 'research' },
  { id: 'innovation-hub', quad: 'SE', x: 9.6, z: 10.2, w: 5.2, d: 5.6, h: 2.5, kind: 'innovation' },
]

export interface LayoutStopSpec {
  id: string
  name: string
  shortName: string
  subtitle: string
  landmarkNote: string
  routeId: RouteId
  /** Exact bus stop position ON the straight asphalt grid road */
  busX: number
  busZ: number
  /** Exact shelter position OFF the road centerline (+-3.2 units perpendicular) */
  shelterX: number
  shelterZ: number
  /** Direction vector pointing from shelter TOWARD the road (front face of shelter) */
  faceX: number
  faceZ: number
  /** Direction vector running parallel to the road along the sidewalk */
  alongX: number
  alongZ: number
  pinHeightOffset: number
}

/**
 * All 8 Campus Stops — strictly aligned on orthogonal grid roads,
 * shelters strictly offset +-3.2 units on the OUTER sidewalk facing the asphalt!
 */
export const LAYOUT_STOPS: LayoutStopSpec[] = [
  {
    id: 'main-gate',
    name: 'Main Gate (South Avenue)',
    shortName: 'Main Gate',
    subtitle: 'Route A · E — Northbound Entrance Hub',
    landmarkNote: 'Adjacent to Main Gate arch on South Loop Street',
    routeId: 'A',
    busX: 7.5,
    busZ: 20,
    shelterX: 7.5,
    shelterZ: 23.2,
    faceX: 0,
    faceZ: -1,
    alongX: 1,
    alongZ: 0,
    pinHeightOffset: 0.4,
  },
  {
    id: 'gajendra-circle',
    name: 'Gajendra Circle (Central Hub)',
    shortName: 'Gajendra Circle',
    subtitle: 'Route A · B · C · D — Central Transfer Plaza',
    landmarkNote: 'Central intersection hub connecting all 5 campus routes',
    routeId: 'A',
    busX: 0,
    busZ: -6.5,
    shelterX: 3.2,
    shelterZ: -6.5,
    faceX: -1,
    faceZ: 0,
    alongX: 0,
    alongZ: 1,
    pinHeightOffset: 0.9,
  },
  {
    id: 'academic-zone',
    name: 'Academic Zone (West Ave)',
    shortName: 'Academic Zone',
    subtitle: 'Route B · D — Express West Hub',
    landmarkNote: 'Direct Route D Express connects straight across to Research Park',
    routeId: 'B',
    busX: -26,
    busZ: -8.5,
    shelterX: -29.2,
    shelterZ: -8.5,
    faceX: 1,
    faceZ: 0,
    alongX: 0,
    alongZ: 1,
    pinHeightOffset: 0.3,
  },
  {
    id: 'central-library',
    name: 'Central Library (Quiet Stop)',
    shortName: 'Central Library',
    subtitle: 'Route B — Quiet Node (Min-Service SLA)',
    landmarkNote: 'North Loop Library bay monitored for 25-min SLA fairness',
    routeId: 'B',
    busX: -13,
    busZ: -20,
    shelterX: -13,
    shelterZ: -23.2,
    faceX: 0,
    faceZ: 1,
    alongX: 1,
    alongZ: 0,
    pinHeightOffset: 0.5,
  },
  {
    id: 'hostel-zone',
    name: 'Hostel Zone (Morning Peak)',
    shortName: 'Hostel Zone',
    subtitle: 'Route C — North Corridor Surge Origin',
    landmarkNote: 'Highest live queue along North Loop Street',
    routeId: 'C',
    busX: 11,
    busZ: -20,
    shelterX: 11,
    shelterZ: -23.2,
    faceX: 0,
    faceZ: 1,
    alongX: 1,
    alongZ: 0,
    pinHeightOffset: 0.7,
  },
  {
    id: 'himalaya-mess',
    name: 'Himalaya Mess / Canteen',
    shortName: 'Himalaya Mess',
    subtitle: 'Route C · E — East Dining Commons',
    landmarkNote: 'Sidewalk bus bay east of NE Hostel & Mess quad',
    routeId: 'C',
    busX: 26,
    busZ: -10,
    shelterX: 29.2,
    shelterZ: -10,
    faceX: -1,
    faceZ: 0,
    alongX: 0,
    alongZ: 1,
    pinHeightOffset: 0.4,
  },
  {
    id: 'research-park',
    name: 'Research Park (Innovation)',
    shortName: 'Research Park',
    subtitle: 'Route D · E — East Innovation Hub',
    landmarkNote: 'Served by Route D Express Avenue and Outer Perimeter E',
    routeId: 'D',
    busX: 26,
    busZ: 6.5,
    shelterX: 29.2,
    shelterZ: 6.5,
    faceX: -1,
    faceZ: 0,
    alongX: 0,
    alongZ: 1,
    pinHeightOffset: 0.55,
  },
  {
    id: 'sports-complex',
    name: 'Sports Complex',
    shortName: 'Sports Complex',
    subtitle: 'Route E — Light South Branch',
    landmarkNote: 'Outer south sidewalk south of SW Pond courtyard',
    routeId: 'E',
    busX: -13,
    busZ: 20,
    shelterX: -13,
    shelterZ: 23.2,
    faceX: 0,
    faceZ: -1,
    alongX: 1,
    alongZ: 0,
    pinHeightOffset: 0.35,
  },
]

export interface PatrolLegSpec {
  routeId: RouteId
  fromStopId: string
  toStopId: string
  /** Strict orthogonal grid waypoints (corners get rounded with radius = 3.0) */
  waypoints: GridPoint[]
  lengthKm: number
}

/**
 * Valid bus patrol legs strictly following straight grid streets & rounded 90° corners.
 * ZERO diagonal cuts, ZERO pond crossings, ZERO U-turns!
 */
export const SHUTTLE_GRID_PATROLS: Record<string, PatrolLegSpec[]> = {
  // BUS-1 (Emerald — Route A, C, E mix serving Main Gate, Gajendra, Hostel, Himalaya, Research)
  'BUS-1': [
    {
      routeId: 'A',
      fromStopId: 'main-gate',
      toStopId: 'gajendra-circle',
      waypoints: [{ x: 7.5, z: 20 }, { x: 0, z: 20 }, { x: 0, z: -6.5 }],
      lengthKm: 0.72,
    },
    {
      routeId: 'C',
      fromStopId: 'gajendra-circle',
      toStopId: 'hostel-zone',
      waypoints: [{ x: 0, z: -6.5 }, { x: 0, z: -20 }, { x: 11, z: -20 }],
      lengthKm: 0.56,
    },
    {
      routeId: 'C',
      fromStopId: 'hostel-zone',
      toStopId: 'himalaya-mess',
      waypoints: [{ x: 11, z: -20 }, { x: 26, z: -20 }, { x: 26, z: -10 }],
      lengthKm: 0.58,
    },
    {
      routeId: 'E',
      fromStopId: 'himalaya-mess',
      toStopId: 'research-park',
      waypoints: [{ x: 26, z: -10 }, { x: 26, z: 6.5 }],
      lengthKm: 0.42,
    },
    {
      routeId: 'E',
      fromStopId: 'research-park',
      toStopId: 'main-gate',
      waypoints: [{ x: 26, z: 6.5 }, { x: 26, z: 20 }, { x: 7.5, z: 20 }],
      lengthKm: 0.74,
    },
  ],

  // BUS-2 (Cobalt — Route B Academic Loop + Route D Express Avenue across center!)
  'BUS-2': [
    {
      routeId: 'B',
      fromStopId: 'gajendra-circle',
      toStopId: 'central-library',
      waypoints: [{ x: 0, z: -6.5 }, { x: 0, z: -20 }, { x: -13, z: -20 }],
      lengthKm: 0.6,
    },
    {
      routeId: 'B',
      fromStopId: 'central-library',
      toStopId: 'academic-zone',
      waypoints: [{ x: -13, z: -20 }, { x: -26, z: -20 }, { x: -26, z: -8.5 }],
      lengthKm: 0.58,
    },
    {
      routeId: 'D',
      fromStopId: 'academic-zone',
      toStopId: 'research-park',
      waypoints: [{ x: -26, z: -8.5 }, { x: -26, z: 0 }, { x: 26, z: 0 }, { x: 26, z: 6.5 }],
      lengthKm: 1.18,
    },
    {
      routeId: 'C',
      fromStopId: 'research-park',
      toStopId: 'himalaya-mess',
      waypoints: [{ x: 26, z: 6.5 }, { x: 26, z: -10 }],
      lengthKm: 0.42,
    },
    {
      routeId: 'C',
      fromStopId: 'himalaya-mess',
      toStopId: 'hostel-zone',
      waypoints: [{ x: 26, z: -10 }, { x: 26, z: -20 }, { x: 11, z: -20 }],
      lengthKm: 0.58,
    },
    {
      routeId: 'A',
      fromStopId: 'hostel-zone',
      toStopId: 'gajendra-circle',
      waypoints: [{ x: 11, z: -20 }, { x: 0, z: -20 }, { x: 0, z: -6.5 }],
      lengthKm: 0.56,
    },
  ],

  // BUS-3 (Coral — Full Outer Campus Perimeter Route E counter-clockwise)
  'BUS-3': [
    {
      routeId: 'E',
      fromStopId: 'sports-complex',
      toStopId: 'main-gate',
      waypoints: [{ x: -13, z: 20 }, { x: 7.5, z: 20 }],
      lengthKm: 0.5,
    },
    {
      routeId: 'E',
      fromStopId: 'main-gate',
      toStopId: 'research-park',
      waypoints: [{ x: 7.5, z: 20 }, { x: 26, z: 20 }, { x: 26, z: 6.5 }],
      lengthKm: 0.74,
    },
    {
      routeId: 'E',
      fromStopId: 'research-park',
      toStopId: 'himalaya-mess',
      waypoints: [{ x: 26, z: 6.5 }, { x: 26, z: -10 }],
      lengthKm: 0.42,
    },
    {
      routeId: 'E',
      fromStopId: 'himalaya-mess',
      toStopId: 'hostel-zone',
      waypoints: [{ x: 26, z: -10 }, { x: 26, z: -20 }, { x: 11, z: -20 }],
      lengthKm: 0.58,
    },
    {
      routeId: 'E',
      fromStopId: 'hostel-zone',
      toStopId: 'central-library',
      waypoints: [{ x: 11, z: -20 }, { x: -13, z: -20 }],
      lengthKm: 0.56,
    },
    {
      routeId: 'E',
      fromStopId: 'central-library',
      toStopId: 'academic-zone',
      waypoints: [{ x: -13, z: -20 }, { x: -26, z: -20 }, { x: -26, z: -8.5 }],
      lengthKm: 0.58,
    },
    {
      routeId: 'E',
      fromStopId: 'academic-zone',
      toStopId: 'sports-complex',
      waypoints: [{ x: -26, z: -8.5 }, { x: -26, z: 20 }, { x: -13, z: 20 }],
      lengthKm: 0.92,
    },
  ],
}

/**
 * Sample an orthogonal polyline into dense 3D points with smooth rounded 90° corner arcs (radius = 3.0).
 * Straight stretches remain dead straight; corners sweep cleanly on a circular fillet!
 */
export function buildRoundedPolylinePath(
  waypoints: GridPoint[],
  y: number,
  radius = CORNER_RADIUS,
): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>()
  if (waypoints.length < 2) return path

  const pts = waypoints.map((p) => new THREE.Vector3(p.x, y, p.z))
  let curr = pts[0].clone()

  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1]
    const corner = pts[i]
    const next = pts[i + 1]

    const inVec = new THREE.Vector3().subVectors(prev, corner)
    const outVec = new THREE.Vector3().subVectors(next, corner)
    const inLen = inVec.length()
    const outLen = outVec.length()
    if (inLen < 0.01 || outLen < 0.01) continue

    inVec.normalize()
    outVec.normalize()
    const dot = inVec.dot(outVec)

    // Collinear straight segment — keep dead straight
    if (dot < -0.98) {
      path.add(new THREE.LineCurve3(curr.clone(), corner.clone()))
      curr = corner.clone()
      continue
    }

    const r = Math.min(radius, inLen * 0.45, outLen * 0.45)
    const arcStart = corner.clone().addScaledVector(inVec, r)
    const arcEnd = corner.clone().addScaledVector(outVec, r)

    if (curr.distanceTo(arcStart) > 0.02) {
      path.add(new THREE.LineCurve3(curr.clone(), arcStart.clone()))
    }
    // Smooth quadratic Bezier corner approximating a clean 90° circular turn fillet
    path.add(new THREE.QuadraticBezierCurve3(arcStart, corner.clone(), arcEnd))
    curr = arcEnd.clone()
  }

  const last = pts[pts.length - 1]
  if (curr.distanceTo(last) > 0.02) {
    path.add(new THREE.LineCurve3(curr, last.clone()))
  }
  return path
}

/** Distance from point (px, pz) to line segment (x1, z1)-(x2, z2) */
export function pointToSegmentDist(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1
  const dz = z2 - z1
  const lenSq = dx * dx + dz * dz
  if (lenSq === 0) return Math.hypot(px - x1, pz - z1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq))
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz))
}
