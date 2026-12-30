import React, { Suspense, useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react'
import {
  CAMPUS_OPTIONS,
  getCrowdLevelFromCount,
  type CampusId,
  type StopData,
} from './data/campusData'
import {
  BATTERY_WARNING_THRESHOLD,
  SCENARIO_PRESETS,
  computeTradeoffMetrics,
  createInitialShuttles,
  createInitialStops,
  generateRecommendations,
  type ActiveDispatchLink,
  type DispatchRecommendation,
  type KaggleCsvPreview,
  type LiveShuttleState,
  type ScenarioId,
} from './engine/multiAgentEngine'
import {
  SHUTTLE_PATROL_ROUTES,
  estimateTravelMin,
  type RouteId,
} from './data/campusNetwork'
import { LoginScreen } from './components/LoginScreen'
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
  type CameraGoal,
} from './scene/cameraDefaults'

const loadCampusMapScene = () => import('./components/CampusMapScene')
const LazyCampusMapScene = React.lazy(() =>
  loadCampusMapScene().then((m) => ({ default: m.CampusMapScene })),
)

/** Optional .glb paths placed in public/models/ to idle-preload on the Login screen */
const OPTIONAL_GLB_MODELS: string[] = []

const CampusLoadingOverlay: React.FC = () => (
  <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-br from-[#DCEEFF] via-[#EAF2F8] to-[#F4F8FB]">
    <div className="glass-panel-solid flex w-[340px] flex-col items-center rounded-2xl px-7 py-6 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[#059669]/25 bg-[#059669]/10">
        <span className="h-3 w-3 rounded-full bg-[#059669] animate-pulse-soft" />
      </div>
      <p className="font-display text-sm font-bold tracking-tight text-[#0F172A]">
        Initializing Campus Digital Twin...
      </p>
      <p className="mt-1 font-mono-tech text-[11px] text-[#475569]">
        Warming up 5-route grid &amp; shaders
      </p>
      <div className="relative mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#0F172A]/8">
        <div className="animate-twin-shimmer absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#059669]/75 to-transparent" />
      </div>
    </div>
  </div>
)
import { ControlHUD, type AppView } from './components/ControlHUD'
import { StopDetailCard } from './components/StopDetailCard'
import { LeftControlDrawer } from './components/LeftControlDrawer'
import { RightFleetPanel } from './components/RightFleetPanel'
import { CompareResultsView } from './components/CompareResultsView'
import {
  OperatorLogView,
  type LogActionType,
  type OperatorLogEntry,
} from './components/OperatorLogView'
import { signOut } from 'firebase/auth'
import {
  auth,
  isFirebaseConfigured,
  loadOperatorLogsFromCloud,
  writeOperatorLogToCloud,
  writeSimulationRunToCloud,
} from './lib/firebase'
import { type ComparisonResult } from './engine/comparisonEngine'
import {
  JudgeDemoHelper,
  type DemoChecklistState,
} from './components/JudgeDemoHelper'

interface SessionState {
  campusId: CampusId
  pilotEmail: string
}

interface ToastMessage {
  id: number
  text: string
  tone: 'mint' | 'coral' | 'sky'
}

const STOP_QUEUE_CAPS: Record<string, { target: number; max: number }> = {
  'hostel-zone': { target: 64, max: 110 },
  'main-gate': { target: 32, max: 44 },
  'gajendra-circle': { target: 21, max: 32 },
  'himalaya-mess': { target: 18, max: 28 },
  'academic-zone': { target: 14, max: 26 },
  'research-park': { target: 12, max: 22 },
  'sports-complex': { target: 9, max: 18 },
  'central-library': { target: 4, max: 12 },
}

const LOG_STORAGE_KEY = 'ecotransit_operator_log_v1'

function loadStoredLog(): OperatorLogEntry[] {
  try {
    const raw = window.localStorage.getItem(LOG_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function escapeCsvCell(val: string) {
  const safe = String(val).replace(/"/g, '""')
  return `"${safe}"`
}

export const App: React.FC = () => {
  const [session, setSession] = useState<SessionState | null>(null)
  const [activeView, setActiveView] = useState<AppView>('map')

  // Step 2 live simulation state
  const [scenarioId, setScenarioId] = useState<ScenarioId>('normal')
  const [tradeoff, setTradeoff] = useState<number>(50)
  const [stops, setStops] = useState<StopData[]>(() => createInitialStops('normal'))
  const [shuttles, setShuttles] = useState<LiveShuttleState[]>(() =>
    createInitialShuttles('normal', createInitialStops('normal')),
  )
  const [isPlaying, setIsPlaying] = useState<boolean>(true)
  const [acceptedRecIds, setAcceptedRecIds] = useState<Set<string>>(() => new Set())
  const [activeDispatch, setActiveDispatch] = useState<ActiveDispatchLink | null>(null)
  const [kaggleData, setKaggleData] = useState<KaggleCsvPreview | null>(null)
  const [focusMlNonce, setFocusMlNonce] = useState<number>(0)
  const [graphicsQuality, setGraphicsQuality] = useState<'balanced' | 'high'>('balanced')
  const [sceneReady, setSceneReady] = useState<boolean>(false)
  const [highlightedRouteId, setHighlightedRouteId] = useState<RouteId | null>(null)
  const [cloudConnected, setCloudConnected] = useState<boolean>(false)
  const sessionRef = useRef<SessionState | null>(null)
  sessionRef.current = session

  // Step 3 Operator Log (persisted in localStorage) & Judge Demo helper
  const [operatorLog, setOperatorLog] = useState<OperatorLogEntry[]>(() => loadStoredLog())
  const [demoHelperOpen, setDemoHelperOpen] = useState<boolean>(false)
  const [demoChecklist, setDemoChecklist] = useState<DemoChecklistState>({
    loggedIn: false,
    viewed3DCrowd: false,
    triggeredSurge: false,
    drainedBus2: false,
    openedCompare: false,
  })

  // Drawers
  const [leftOpen, setLeftOpen] = useState<boolean>(true)
  const [rightOpen, setRightOpen] = useState<boolean>(true)

  // Selection & camera
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null)
  const [cameraGoal, setCameraGoal] = useState<CameraGoal | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  const goalCounterRef = useRef(0)
  const toastTimerRef = useRef<number | null>(null)
  const tickCountRef = useRef(0)
  const stopsRef = useRef(stops)
  stopsRef.current = stops

  // Persist operator log cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(operatorLog))
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [operatorLog])

  const appendLog = useCallback(
    (
      action: LogActionType,
      busId: string,
      targetStop: string,
      batteryAfter: string,
      reason: string,
    ) => {
      const now = new Date()
      const timestamp = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      const entry: OperatorLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp,
        action,
        busId,
        targetStop,
        batteryAfter,
        reason,
      }
      setOperatorLog((prev) => [entry, ...prev].slice(0, 100))

      // Non-blocking Cloud Firestore sync (`operator_logs`)
      const activeSession = sessionRef.current
      if (isFirebaseConfigured) {
        const campusLabel =
          CAMPUS_OPTIONS.find((c) => c.id === activeSession?.campusId)?.name ?? 'IIT Madras'
        void writeOperatorLogToCloud({
          timestamp,
          campus: campusLabel,
          pilotEmail: activeSession?.pilotEmail ?? 'pilot.iitm@ecotransit.ai',
          action,
          busId,
          targetStop,
          batteryAfterPct: batteryAfter,
          reason,
        }).then((ok) => {
          setCloudConnected(ok)
        })
      }
    },
    [],
  )

  const handleLogSimulationRun = useCallback((result: ComparisonResult) => {
    if (!isFirebaseConfigured) return
    const activeSession = sessionRef.current
    const campusLabel =
      CAMPUS_OPTIONS.find((c) => c.id === activeSession?.campusId)?.name ?? 'IIT Madras'
    void writeSimulationRunToCloud({
      campus: campusLabel,
      scenario: result.scenarioName,
      energyWaitWeight: result.tradeoff,
      fixedSummary: {
        avgWaitMin: result.fixed.avgWaitMin,
        maxWaitMin: result.fixed.maxWaitMin,
        passengersServed: result.fixed.passengersServed,
        passengersRemaining: result.fixed.passengersRemaining,
        energyKwh: result.fixed.energyKwh,
        distanceKm: result.fixed.distanceKm,
        fleetUtilizationPct: result.fixed.fleetUtilizationPct,
        minServiceViolations: result.fixed.minServiceViolations,
      },
      smartSummary: {
        avgWaitMin: result.smart.avgWaitMin,
        maxWaitMin: result.smart.maxWaitMin,
        passengersServed: result.smart.passengersServed,
        passengersRemaining: result.smart.passengersRemaining,
        energyKwh: result.smart.energyKwh,
        distanceKm: result.smart.distanceKm,
        fleetUtilizationPct: result.smart.fleetUtilizationPct,
        minServiceViolations: result.smart.minServiceViolations,
      },
    }).then((ok) => {
      if (ok) setCloudConnected(true)
    })
  }, [])

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'mint') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ id: Date.now(), text, tone })
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
    }, 3200)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  // Derived live metrics
  const mostCrowdedStop = useMemo(
    () => stops.reduce((max, s) => (s.passengersWaiting > max.passengersWaiting ? s : max), stops[0]),
    [stops],
  )
  const leastCrowdedStop = useMemo(
    () => stops.reduce((min, s) => (s.passengersWaiting < min.passengersWaiting ? s : min), stops[0]),
    [stops],
  )
  const totalWaiting = useMemo(
    () => stops.reduce((sum, s) => sum + s.passengersWaiting, 0),
    [stops],
  )
  const selectedStop = useMemo(
    () => (selectedStopId ? stops.find((s) => s.id === selectedStopId) ?? null : null),
    [selectedStopId, stops],
  )
  const tradeoffMetrics = useMemo(
    () => computeTradeoffMetrics(tradeoff, stops, shuttles),
    [tradeoff, stops, shuttles],
  )
  const recommendations = useMemo(
    () => generateRecommendations(stops, shuttles, tradeoff, acceptedRecIds),
    [stops, shuttles, tradeoff, acceptedRecIds],
  )

  const focusCameraOnStop = useCallback((stop: StopData) => {
    goalCounterRef.current += 1
    const [bx, , bz] = stop.barPosition
    const [ox, oy, oz] = stop.cameraOffset
    setSelectedStopId(stop.id)
    setDemoChecklist((c) => ({ ...c, viewed3DCrowd: true }))
    setCameraGoal({
      id: goalCounterRef.current,
      position: [bx + ox, oy, bz + oz],
      target: [bx, 2.8, bz],
    })
  }, [])

  const handleSelectStop = useCallback(
    (stop: StopData | null) => {
      if (!stop) {
        setSelectedStopId(null)
        return
      }
      focusCameraOnStop(stop)
    },
    [focusCameraOnStop],
  )

  const handleResetView = useCallback(() => {
    goalCounterRef.current += 1
    setCameraGoal({
      id: goalCounterRef.current,
      position: DEFAULT_CAMERA_POSITION,
      target: DEFAULT_CAMERA_TARGET,
    })
  }, [])

  const applyScenario = useCallback(
    (nextId: ScenarioId, showNotice = true) => {
      const preset = SCENARIO_PRESETS.find((p) => p.id === nextId) ?? SCENARIO_PRESETS[0]
      const nextStops = createInitialStops(nextId)
      const nextShuttles = createInitialShuttles(nextId, nextStops)
      setScenarioId(nextId)
      setTradeoff(preset.defaultTradeoff)
      setStops(nextStops)
      setShuttles(nextShuttles)
      setAcceptedRecIds(new Set())
      setActiveDispatch(null)
      if (showNotice) {
        appendLog(
          'Scenario Switch',
          'ALL',
          'Campus Loop',
          `B1:${Math.round(nextShuttles[0].batteryPct)}% B2:${Math.round(nextShuttles[1].batteryPct)}%`,
          `Loaded "${preset.name}" — ${preset.shortDescription}`,
        )
        pushToast(
          `Scenario loaded: ${preset.name}`,
          nextId === 'low-battery' || nextId === 'event-surge' ? 'coral' : 'sky',
        )
      }
    },
    [appendLog, pushToast],
  )

  const handleTriggerSurge = useCallback(() => {
    const hostelBefore = stopsRef.current.find((s) => s.id === 'hostel-zone')?.passengersWaiting ?? 52
    const hostelAfter = Math.min(110, hostelBefore + 45)
    setStops((prev) =>
      prev.map((s) => {
        if (s.id !== 'hostel-zone') return s
        const nextCount = Math.min(110, s.passengersWaiting + 45)
        return {
          ...s,
          passengersWaiting: nextCount,
          crowdLevel: getCrowdLevelFromCount(nextCount),
          forecastTrend: 'rising',
          forecastDelta: '+45 surge',
        }
      }),
    )
    const dispatchBus = shuttles.find((b) => b.batteryPct > BATTERY_WARNING_THRESHOLD)
    const hostel = stopsRef.current.find((s) => s.id === 'hostel-zone')
    if (hostel) {
      setActiveDispatch({
        shuttleId: dispatchBus?.id ?? 'BUS-1',
        targetStopId: 'hostel-zone',
        startedAt: Date.now(),
        color: '#EA580C',
      })
      goalCounterRef.current += 1
      const [bx, , bz] = hostel.barPosition
      setSelectedStopId('hostel-zone')
      setCameraGoal({
        id: goalCounterRef.current,
        position: [
          bx + hostel.cameraOffset[0],
          hostel.cameraOffset[1] + 2,
          bz + hostel.cameraOffset[2],
        ],
        target: [bx, 3.6, bz],
      })
    }
    setDemoChecklist((c) => ({ ...c, triggeredSurge: true }))
    appendLog(
      'Trigger Sudden Surge',
      dispatchBus?.id ?? 'BUS-1',
      'Hostel Zone',
      dispatchBus ? `${Math.round(dispatchBus.batteryPct - 6)}%` : 'N/A',
      `Injected +45 passengers at Hostel Zone (${hostelBefore} → ${hostelAfter} waiting). Coordinator recomputed priority.`,
    )
    pushToast('Sudden Surge (+45) triggered at Hostel Zone — Coordinator updated.', 'coral')
  }, [appendLog, pushToast, shuttles])

  const handleDrainBus2 = useCallback(() => {
    setShuttles((prev) =>
      prev.map((b) =>
        b.id === 'BUS-2'
          ? {
              ...b,
              batteryPct: 22,
              status: 'LOW BATTERY BLOCKED',
              isPriorityDispatch: false,
            }
          : b,
      ),
    )
    setActiveDispatch((curr) => (curr?.shuttleId === 'BUS-2' ? null : curr))
    setDemoChecklist((c) => ({ ...c, drainedBus2: true }))
    appendLog(
      'Drain BUS-2 Battery',
      'BUS-2',
      'Reserve Lock',
      '22%',
      'Dropped BUS-2 SOC to 22% near the 20% safety reserve. Long-route dispatch blocked automatically.',
    )
    pushToast('BUS-2 battery dropped to 22% — safety reserve lock engaged.', 'coral')
  }, [appendLog, pushToast])

  const handleAcceptRecommendation = useCallback(
    (rec: DispatchRecommendation) => {
      if (!rec.batteryFeasible) {
        pushToast(`${rec.shuttleId} blocked: protecting 20% battery safety reserve.`, 'coral')
        return
      }
      setAcceptedRecIds((prev) => {
        const next = new Set(prev)
        next.add(rec.id)
        return next
      })
      setShuttles((prev) =>
        prev.map((b) =>
          b.id === rec.shuttleId
            ? {
                ...b,
                status: 'REROUTING',
                destinationStopId: rec.targetStopId,
                isPriorityDispatch: true,
              }
            : b,
        ),
      )
      setActiveDispatch({
        shuttleId: rec.shuttleId,
        targetStopId: rec.targetStopId,
        startedAt: Date.now(),
        color: rec.type === 'quiet-service' ? '#0284C7' : '#059669',
      })
      const targetStop = stopsRef.current.find((s) => s.id === rec.targetStopId)
      if (targetStop) focusCameraOnStop(targetStop)
      appendLog(
        'Accept',
        rec.shuttleId,
        rec.targetStopName,
        `${rec.projectedBatteryPct}%`,
        rec.reason,
      )
      pushToast(`Dispatched ${rec.shuttleId} → ${rec.targetStopName} (Safe >= 20%).`, 'mint')
    },
    [appendLog, focusCameraOnStop, pushToast],
  )

  const handleRerouteRecommendation = useCallback(
    (rec: DispatchRecommendation) => {
      const candidates = shuttles
        .filter((b) => b.batteryPct > BATTERY_WARNING_THRESHOLD)
        .sort((a, b) => {
          const aFree = a.capacity - a.occupancy
          const bFree = b.capacity - b.occupancy
          if ((aFree > 0) !== (bFree > 0)) return bFree > 0 ? 1 : -1
          return b.batteryPct - a.batteryPct
        })
      const alt = candidates.find((b) => b.id !== rec.shuttleId) ?? candidates[0]
      if (!alt) {
        pushToast('No feasible EV shuttle above 25% reserve for rerouting.', 'coral')
        return
      }
      const proj = Math.max(20, Math.round(alt.batteryPct - 6))
      setShuttles((prev) =>
        prev.map((b) =>
          b.id === alt.id
            ? {
                ...b,
                status: 'REROUTING',
                destinationStopId: rec.targetStopId,
                isPriorityDispatch: true,
              }
            : b,
        ),
      )
      setActiveDispatch({
        shuttleId: alt.id,
        targetStopId: rec.targetStopId,
        startedAt: Date.now(),
        color: '#0284C7',
      })
      appendLog(
        'Reroute',
        alt.id,
        rec.targetStopName,
        `${proj}%`,
        `Operator overrode ${rec.shuttleId} and assigned higher-SOC ${alt.id} (${Math.round(alt.batteryPct)}% → ${proj}%) to ${rec.targetStopName}.`,
      )
      pushToast(
        `Rerouted ${alt.id} (${Math.round(alt.batteryPct)}% SOC) → ${rec.targetStopName}.`,
        'sky',
      )
    },
    [appendLog, pushToast, shuttles],
  )

  const handleExportLogCsv = useCallback(() => {
    const header = ['Timestamp', 'Action', 'Bus ID', 'Target Stop', 'Battery After', 'Reason']
    const rows = operatorLog.map((e) =>
      [e.timestamp, e.action, e.busId, e.targetStop, e.batteryAfter, e.reason]
        .map(escapeCsvCell)
        .join(','),
    )
    const csv = [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ecotransit-operator-log-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    pushToast('Exported operator decision log as CSV.', 'mint')
  }, [operatorLog, pushToast])

  const handleClearLog = useCallback(() => {
    setOperatorLog([])
    pushToast('Operator log cleared.', 'sky')
  }, [pushToast])

  const handleChangeView = useCallback((view: AppView) => {
    setActiveView(view)
    setFocusMlNonce(0)
    if (view === 'compare') {
      setDemoChecklist((c) => ({ ...c, openedCompare: true }))
    }
  }, [])

  const handleOpenMlValidation = useCallback(() => {
    setActiveView('compare')
    setDemoChecklist((c) => ({ ...c, openedCompare: true }))
    setFocusMlNonce(Date.now())
  }, [])

  // Quietly preload 3D campus chunk, tree cutout texture, and any optional GLB models during idle time on Login
  useEffect(() => {
    if (session) return
    let cancelled = false
    const preloadAssets = () => {
      if (cancelled) return
      void loadCampusMapScene().catch(() => {
        // Ignore transient chunk preload error; lazy import will retry on login
      })
      try {
        const img = new Image()
        img.src = '/models/tree.png'
      } catch {
        // Ignore image preload error
      }
      if (OPTIONAL_GLB_MODELS.length > 0) {
        void import('@react-three/drei')
          .then(({ useGLTF }) => {
            for (const modelPath of OPTIONAL_GLB_MODELS) {
              try {
                useGLTF.preload(modelPath)
              } catch {
                // Gracefully skip missing/invalid optional GLB model
              }
            }
          })
          .catch(() => {
            // Ignore preload failure
          })
      }
    }

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(preloadAssets, { timeout: 1200 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(idleId)
      }
    }
    const timer = window.setTimeout(preloadAssets, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [session])

  // Live simulation loop driving graph-based node-to-node travel times across Routes A–E
  const patrolIndexRef = useRef<Record<string, number>>({ 'BUS-1': 0, 'BUS-2': 0, 'BUS-3': 0 })
  useEffect(() => {
    if (!session || !isPlaying || activeView !== 'map') return
    const timer = window.setInterval(() => {
      tickCountRef.current += 1
      const tick = tickCountRef.current
      const speedMult = 0.78 + (tradeoff / 100) * 0.52
      const arrivedStopIds = new Set<string>()

      setShuttles((prevShuttles) =>
        prevShuttles.map((bus) => {
          const isBlocked = bus.batteryPct <= BATTERY_WARNING_THRESHOLD
          const patrol = SHUTTLE_PATROL_ROUTES[bus.id] ?? SHUTTLE_PATROL_ROUTES['BUS-1']
          const legIdx = patrolIndexRef.current[bus.id] ?? 0
          const leg = patrol[legIdx % patrol.length]

          if ((bus.dwellTicks ?? 0) > 0 && !isBlocked) {
            const nextDwell = (bus.dwellTicks ?? 0) - 1
            return {
              ...bus,
              dwellTicks: nextDwell,
              isDwelling: nextDwell > 0,
            }
          }

          if (isBlocked) {
            return { ...bus, status: 'LOW BATTERY BLOCKED', isDwelling: false }
          }

          // Advance normalized progress along current graph edge
          const edgeSpeed = (0.085 / Math.max(0.45, leg.lengthKm)) * speedMult * (bus.isPriorityDispatch ? 1.3 : 1)
          const nextU = (bus.t + edgeSpeed) % 1.01
          const drain = bus.isPriorityDispatch ? 0.08 : 0.04
          const nextBatt = Math.max(18, bus.batteryPct - drain)

          if (nextU >= 0.96) {
            const arrivedId = bus.destinationStopId
            arrivedStopIds.add(arrivedId)
            const nextLegIdx = (legIdx + 1) % patrol.length
            patrolIndexRef.current[bus.id] = nextLegIdx
            const nextLeg = patrol[nextLegIdx]
            const stopObj = stopsRef.current.find((s) => s.id === arrivedId)
            const dropOff = Math.min(bus.occupancy, 2 + Math.floor(Math.random() * 5))
            const afterDrop = Math.max(0, bus.occupancy - dropOff)
            const boarding = Math.min(
              bus.capacity - afterDrop,
              Math.min(6, Math.round((stopObj?.passengersWaiting ?? 8) * 0.25)),
            )
            const nextOcc = Math.max(2, Math.min(bus.capacity, afterDrop + boarding))
            if (bus.isPriorityDispatch) {
              setActiveDispatch((curr) => (curr?.shuttleId === bus.id ? null : curr))
            }
            return {
              ...bus,
              t: 0,
              batteryPct: nextBatt,
              occupancy: nextOcc,
              currentStopId: arrivedId,
              destinationStopId: nextLeg.toStopId !== arrivedId ? nextLeg.toStopId : nextLeg.fromStopId,
              activeRouteId: nextLeg.routeId,
              etaMin: estimateTravelMin(nextLeg.lengthKm),
              isPriorityDispatch: false,
              isDwelling: true,
              dwellTicks: 4,
              status: nextBatt <= BATTERY_WARNING_THRESHOLD ? 'LOW BATTERY BLOCKED' : 'EN ROUTE',
            }
          }

          return {
            ...bus,
            t: nextU,
            batteryPct: nextBatt,
            activeRouteId: leg.routeId,
            etaMin: Math.max(1, Math.round(estimateTravelMin(leg.lengthKm) * (1 - nextU))),
            isDwelling: false,
            status: nextBatt <= BATTERY_WARNING_THRESHOLD ? 'LOW BATTERY BLOCKED' : bus.status,
          }
        }),
      )

      if (tick % 3 === 0 || arrivedStopIds.size > 0) {
        setStops((prevStops) =>
          prevStops.map((s) => {
            const band = STOP_QUEUE_CAPS[s.id] ?? { target: 24, max: 40 }
            const served = arrivedStopIds.has(s.id)
            let delta = 0
            if (served) {
              delta = -Math.min(5, Math.max(1, Math.round(s.passengersWaiting * 0.14)))
            } else if (tick % 6 === 0) {
              // Realistic arrival rate around each stop's own demand band (never pegs all at 110)
              if (s.passengersWaiting < band.target) {
                delta = 1
              } else if (s.passengersWaiting > band.target + 14) {
                delta = tick % 12 === 0 ? -1 : 0
              } else {
                delta = Math.random() < 0.35 ? 1 : 0
              }
            }
            const nextCount = Math.max(2, Math.min(band.max, s.passengersWaiting + delta))
            const nextTimer = served
              ? 0
              : tick % 9 === 0
                ? s.minutesSinceLastService + 1
                : s.minutesSinceLastService
            return {
              ...s,
              passengersWaiting: nextCount,
              crowdLevel: getCrowdLevelFromCount(nextCount),
              minutesSinceLastService: nextTimer,
            }
          }),
        )
      }
    }, 550)

    return () => window.clearInterval(timer)
  }, [session, isPlaying, tradeoff, activeView])

  const handleLoginSuccess = useCallback(
    (campusId: CampusId, pilotEmail: string, isCloud = false) => {
      setSession({ campusId, pilotEmail })
      setCloudConnected(isCloud)
      setActiveView('map')
      setSelectedStopId(null)
      setDemoChecklist((c) => ({ ...c, loggedIn: true }))
      applyScenario('normal', false)
      goalCounterRef.current += 1
      setCameraGoal({
        id: goalCounterRef.current,
        position: DEFAULT_CAMERA_POSITION,
        target: DEFAULT_CAMERA_TARGET,
      })

      // Hydrate recent operator_logs from Firestore on login (falls back gracefully to localStorage)
      if (isFirebaseConfigured) {
        const campusLabel =
          CAMPUS_OPTIONS.find((c) => c.id === campusId)?.name ?? 'IIT Madras'
        void loadOperatorLogsFromCloud(campusLabel, 50).then((remote) => {
          if (remote && remote.length > 0) {
            setCloudConnected(true)
            setOperatorLog((prev) => {
              const seen = new Set(prev.map((e) => `${e.timestamp}-${e.action}-${e.busId}-${e.targetStop}`))
              const mapped: OperatorLogEntry[] = remote
                .filter((r) => !seen.has(`${r.timestamp}-${r.action}-${r.busId}-${r.targetStop}`))
                .map((r) => ({
                  id: `fs-${r.id}`,
                  timestamp: r.timestamp,
                  action: r.action as LogActionType,
                  busId: r.busId,
                  targetStop: r.targetStop,
                  batteryAfter: r.batteryAfterPct,
                  reason: r.reason,
                }))
              return [...mapped, ...prev].slice(0, 100)
            })
          }
        })
      }
    },
    [applyScenario],
  )

  const handleLogout = useCallback(() => {
    setSelectedStopId(null)
    setActiveDispatch(null)
    setDemoHelperOpen(false)
    setSceneReady(false)
    setSession(null)
    setCloudConnected(false)
    if (auth) {
      void signOut(auth).catch(() => {
        // Ignore signOut error when offline
      })
    }
  }, [])

  const campusName =
    CAMPUS_OPTIONS.find((c) => c.id === session?.campusId)?.name ?? 'IIT Madras'
  const bus2Battery = shuttles.find((b) => b.id === 'BUS-2')?.batteryPct ?? 86

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-screen w-screen overflow-hidden bg-[#E6F0F8]">
        <AnimatePresence mode="wait">
          {!session ? (
            <LoginScreen key="login" onLoginSuccess={handleLoginSuccess} />
          ) : (
            <motion.main
              key="control-view"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.99 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-full overflow-hidden"
            >
              {/* Persistent 3D Canvas keeps orbit & live state smooth across tab switches */}
              <div
                className={
                  activeView === 'map'
                    ? 'relative h-full w-full'
                    : 'pointer-events-none invisible absolute inset-0 h-full w-full'
                }
              >
                <Suspense fallback={<CampusLoadingOverlay />}>
                  <LazyCampusMapScene
                    stops={stops}
                    shuttles={shuttles}
                    activeDispatch={activeDispatch}
                    selectedStopId={selectedStopId}
                    onSelectStop={handleSelectStop}
                    cameraGoal={cameraGoal}
                    graphicsQuality={graphicsQuality}
                    highlightedRouteId={highlightedRouteId}
                    isActive={activeView === 'map'}
                    onReady={() => setSceneReady(true)}
                  />
                </Suspense>

                <AnimatePresence>
                  {activeView === 'map' && !sceneReady && (
                    <motion.div
                      key="scene-warmup-shimmer"
                      initial={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.28, ease: 'easeOut' }}
                      className="pointer-events-none absolute inset-0 z-30"
                    >
                      <CampusLoadingOverlay />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <ControlHUD
                campusName={campusName}
                pilotEmail={session.pilotEmail}
                activeView={activeView}
                onChangeView={handleChangeView}
                totalWaiting={totalWaiting}
                mostCrowdedStop={mostCrowdedStop}
                leastCrowdedStop={leastCrowdedStop}
                isPlaying={isPlaying}
                selectedStopId={selectedStopId}
                logCount={operatorLog.length}
                demoHelperOpen={demoHelperOpen}
                cloudConnected={cloudConnected}
                graphicsQuality={graphicsQuality}
                onToggleGraphicsQuality={() => {
                  setGraphicsQuality((q) => {
                    const next = q === 'high' ? 'balanced' : 'high'
                    pushToast(
                      next === 'high'
                        ? 'Graphics Quality: High (Bloom, Vignette & ACES enabled)'
                        : 'Graphics Quality: Balanced (Post-Processing off for max FPS)',
                      'sky',
                    )
                    return next
                  })
                }}
                highlightedRouteId={highlightedRouteId}
                onToggleHighlightRoute={(routeId) => {
                  setHighlightedRouteId((curr) => (curr === routeId ? null : routeId))
                }}
                onToggleDemoHelper={() => setDemoHelperOpen((o) => !o)}
                onHighlightMost={() => focusCameraOnStop(mostCrowdedStop)}
                onHighlightLeast={() => focusCameraOnStop(leastCrowdedStop)}
                onResetView={handleResetView}
                onLogout={handleLogout}
              />

              {/* 3D Map Drawers */}
              {activeView === 'map' && (
                <>
                  <LeftControlDrawer
                    open={leftOpen}
                    onToggleOpen={() => setLeftOpen((o) => !o)}
                    scenarioId={scenarioId}
                    onSelectScenario={(id) => applyScenario(id, true)}
                    tradeoff={tradeoff}
                    onChangeTradeoff={setTradeoff}
                    estimatedKwh={tradeoffMetrics.estimatedKwh}
                    avgWaitMin={tradeoffMetrics.avgWaitMin}
                    modeLabel={tradeoffMetrics.modeLabel}
                    isPlaying={isPlaying}
                    onTogglePlay={() => {
                      setIsPlaying((p) => {
                        pushToast(p ? 'Live simulation paused.' : 'Live simulation resumed.', 'sky')
                        return !p
                      })
                    }}
                    onReset={() => applyScenario(scenarioId, true)}
                    onTriggerSurge={handleTriggerSurge}
                    onDrainBus2={handleDrainBus2}
                    bus2Battery={bus2Battery}
                  />

                  <RightFleetPanel
                    open={rightOpen}
                    onToggleOpen={() => setRightOpen((o) => !o)}
                    shuttles={shuttles}
                    stops={stops}
                    activeStop={selectedStop ?? mostCrowdedStop}
                    onSelectStop={focusCameraOnStop}
                    recommendations={recommendations}
                    onAcceptRecommendation={handleAcceptRecommendation}
                    onRerouteRecommendation={handleRerouteRecommendation}
                    kaggleData={kaggleData}
                    onKaggleLoaded={(data) => {
                      setKaggleData(data)
                      if (data) {
                        pushToast(
                          `Loaded ${data.fileName} (${data.rowCount} rows) — Kaggle Bus Demand Ready.`,
                          'mint',
                        )
                      }
                    }}
                    onOpenMlValidation={handleOpenMlValidation}
                  />

                  <StopDetailCard
                    stop={selectedStop}
                    mostCrowdedStop={mostCrowdedStop}
                    leastCrowdedStop={leastCrowdedStop}
                    shiftForRightPanel={rightOpen}
                    onClose={() => setSelectedStopId(null)}
                    onFocusStop={focusCameraOnStop}
                  />
                </>
              )}

              {/* Compare Results & Operator Log Views */}
              <AnimatePresence mode="wait">
                {activeView === 'compare' && (
                  <CompareResultsView
                    key="view-compare"
                    scenarioId={scenarioId}
                    tradeoff={tradeoff}
                    onChangeTradeoff={setTradeoff}
                    onSelectScenario={(id) => applyScenario(id, true)}
                    focusMlNonce={focusMlNonce}
                    onLogSimulationRun={handleLogSimulationRun}
                  />
                )}
                {activeView === 'log' && (
                  <OperatorLogView
                    key="view-log"
                    entries={operatorLog}
                    onClearLog={handleClearLog}
                    onExportCsv={handleExportLogCsv}
                  />
                )}
              </AnimatePresence>

              {/* Floating 2-Min Judge Demo Helper */}
              <JudgeDemoHelper
                open={demoHelperOpen}
                onClose={() => setDemoHelperOpen(false)}
                checklist={demoChecklist}
                onToggleStep={(key) =>
                  setDemoChecklist((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                onJumpToView={handleChangeView}
              />

              {/* Subtle Toast Notification */}
              <AnimatePresence>
                {toast && (
                  <motion.div
                    key={toast.id}
                    initial={{ opacity: 0, y: -14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.96 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none fixed top-20 left-1/2 z-50 -translate-x-1/2"
                  >
                    <div
                      className={[
                        'glass-panel-solid flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium shadow-xl',
                        toast.tone === 'coral'
                          ? 'border-[#EA580C]/45 text-[#9A3412]'
                          : toast.tone === 'sky'
                            ? 'border-[#0284C7]/40 text-[#0C4A6E]'
                            : 'border-[#059669]/40 text-[#065F46]',
                      ].join(' ')}
                    >
                      {toast.tone === 'coral' ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                      ) : toast.tone === 'sky' ? (
                        <Info className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                      )}
                      <span className="whitespace-nowrap">{toast.text}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.main>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}

export default App
