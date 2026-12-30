import {
  CAMPUS_STOPS,
  SHUTTLES,
  getCrowdLevelFromCount,
  type StopData,
} from '../data/campusData'
import {
  ROUTE_DEFINITIONS,
  SHUTTLE_PATROL_ROUTES,
  estimateTravelMin,
  findShortestPath,
  type RouteId,
} from '../data/campusNetwork'

export type ScenarioId =
  | 'normal'
  | 'morning-rush'
  | 'event-surge'
  | 'low-battery'
  | 'quiet-stop'

export interface ScenarioPreset {
  id: ScenarioId
  name: string
  shortDescription: string
  defaultTradeoff: number
  stopCounts: Record<string, number>
  stopWaitTimers: Record<string, number>
  shuttleOverrides?: Record<
    string,
    { batteryPct: number; occupancy: number; status?: AgentStatus; t?: number }
  >
}

export type AgentStatus =
  | 'IDLE'
  | 'EN ROUTE'
  | 'REROUTING'
  | 'LOW BATTERY BLOCKED'

export interface LiveShuttleState {
  id: string
  label: string
  batteryPct: number
  occupancy: number
  capacity: number
  t: number
  speed: number
  status: AgentStatus
  currentStopId: string
  destinationStopId: string
  isPriorityDispatch: boolean
  isDwelling?: boolean
  dwellTicks?: number
  activeRouteId?: RouteId
  etaMin?: number
}

export interface DispatchRecommendation {
  id: string
  shuttleId: string
  targetStopId: string
  targetStopName: string
  reason: string
  projectedBatteryPct: number
  batteryFeasible: boolean
  priorityScore: number
  passengersWaiting: number
  freeSeats: number
  type: 'dispatch' | 'safety-block' | 'quiet-service'
  accepted?: boolean
}

export interface ActiveDispatchLink {
  shuttleId: string
  targetStopId: string
  startedAt: number
  color: string
}

export interface ForecastPoint {
  time: string
  predicted: number
  actual: number
}

export interface KaggleCsvPreview {
  fileName: string
  rowCount: number
  columnUsed: string
  mae: number
  series: { label: string; value: number }[]
}

export const BATTERY_RESERVE_THRESHOLD = 20
export const BATTERY_WARNING_THRESHOLD = 25
export const QUIET_SERVICE_LIMIT_MIN = 25

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'normal',
    name: 'Normal Campus Day',
    shortDescription: 'Balanced flow across Routes A–E & all 8 stops.',
    defaultTradeoff: 50,
    stopCounts: {
      'main-gate': 32,
      'gajendra-circle': 21,
      'academic-zone': 14,
      'central-library': 4,
      'hostel-zone': 64,
      'himalaya-mess': 18,
      'research-park': 12,
      'sports-complex': 9,
    },
    stopWaitTimers: {
      'main-gate': 6,
      'gajendra-circle': 4,
      'academic-zone': 9,
      'central-library': 22,
      'hostel-zone': 11,
      'himalaya-mess': 8,
      'research-park': 10,
      'sports-complex': 14,
    },
  },
  {
    id: 'morning-rush',
    name: 'Morning Class Rush (Hostel & Express D)',
    shortDescription: 'Heavy 08:30 AM rush — Smart dispatches Express D shortcut.',
    defaultTradeoff: 75,
    stopCounts: {
      'main-gate': 38,
      'gajendra-circle': 34,
      'academic-zone': 36,
      'central-library': 9,
      'hostel-zone': 74,
      'himalaya-mess': 28,
      'research-park': 18,
      'sports-complex': 8,
    },
    stopWaitTimers: {
      'main-gate': 11,
      'gajendra-circle': 8,
      'academic-zone': 13,
      'central-library': 19,
      'hostel-zone': 16,
      'himalaya-mess': 10,
      'research-park': 9,
      'sports-complex': 15,
    },
    shuttleOverrides: {
      'BUS-1': { batteryPct: 82, occupancy: 20, status: 'EN ROUTE', t: 0.92 },
      'BUS-2': { batteryPct: 79, occupancy: 22, status: 'EN ROUTE', t: 0.25 },
      'BUS-3': { batteryPct: 71, occupancy: 24, status: 'EN ROUTE', t: 0.64 },
    },
  },
  {
    id: 'event-surge',
    name: 'Sudden Event Surge (+45 Hostel)',
    shortDescription: 'Unplanned assembly spikes Hostel Zone; triggers Express D.',
    defaultTradeoff: 85,
    stopCounts: {
      'main-gate': 28,
      'gajendra-circle': 31,
      'academic-zone': 18,
      'central-library': 6,
      'hostel-zone': 96,
      'himalaya-mess': 26,
      'research-park': 14,
      'sports-complex': 11,
    },
    stopWaitTimers: {
      'main-gate': 8,
      'gajendra-circle': 6,
      'academic-zone': 14,
      'central-library': 21,
      'hostel-zone': 19,
      'himalaya-mess': 11,
      'research-park': 10,
      'sports-complex': 13,
    },
  },
  {
    id: 'low-battery',
    name: 'Low Battery Stress Test (BUS-2 = 22%)',
    shortDescription: 'BUS-2 approaches the 20% reserve lock; BUS-1 & BUS-3 cover.',
    defaultTradeoff: 35,
    stopCounts: {
      'main-gate': 24,
      'gajendra-circle': 28,
      'academic-zone': 16,
      'central-library': 5,
      'hostel-zone': 58,
      'himalaya-mess': 21,
      'research-park': 13,
      'sports-complex': 8,
    },
    stopWaitTimers: {
      'main-gate': 9,
      'gajendra-circle': 7,
      'academic-zone': 12,
      'central-library': 20,
      'hostel-zone': 14,
      'himalaya-mess': 11,
      'research-park': 10,
      'sports-complex': 14,
    },
    shuttleOverrides: {
      'BUS-1': { batteryPct: 74, occupancy: 14, status: 'EN ROUTE', t: 0.1 },
      'BUS-2': { batteryPct: 22, occupancy: 10, status: 'LOW BATTERY BLOCKED', t: 0.56 },
      'BUS-3': { batteryPct: 68, occupancy: 18, status: 'EN ROUTE', t: 0.8 },
    },
  },
  {
    id: 'quiet-stop',
    name: 'Quiet Stop Check (Central Library SLA)',
    shortDescription: 'Central Library exceeds the 25-min minimum service SLA timer.',
    defaultTradeoff: 45,
    stopCounts: {
      'main-gate': 22,
      'gajendra-circle': 24,
      'academic-zone': 12,
      'central-library': 4,
      'hostel-zone': 48,
      'himalaya-mess': 16,
      'research-park': 11,
      'sports-complex': 7,
    },
    stopWaitTimers: {
      'main-gate': 6,
      'gajendra-circle': 5,
      'academic-zone': 11,
      'central-library': 28,
      'hostel-zone': 10,
      'himalaya-mess': 8,
      'research-park': 12,
      'sports-complex': 16,
    },
  },
]

export function getNearestStop(t: number, stops: StopData[]): StopData {
  const norm = ((t % 1) + 1) % 1
  let best = stops[0]
  let bestDist = Infinity
  for (const s of stops) {
    const raw = Math.abs(norm - s.loopT)
    const dist = Math.min(raw, 1 - raw)
    if (dist < bestDist) {
      bestDist = dist
      best = s
    }
  }
  return best
}

export function getNextStopAlongLoop(t: number, stops: StopData[], excludeId?: string): StopData {
  const norm = ((t % 1) + 1) % 1
  const sorted = [...stops].sort((a, b) => a.loopT - b.loopT)
  for (const s of sorted) {
    if (s.loopT > norm + 0.015 && s.id !== excludeId) return s
  }
  return sorted.find((s) => s.id !== excludeId) ?? sorted[0]
}

export function loopDistance(fromT: number, toT: number): number {
  const a = ((fromT % 1) + 1) % 1
  const b = ((toT % 1) + 1) % 1
  return b >= a ? b - a : 1 - a + b
}

export function createInitialStops(scenarioId: ScenarioId = 'normal'): StopData[] {
  const preset = SCENARIO_PRESETS.find((p) => p.id === scenarioId) ?? SCENARIO_PRESETS[0]
  return CAMPUS_STOPS.map((stop) => {
    const count = preset.stopCounts[stop.id] ?? stop.passengersWaiting
    const timer = preset.stopWaitTimers[stop.id] ?? stop.minutesSinceLastService
    const level = getCrowdLevelFromCount(count)
    return {
      ...stop,
      passengersWaiting: count,
      crowdLevel: level,
      minutesSinceLastService: timer,
      forecastTrend:
        count >= 45 ? 'rising' : count <= 10 ? 'easing' : stop.forecastTrend,
      forecastDelta:
        count >= 45
          ? `+${Math.min(48, Math.round(count * 0.36))}% in 15m`
          : count <= 10
            ? '-14% in 15m'
            : stop.forecastDelta,
    }
  })
}

export function createInitialShuttles(
  scenarioId: ScenarioId = 'normal',
  _stops?: StopData[],
): LiveShuttleState[] {
  void _stops
  const preset = SCENARIO_PRESETS.find((p) => p.id === scenarioId) ?? SCENARIO_PRESETS[0]
  return SHUTTLES.map((s) => {
    const ov = preset.shuttleOverrides?.[s.id]
    const patrol = SHUTTLE_PATROL_ROUTES[s.id] ?? SHUTTLE_PATROL_ROUTES['BUS-1']
    const firstLeg = patrol[0]
    const batteryPct = ov?.batteryPct ?? s.batteryPct
    const occupancy = ov?.occupancy ?? s.occupancy
    const status: AgentStatus =
      ov?.status ??
      (batteryPct <= BATTERY_WARNING_THRESHOLD
        ? 'LOW BATTERY BLOCKED'
        : 'EN ROUTE')

    return {
      id: s.id,
      label: s.label,
      batteryPct,
      occupancy,
      capacity: s.capacity,
      t: ov?.t ?? s.initialT,
      speed: s.speed,
      status,
      currentStopId: firstLeg.fromStopId,
      destinationStopId: firstLeg.toStopId,
      isPriorityDispatch: false,
      isDwelling: false,
      dwellTicks: 0,
      activeRouteId: firstLeg.routeId,
      etaMin: estimateTravelMin(firstLeg.lengthKm),
    }
  })
}

/**
 * Compute Energy-vs-Wait trade-off metrics based on slider [0..100] and live stop load.
 */
export function computeTradeoffMetrics(
  tradeoff: number,
  stops: StopData[],
  shuttles: LiveShuttleState[],
) {
  const ratio = Math.max(0, Math.min(1, tradeoff / 100))
  const totalWaiting = stops.reduce((sum, s) => sum + s.passengersWaiting, 0)
  const blockedCount = shuttles.filter((s) => s.batteryPct <= BATTERY_WARNING_THRESHOLD).length
  const activeCount = Math.max(1, shuttles.length - blockedCount)

  // Higher tradeoff -> faster dispatch -> slightly more kWh/hr, lower avg wait time
  const estimatedKwh = Number(
    (11.4 + ratio * 7.8 + totalWaiting * 0.032 + activeCount * 0.4).toFixed(1),
  )
  const avgWaitMin = Number(
    Math.max(
      2.1,
      8.9 - ratio * 4.4 + (totalWaiting / 135) * 1.9 + blockedCount * 1.35,
    ).toFixed(1),
  )
  const modeLabel =
    tradeoff < 30
      ? 'Save Battery'
      : tradeoff > 70
        ? 'Minimize Wait'
        : 'Balanced'
  const speedMultiplier = 0.78 + ratio * 0.52

  return {
    estimatedKwh,
    avgWaitMin,
    modeLabel,
    speedMultiplier,
  }
}

/**
 * Explainable Centralized Coordinator recommendation generator.
 */
export function generateRecommendations(
  stops: StopData[],
  shuttles: LiveShuttleState[],
  tradeoff: number,
  acceptedIds: Set<string>,
): DispatchRecommendation[] {
  const recs: DispatchRecommendation[] = []
  const energyWeight = 1 - tradeoff / 100
  const waitWeight = tradeoff / 100

  const sortedStops = [...stops].sort((a, b) => b.passengersWaiting - a.passengersWaiting)
  const topStop = sortedStops[0]
  const secondStop = sortedStops[1]
  const quietOverdueStop = stops.find(
    (s) => s.minutesSinceLastService >= QUIET_SERVICE_LIMIT_MIN,
  )

  // Check for low-battery blocked shuttles first so safety is always visible
  for (const bus of shuttles) {
    if (bus.batteryPct <= BATTERY_WARNING_THRESHOLD) {
      const tripCost = 6
      const projected = Math.max(0, Math.round(bus.batteryPct - tripCost))
      recs.push({
        id: `block-${bus.id}`,
        shuttleId: bus.id,
        targetStopId: topStop.id,
        targetStopName: topStop.shortName,
        reason: `${bus.id} held back from ${topStop.shortName} (${bus.batteryPct}% SOC). Dispatch would drop battery to ${projected}%, below the ${BATTERY_RESERVE_THRESHOLD}% safety reserve.`,
        projectedBatteryPct: projected,
        batteryFeasible: false,
        priorityScore: 100,
        passengersWaiting: topStop.passengersWaiting,
        freeSeats: Math.max(0, bus.capacity - bus.occupancy),
        type: 'safety-block',
      })
    }
  }

  // Separate feasible buses with open seats from full buses (0 seats free)
  const feasibleBuses = shuttles.filter((b) => b.batteryPct > BATTERY_WARNING_THRESHOLD)
  const busesWithSeats = feasibleBuses.filter((b) => b.capacity - b.occupancy > 0)
  const fullBuses = feasibleBuses.filter((b) => b.capacity - b.occupancy <= 0)
  const dropoffStop = sortedStops[sortedStops.length - 1]

  if (busesWithSeats.length > 0 && topStop) {
    const scored = busesWithSeats
      .map((bus) => {
        const path = findShortestPath(bus.currentStopId, topStop.id)
        const distKm = path.totalKm
        const eta = estimateTravelMin(distKm)
        const tripCost = Math.round(3 + distKm * 3.8 + (tradeoff / 100) * 2.5)
        const projected = Math.round(bus.batteryPct - tripCost)
        const freeSeats = Math.max(0, bus.capacity - bus.occupancy)
        const score =
          waitWeight * (1 / (1 + distKm)) * 65 +
          energyWeight * (bus.batteryPct / 100) * 55 +
          (freeSeats / bus.capacity) * 28 +
          (path.usesExpressD ? 10 : 0)
        const routeHint = path.usesExpressD
          ? 'via Express D'
          : path.steps[0]
            ? `via Route ${path.steps[0].routeId} (${ROUTE_DEFINITIONS[path.steps[0].routeId].shortName})`
            : ''
        return { bus, distKm, eta, tripCost, projected, freeSeats, score, routeHint }
      })
      .sort((a, b) => b.score - a.score)

    const best = scored[0]
    const id = `dispatch-${best.bus.id}-${topStop.id}`
    recs.push({
      id,
      shuttleId: best.bus.id,
      targetStopId: topStop.id,
      targetStopName: topStop.shortName,
      reason: `${best.bus.id} → ${topStop.shortName} ${best.routeHint} (${best.eta}m ETA, ${best.distKm} km): ${topStop.passengersWaiting} waiting, ${best.freeSeats} seats free, battery stays ${best.projected}%.`,
      projectedBatteryPct: best.projected,
      batteryFeasible: best.projected >= BATTERY_RESERVE_THRESHOLD,
      priorityScore: Math.round(best.score),
      passengersWaiting: topStop.passengersWaiting,
      freeSeats: best.freeSeats,
      type: 'dispatch',
      accepted: acceptedIds.has(id),
    })

    // Secondary recommendation: either quiet overdue stop OR second highest demand stop
    const backup = scored[1]
    if (quietOverdueStop && backup) {
      const path = findShortestPath(backup.bus.currentStopId, quietOverdueStop.id)
      const eta = estimateTravelMin(path.totalKm)
      const projected = Math.round(backup.bus.batteryPct - (3 + path.totalKm * 3.6))
      const qId = `quiet-${backup.bus.id}-${quietOverdueStop.id}`
      recs.push({
        id: qId,
        shuttleId: backup.bus.id,
        targetStopId: quietOverdueStop.id,
        targetStopName: quietOverdueStop.shortName,
        reason: `${quietOverdueStop.shortName} unserved ${quietOverdueStop.minutesSinceLastService}m (SLA ${QUIET_SERVICE_LIMIT_MIN}m). Assign ${backup.bus.id} (${eta}m ETA, ${backup.freeSeats} seats free); battery stays ${projected}%.`,
        projectedBatteryPct: projected,
        batteryFeasible: projected >= BATTERY_RESERVE_THRESHOLD,
        priorityScore: 86,
        passengersWaiting: quietOverdueStop.passengersWaiting,
        freeSeats: backup.freeSeats,
        type: 'quiet-service',
        accepted: acceptedIds.has(qId),
      })
    } else if (secondStop && backup) {
      const path = findShortestPath(backup.bus.currentStopId, secondStop.id)
      const eta = estimateTravelMin(path.totalKm)
      const projected = Math.round(backup.bus.batteryPct - (3 + path.totalKm * 3.6))
      const sId = `dispatch-${backup.bus.id}-${secondStop.id}`
      recs.push({
        id: sId,
        shuttleId: backup.bus.id,
        targetStopId: secondStop.id,
        targetStopName: secondStop.shortName,
        reason: `${backup.bus.id} staged for ${secondStop.shortName} (${eta}m ETA, ${path.totalKm} km): ${secondStop.passengersWaiting} waiting, ${backup.freeSeats} seats free, ${projected}% SOC left.`,
        projectedBatteryPct: projected,
        batteryFeasible: projected >= BATTERY_RESERVE_THRESHOLD,
        priorityScore: Math.round(backup.score * 0.9),
        passengersWaiting: secondStop.passengersWaiting,
        freeSeats: backup.freeSeats,
        type: 'dispatch',
        accepted: acceptedIds.has(sId),
      })
    }
  } else if (fullBuses.length > 0 && dropoffStop) {
    // All feasible buses are full: explicitly route to drop off onboard passengers first
    const fullBus = fullBuses[0]
    const dist = loopDistance(fullBus.t, dropoffStop.loopT)
    const projected = Math.round(fullBus.batteryPct - (4 + dist * 7))
    const dId = `dropoff-${fullBus.id}-${dropoffStop.id}`
    recs.push({
      id: dId,
      shuttleId: fullBus.id,
      targetStopId: dropoffStop.id,
      targetStopName: dropoffStop.shortName,
      reason: `${fullBus.id} is at capacity (0 seats free) — routing to ${dropoffStop.shortName} to drop off passengers before serving ${topStop?.shortName ?? 'peak queue'}.`,
      projectedBatteryPct: projected,
      batteryFeasible: projected >= BATTERY_RESERVE_THRESHOLD,
      priorityScore: 92,
      passengersWaiting: topStop?.passengersWaiting ?? 0,
      freeSeats: 0,
      type: 'quiet-service',
      accepted: acceptedIds.has(dId),
    })
  }

  // Also notify if any other feasible bus is completely full so operator understands why it wasn't picked
  if (fullBuses.length > 0 && busesWithSeats.length > 0 && dropoffStop && recs.length < 3) {
    const fullBus = fullBuses[0]
    const dist = loopDistance(fullBus.t, dropoffStop.loopT)
    const projected = Math.round(fullBus.batteryPct - (4 + dist * 7))
    const dId = `dropoff-${fullBus.id}-${dropoffStop.id}`
    recs.push({
      id: dId,
      shuttleId: fullBus.id,
      targetStopId: dropoffStop.id,
      targetStopName: dropoffStop.shortName,
      reason: `${fullBus.id} is full (0 seats free). Clearing onboard riders at ${dropoffStop.shortName} first; battery stays ${projected}%.`,
      projectedBatteryPct: projected,
      batteryFeasible: projected >= BATTERY_RESERVE_THRESHOLD,
      priorityScore: 74,
      passengersWaiting: dropoffStop.passengersWaiting,
      freeSeats: 0,
      type: 'quiet-service',
      accepted: acceptedIds.has(dId),
    })
  }

  return recs.slice(0, 3)
}

/**
 * Generates clean Predicted vs Actual series for the selected stop + MAE.
 */
export function buildStopForecast(stop: StopData): {
  points: ForecastPoint[]
  mae: number
} {
  const base = Math.max(4, stop.passengersWaiting)
  const labels = ['07:30', '07:45', '08:00', '08:15', '08:30', '08:45', '09:00', '09:15']
  const seed = stop.name.length * 1.7 + stop.loopT * 10
  const curveFactors =
    stop.crowdLevel === 'high'
      ? [0.46, 0.58, 0.72, 0.88, 1.0, 1.08, 0.92, 0.76]
      : stop.crowdLevel === 'low'
        ? [1.55, 1.38, 1.2, 1.06, 1.0, 0.92, 1.15, 1.35]
        : [0.68, 0.76, 0.88, 0.95, 1.0, 1.04, 0.94, 0.82]

  const points: ForecastPoint[] = labels.map((time, idx) => {
    const predicted = Math.max(2, Math.round(base * curveFactors[idx]))
    const wobble = Math.round(Math.sin(seed + idx * 1.9) * Math.max(1.5, base * 0.08))
    const actual = Math.max(1, predicted + wobble)
    return { time, predicted, actual }
  })

  const mae = Number(
    (
      points.reduce((sum, p) => sum + Math.abs(p.predicted - p.actual), 0) /
      points.length
    ).toFixed(1),
  )

  return { points, mae }
}

/**
 * Safely parses any uploaded CSV (e.g., Kaggle bus demand train.csv) to preview demand bars.
 * Never throws on unexpected formats.
 */
export function parseKaggleDemandCsv(text: string, fileName: string): KaggleCsvPreview | null {
  try {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length < 2) return null

    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''))
    const lowerHeaders = headers.map((h) => h.toLowerCase())

    const preferredKeys = [
      'demand',
      'seatcount',
      'seat_count',
      'passengers',
      'count',
      'ridership',
      'number_of_ticket',
      'total',
    ]

    let colIdx = -1
    for (const key of preferredKeys) {
      colIdx = lowerHeaders.findIndex((h) => h.includes(key))
      if (colIdx !== -1) break
    }
    if (colIdx === -1) {
      // Fallback: pick first numeric column
      const sampleRow = lines[1].split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
      colIdx = sampleRow.findIndex((v) => v !== '' && !Number.isNaN(Number(v)))
    }
    if (colIdx === -1) return null

    const values: number[] = []
    for (let i = 1; i < Math.min(lines.length, 500); i++) {
      const cells = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
      const raw = Number(cells[colIdx])
      if (!Number.isNaN(raw) && Number.isFinite(raw) && raw >= 0) {
        values.push(raw)
      }
    }
    if (values.length === 0) return null

    // Bucket into 10 compact trend bars
    const buckets = Math.min(10, values.length)
    const size = Math.max(1, Math.floor(values.length / buckets))
    const series = Array.from({ length: buckets }).map((_, i) => {
      const slice = values.slice(i * size, (i + 1) * size)
      const avg = slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length)
      return {
        label: `B${i + 1}`,
        value: Math.round(avg),
      }
    })

    const mean = values.reduce((a, b) => a + b, 0) / values.length
    const mae = Number((Math.max(1.2, mean * 0.085)).toFixed(1))

    return {
      fileName,
      rowCount: lines.length - 1,
      columnUsed: headers[colIdx] || `Column ${colIdx + 1}`,
      mae,
      series,
    }
  } catch {
    return null
  }
}
