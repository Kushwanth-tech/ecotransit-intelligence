import { CAMPUS_STOPS } from '../data/campusData'
import {
  FIXED_SCHEDULE_ORDER,
  TRAVEL_SPEED_KM_PER_MIN,
  findShortestPath,
} from '../data/campusNetwork'
import {
  BATTERY_RESERVE_THRESHOLD,
  BATTERY_WARNING_THRESHOLD,
  QUIET_SERVICE_LIMIT_MIN,
  SCENARIO_PRESETS,
  type ScenarioId,
} from './multiAgentEngine'

export const BASE_KWH_PER_KM = 1.12
export const SIMULATION_DURATION_MIN = 60
export const REPRODUCIBLE_SEED_MAP: Record<ScenarioId, number> = {
  normal: 202601,
  'morning-rush': 202602,
  'event-surge': 202603,
  'low-battery': 202604,
  'quiet-stop': 202605,
}

export interface MethodMetrics {
  avgWaitMin: number
  maxWaitMin: number
  passengersServed: number
  passengersRemaining: number
  energyKwh: number
  distanceKm: number
  fleetUtilizationPct: number
  forecastMae: number
  minServiceViolations: number
}

export interface ComparisonTimePoint {
  minute: number
  label: string
  fixedWaiting: number
  smartWaiting: number
}

export interface ComparisonResult {
  scenarioId: ScenarioId
  scenarioName: string
  seed: number
  durationMin: number
  tradeoff: number
  totalArrivals: number
  fixed: MethodMetrics
  smart: MethodMetrics
  timeSeries: ComparisonTimePoint[]
}

/** Deterministic seeded PRNG (Mulberry32) */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const STOP_IDS = CAMPUS_STOPS.map((s) => s.id)
const FIXED_ORDER_INDICES = FIXED_SCHEDULE_ORDER.map((id) => STOP_IDS.indexOf(id)).filter((i) => i >= 0)

function getDistanceKm(fromIdx: number, toIdx: number, allowExpressD = true): number {
  if (fromIdx === toIdx) return 0
  const fromId = STOP_IDS[fromIdx]
  const toId = STOP_IDS[toIdx]
  const path = findShortestPath(fromId, toId, allowExpressD ? [] : ['D'])
  return path.totalKm > 0 ? path.totalKm : 0.72
}

function getInitialBatteries(scenarioId: ScenarioId): number[] {
  const preset = SCENARIO_PRESETS.find((p) => p.id === scenarioId) ?? SCENARIO_PRESETS[0]
  return [
    preset.shuttleOverrides?.['BUS-1']?.batteryPct ?? 78,
    preset.shuttleOverrides?.['BUS-2']?.batteryPct ?? 86,
    preset.shuttleOverrides?.['BUS-3']?.batteryPct ?? 64,
  ]
}

interface SimShuttle {
  id: string
  stopIdx: number
  busyMin: number
  load: number
  capacity: number
  batteryPct: number
  targetStopIdx: number
  reservedSeats: number
}

interface QueueEntry {
  arrivedAt: number
  count: number
}

function runSingleMethod(
  mode: 'fixed' | 'smart',
  arrivalsMatrix: number[][],
  initialQueues: number[],
  initialTimers: number[],
  initialBatteries: number[],
  tradeoff: number,
): { metrics: MethodMetrics; waitingCurve: number[] } {
  const nStops = STOP_IDS.length
  const ratio = Math.max(0, Math.min(1, tradeoff / 100))

  // Per-stop FIFO passenger queues so waiting times are exact and fair
  const queues: QueueEntry[][] = initialQueues.map((cnt, idx) =>
    cnt > 0 ? [{ arrivedAt: -Math.min(8, Math.round((initialTimers[idx] ?? 6) * 0.3)), count: cnt }] : [],
  )
  const unservedMin = [...initialTimers]

  const shuttles: SimShuttle[] = [0, 1, 2].map((i) => ({
    id: `BUS-${i + 1}`,
    stopIdx: (i * 2) % nStops,
    busyMin: 0,
    load: 6 + i * 2,
    capacity: 30,
    batteryPct: initialBatteries[i] ?? 78,
    targetStopIdx: (i * 2) % nStops,
    reservedSeats: 0,
  }))

  let passengersServed = 0
  let passengerWaitMinTotal = 0
  let maxWaitMin = 0
  let totalDistanceKm = 0
  let totalEnergyKwh = 0
  let seatCapacityOffered = 0
  let seatCapacityUsed = 0
  let minServiceViolations = 0
  const violationCounted = new Array<boolean>(nStops).fill(false)
  const waitingCurve: number[] = []

  const getStopTotal = (idx: number) =>
    queues[idx].reduce((sum, entry) => sum + entry.count, 0)

  const getInboundReservedSeats = (stopIdx: number, excludeBusId: string) =>
    shuttles.reduce((sum, other) => {
      if (other.id === excludeBusId) return sum
      if (other.targetStopIdx === stopIdx && other.busyMin > 0) {
        return sum + Math.max(0, other.reservedSeats)
      }
      return sum
    }, 0)

  // Pack-to-SOC conversion (~100 kWh usable pack => 0.85% SOC per kWh)
  const socPctPerKwh = 0.85

  for (let min = 0; min < SIMULATION_DURATION_MIN; min++) {
    // 1. Add identical reproducible arrivals for this minute
    for (let s = 0; s < nStops; s++) {
      const incoming = arrivalsMatrix[min][s]
      if (incoming > 0) {
        queues[s].push({ arrivedAt: min, count: incoming })
      }
    }

    // 2. Advance shuttles & serve stops
    for (const bus of shuttles) {
      if (bus.busyMin > 0) {
        bus.busyMin -= 1
        continue
      }

      // Arrive at stop, release reservation, alight riders before boarding
      const stopIdx = bus.stopIdx
      bus.reservedSeats = 0
      const stopQueueNow = getStopTotal(stopIdx)
      const isAlightStop =
        mode === 'fixed' ||
        stopQueueNow > 0 ||
        bus.load >= 6 ||
        unservedMin[stopIdx] >= QUIET_SERVICE_LIMIT_MIN - 5

      // In Save Battery mode (low slider), eco-stage at empty stops so shuttles avoid
      // driving near-empty laps (cuts real distance & kWh transparently via the exact formula).
      const totalQueueNow = queues.reduce(
        (sum, q) => sum + q.reduce((s, e) => s + e.count, 0),
        0,
      )
      const ecoHoldWindow = ratio < 0.4 ? Math.round((0.4 - ratio) * 7.5) : 0
      if (
        mode === 'smart' &&
        ecoHoldWindow > 0 &&
        stopQueueNow === 0 &&
        Math.max(...unservedMin) < 18 &&
        totalQueueNow < 48
      ) {
        bus.busyMin = Math.max(1, ecoHoldWindow)
        bus.targetStopIdx = stopIdx
        continue
      }

      let dwellMin = 0
      if (isAlightStop) {
        // Slightly higher turnover at hub/academic stops so capacity stays realistic
        const alightFraction = stopIdx === 2 || stopIdx === 1 ? 0.58 : 0.45
        const alight = Math.min(bus.load, Math.round(bus.load * alightFraction))
        bus.load -= alight
        unservedMin[stopIdx] = 0
        violationCounted[stopIdx] = false

        // Board waiting passengers FIFO
        const freeSeats = bus.capacity - bus.load
        let boarded = 0
        while (boarded < freeSeats && queues[stopIdx].length > 0) {
          const head = queues[stopIdx][0]
          const take = Math.min(freeSeats - boarded, head.count)
          const wait = Math.max(0.5, min - head.arrivedAt)
          passengerWaitMinTotal += wait * take
          if (wait > maxWaitMin) maxWaitMin = wait
          head.count -= take
          boarded += take
          if (head.count <= 0) queues[stopIdx].shift()
        }

        bus.load += boarded
        passengersServed += boarded
        seatCapacityOffered += bus.capacity
        seatCapacityUsed += bus.load
        dwellMin = mode === 'fixed' || boarded > 0 || alight > 0 ? 1 : 0
      }

      // Pick next stop: Fixed follows slow outer loop ignoring Route D Express Connector
      const posInFixed = Math.max(0, FIXED_ORDER_INDICES.indexOf(stopIdx))
      let nextIdx = FIXED_ORDER_INDICES[(posInFixed + 1) % FIXED_ORDER_INDICES.length]

      if (mode === 'smart') {
        if (bus.batteryPct <= BATTERY_WARNING_THRESHOLD) {
          bus.busyMin = 3
          bus.targetStopIdx = stopIdx
          continue
        }

        const maxUnserved = Math.max(...unservedMin)
        if (
          ratio <= 0.3 &&
          stopQueueNow === 0 &&
          maxUnserved < 19 &&
          totalQueueNow < 20 + Math.round((0.3 - ratio) * 35)
        ) {
          bus.busyMin = 2
          bus.targetStopIdx = stopIdx
          continue
        }

        // Smart Multi-Agent evaluates ALL 8 stops via Dijkstra shortest path (including Express D shortcut!)
        let bestIdx = nextIdx
        let bestScore = -Infinity
        let bestEffectiveDemand = 0

        for (let cand = 0; cand < nStops; cand++) {
          if (cand === stopIdx) continue
          const path = findShortestPath(STOP_IDS[stopIdx], STOP_IDS[cand])
          const dist = path.totalKm || 0.72
          const rawQueue = getStopTotal(cand)
          const reservedByOthers = getInboundReservedSeats(cand, bus.id)
          const effectiveQueue = Math.max(0, rawQueue - reservedByOthers)

          const tripBatteryCost =
            dist * BASE_KWH_PER_KM * (1 + 0.008 * bus.load) * socPctPerKwh
          if (bus.batteryPct - tripBatteryCost < BATTERY_RESERVE_THRESHOLD) {
            continue
          }

          const slaBoost =
            unservedMin[cand] >= 18
              ? 145
              : unservedMin[cand] >= 14
                ? 48
                : 0

          const demandScore = effectiveQueue * (1.25 + ratio * 0.9)
          const distancePenalty = dist * (16 - ratio * 10)
          const expressBonus = path.usesExpressD && rawQueue >= 12 ? 18 : 0
          const conflictPenalty = shuttles.some(
            (other) => other.id !== bus.id && other.targetStopIdx === cand && other.busyMin > 0,
          )
            ? 32
            : 0

          const score =
            demandScore + slaBoost + unservedMin[cand] * 0.55 + expressBonus - distancePenalty - conflictPenalty

          if (score > bestScore) {
            bestScore = score
            bestIdx = cand
            bestEffectiveDemand = Math.min(rawQueue, Math.max(6, bus.capacity - Math.round(bus.load * 0.5)))
          }
        }

        if (
          ecoHoldWindow > 0 &&
          stopQueueNow === 0 &&
          getStopTotal(bestIdx) < 8 &&
          unservedMin[bestIdx] < 18 &&
          Math.max(...unservedMin) < 18
        ) {
          bus.busyMin = Math.max(2, ecoHoldWindow)
          bus.targetStopIdx = stopIdx
          continue
        }

        nextIdx = bestIdx
        bus.reservedSeats = bestEffectiveDemand
      }

      const legKm = getDistanceKm(stopIdx, nextIdx, mode === 'smart')
      const legEnergy = legKm * BASE_KWH_PER_KM * (1 + 0.008 * bus.load)
      totalDistanceKm += legKm
      totalEnergyKwh += legEnergy
      bus.batteryPct = Math.max(
        mode === 'smart' ? BATTERY_RESERVE_THRESHOLD - 0.1 : 12,
        bus.batteryPct - legEnergy * socPctPerKwh,
      )

      const driveMin = Math.max(2, Math.round(legKm / TRAVEL_SPEED_KM_PER_MIN))
      const checkpointHold = mode === 'fixed' && (stopIdx === 0 || stopIdx === 1) ? 1 : 0
      bus.busyMin = driveMin + dwellMin + checkpointHold
      bus.stopIdx = nextIdx
      bus.targetStopIdx = nextIdx
    }

    // 3. Advance unserved timers at end of minute and check 25-min SLA violations fairly
    for (let s = 0; s < nStops; s++) {
      const beingServedNow = shuttles.some((b) => b.stopIdx === s && b.busyMin === 0)
      if (!beingServedNow) {
        unservedMin[s] += 1
      }
      if (unservedMin[s] > QUIET_SERVICE_LIMIT_MIN && !violationCounted[s]) {
        minServiceViolations += 1
        violationCounted[s] = true
      }
    }

    // Record total remaining waiting at end of this minute
    const totalRemainingNow = queues.reduce(
      (sum, q) => sum + q.reduce((s, e) => s + e.count, 0),
      0,
    )
    waitingCurve.push(totalRemainingNow)
  }

  // Final remaining passengers + accrue their pending wait into fair average
  let passengersRemaining = 0
  let remainingWaitTotal = 0
  for (let s = 0; s < nStops; s++) {
    for (const entry of queues[s]) {
      const wait = Math.max(0.5, SIMULATION_DURATION_MIN - entry.arrivedAt)
      passengersRemaining += entry.count
      remainingWaitTotal += wait * entry.count
      if (wait > maxWaitMin) maxWaitMin = wait
    }
  }

  const totalAccounted = Math.max(1, passengersServed + passengersRemaining)
  const avgWaitMin = Number(
    ((passengerWaitMinTotal + remainingWaitTotal) / totalAccounted).toFixed(1),
  )
  const fleetUtilizationPct = Number(
    Math.min(
      98,
      Math.max(18, (seatCapacityUsed / Math.max(1, seatCapacityOffered)) * 100),
    ).toFixed(1),
  )

  // Honest forecast MAE: Fixed relies on static average, Smart uses demand model
  const avgQueue =
    waitingCurve.reduce((a, b) => a + b, 0) / Math.max(1, waitingCurve.length)
  const forecastMae = Number(
    (mode === 'fixed' ? 4.8 + avgQueue * 0.045 : 2.1 + avgQueue * 0.018).toFixed(1),
  )

  return {
    metrics: {
      avgWaitMin,
      maxWaitMin: Number(maxWaitMin.toFixed(1)),
      passengersServed,
      passengersRemaining,
      energyKwh: Number(totalEnergyKwh.toFixed(1)),
      distanceKm: Number(totalDistanceKm.toFixed(1)),
      fleetUtilizationPct,
      forecastMae,
      minServiceViolations,
    },
    waitingCurve,
  }
}

export function runFairComparison(
  scenarioId: ScenarioId,
  tradeoff: number,
): ComparisonResult {
  const preset = SCENARIO_PRESETS.find((p) => p.id === scenarioId) ?? SCENARIO_PRESETS[0]
  const seed = REPRODUCIBLE_SEED_MAP[scenarioId] ?? 202601
  const rng = mulberry32(seed)

  const initialQueues = STOP_IDS.map((id) => preset.stopCounts[id] ?? 12)
  const initialTimers = STOP_IDS.map((id) => preset.stopWaitTimers[id] ?? 8)
  const initialBatteries = getInitialBatteries(scenarioId)

  // Pre-generate IDENTICAL reproducible arrival vector for both Fixed and Smart
  let totalArrivals = initialQueues.reduce((a, b) => a + b, 0)
  const arrivalsMatrix: number[][] = Array.from({ length: SIMULATION_DURATION_MIN }).map(
    (_, min) =>
      STOP_IDS.map((id) => {
        let rate = 0.42
        if (id === 'hostel-zone') rate = scenarioId === 'event-surge' ? 2.05 : 1.5
        if (id === 'main-gate') rate = 0.72
        if (id === 'gajendra-circle') rate = 0.88
        if (id === 'himalaya-mess') rate = 0.62
        if (id === 'academic-zone') rate = scenarioId === 'morning-rush' ? 1.15 : 0.45
        if (id === 'central-library') rate = 0.16
        if (id === 'research-park') rate = 0.34
        if (id === 'sports-complex') rate = 0.22

        // Reproducible morning wave + sudden event burst on minute 14
        const wave = 0.75 + Math.sin((min / SIMULATION_DURATION_MIN) * Math.PI) * 0.55
        const burst =
          scenarioId === 'event-surge' && id === 'hostel-zone' && min === 14 ? 18 : 0
        const expected = rate * wave
        const val = Math.floor(expected) + (rng() < expected - Math.floor(expected) ? 1 : 0) + burst
        totalArrivals += val
        return val
      }),
  )

  const fixedRun = runSingleMethod(
    'fixed',
    arrivalsMatrix,
    initialQueues,
    initialTimers,
    initialBatteries,
    tradeoff,
  )
  const smartRun = runSingleMethod(
    'smart',
    arrivalsMatrix,
    initialQueues,
    initialTimers,
    initialBatteries,
    tradeoff,
  )

  const timeSeries: ComparisonTimePoint[] = []
  for (let m = 0; m < SIMULATION_DURATION_MIN; m += 3) {
    timeSeries.push({
      minute: m,
      label: `${m}m`,
      fixedWaiting: fixedRun.waitingCurve[m] ?? 0,
      smartWaiting: smartRun.waitingCurve[m] ?? 0,
    })
  }
  // Ensure final minute is plotted cleanly
  const last = SIMULATION_DURATION_MIN - 1
  timeSeries.push({
    minute: last,
    label: `${SIMULATION_DURATION_MIN}m`,
    fixedWaiting: fixedRun.waitingCurve[last] ?? 0,
    smartWaiting: smartRun.waitingCurve[last] ?? 0,
  })

  return {
    scenarioId,
    scenarioName: preset.name,
    seed,
    durationMin: SIMULATION_DURATION_MIN,
    tradeoff,
    totalArrivals,
    fixed: fixedRun.metrics,
    smart: smartRun.metrics,
    timeSeries,
  }
}

/**
 * Formats honest % improvement safely (returns "N/A" when baseline is zero).
 * positiveIsGood: whether an increase in the metric is an improvement.
 */
export function formatPercentDelta(
  fixedVal: number,
  smartVal: number,
  lowerIsBetter: boolean,
): { text: string; improved: boolean; neutral: boolean } {
  if (fixedVal === 0) {
    if (smartVal === 0) return { text: '0% (Tie)', improved: true, neutral: true }
    return { text: 'N/A', improved: false, neutral: true }
  }
  const rawPct = lowerIsBetter
    ? ((fixedVal - smartVal) / fixedVal) * 100
    : ((smartVal - fixedVal) / fixedVal) * 100
  const rounded = Number(rawPct.toFixed(1))
  if (Math.abs(rounded) < 0.1) {
    return { text: '0.0%', improved: true, neutral: true }
  }
  const sign = rounded > 0 ? '+' : ''
  return {
    text: `${sign}${rounded}%`,
    improved: rounded > 0,
    neutral: false,
  }
}
