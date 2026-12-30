import { LAYOUT_STOPS, type RouteId } from './campusLayout'

export type CampusId = 'iitm' | 'iith' | 'tirumala'

export interface CampusOption {
  id: CampusId
  name: string
  statusLabel: string
  active: boolean
  region: string
  fleetSummary: string
}

export type CrowdLevel = 'high' | 'moderate' | 'low'

export interface StopData {
  id: string
  name: string
  shortName: string
  subtitle: string
  landmarkNote: string
  /** Bus stop position ON the straight road centerline */
  position: [number, number, number]
  /** Shelter position STRICTLY OFF the road centerline (+-3.2 sidewalk offset) */
  barPosition: [number, number, number]
  /** Facing vector from shelter toward the asphalt road */
  faceDir: [number, number]
  /** Vector along sidewalk parallel to road */
  alongDir: [number, number]
  routeId: RouteId
  loopT: number
  passengersWaiting: number
  crowdLevel: CrowdLevel
  nextShuttleEtaMin: number
  nextShuttleId: string
  forecastTrend: 'rising' | 'steady' | 'easing'
  forecastDelta: string
  forecastSummary: string
  trendSeries: number[]
  peakWindow: string
  avgDwellSec: number
  cameraOffset: [number, number, number]
  minutesSinceLastService: number
  pinHeightOffset?: number
}

export interface ShuttleData {
  id: string
  label: string
  batteryPct: number
  rangeKm: number
  occupancy: number
  capacity: number
  initialT: number
  speed: number
  status: string
}

export interface PilotCredentials {
  email: string
  password: string
  name: string
  role: string
  shift: string
}

export const DEMO_PILOT: PilotCredentials = {
  email: 'pilot.iitm@ecotransit.ai',
  password: 'demo1234',
  name: 'Arjun Nair',
  role: 'Campus Fleet Pilot',
  shift: 'Morning Peak · 08:15 IST',
}

export const CAMPUS_OPTIONS: CampusOption[] = [
  {
    id: 'iitm',
    name: 'IIT Madras',
    statusLabel: 'Active Pilot',
    active: true,
    region: 'Chennai, TN',
    fleetSummary: '3 EV Shuttles · 5 Grid Routes · 8 Stops',
  },
  {
    id: 'iith',
    name: 'IIT Hyderabad',
    statusLabel: 'Coming Soon',
    active: false,
    region: 'Sangareddy, TS',
    fleetSummary: 'Pilot Onboarding Q3',
  },
  {
    id: 'tirumala',
    name: 'Tirumala Electric Fleet',
    statusLabel: 'Future',
    active: false,
    region: 'Tirupati, AP',
    fleetSummary: 'Corridor Feasibility Stage',
  },
]

export const PALETTE = {
  bg: '#EAF2F8',
  card: '#FFFFFF',
  mint: '#059669',
  coral: '#EA580C',
  sky: '#0284C7',
  sage: '#047857',
  violet: '#7C3AED',
  amber: '#D97706',
  text: '#0F172A',
  muted: '#475569',
} as const

export function getCrowdLevelFromCount(count: number): CrowdLevel {
  if (count >= 40) return 'high'
  if (count >= 14) return 'moderate'
  return 'low'
}

export function getCrowdMeta(level: CrowdLevel) {
  switch (level) {
    case 'high':
      return {
        label: 'High Crowd',
        shortLabel: 'Most Crowded',
        color: PALETTE.coral,
        badgeBg: 'rgba(234, 88, 12, 0.12)',
        badgeBorder: 'rgba(234, 88, 12, 0.32)',
        textColor: '#C2410C',
      }
    case 'moderate':
      return {
        label: 'Moderate',
        shortLabel: 'Steady Flow',
        color: PALETTE.sky,
        badgeBg: 'rgba(2, 132, 199, 0.11)',
        badgeBorder: 'rgba(2, 132, 199, 0.30)',
        textColor: '#0369A1',
      }
    case 'low':
      return {
        label: 'Quiet Stop',
        shortLabel: 'Least Crowded',
        color: PALETTE.mint,
        badgeBg: 'rgba(5, 150, 105, 0.11)',
        badgeBorder: 'rgba(5, 150, 105, 0.30)',
        textColor: '#047857',
      }
  }
}

/** Legacy compact loop points retained solely for miniature LoginPreviewScene */
export const ROUTE_LOOP_POINTS: [number, number, number][] = [
  [-12, 0, -10],
  [12, 0, -10],
  [12, 0, 10],
  [-12, 0, 10],
]

const STOP_META: Record<
  string,
  Pick<
    StopData,
    | 'passengersWaiting'
    | 'nextShuttleEtaMin'
    | 'nextShuttleId'
    | 'forecastTrend'
    | 'forecastDelta'
    | 'forecastSummary'
    | 'trendSeries'
    | 'peakWindow'
    | 'avgDwellSec'
    | 'minutesSinceLastService'
    | 'loopT'
  >
> = {
  'main-gate': {
    passengersWaiting: 32, nextShuttleEtaMin: 2, nextShuttleId: 'BUS-1',
    forecastTrend: 'steady', forecastDelta: '+4% in 15m',
    forecastSummary: 'Steady inbound flow entering South Loop from Main Gate arch.',
    trendSeries: [24, 27, 30, 32, 34, 31], peakWindow: '08:30 – 09:15 IST', avgDwellSec: 36, minutesSinceLastService: 6, loopT: 0.0,
  },
  'gajendra-circle': {
    passengersWaiting: 21, nextShuttleEtaMin: 1, nextShuttleId: 'BUS-2',
    forecastTrend: 'rising', forecastDelta: '+11% in 15m',
    forecastSummary: 'Transfer hub linking Routes A, B, C, and Express Avenue D.',
    trendSeries: [15, 17, 19, 21, 24, 23], peakWindow: '08:40 – 09:30 IST', avgDwellSec: 42, minutesSinceLastService: 4, loopT: 0.14,
  },
  'academic-zone': {
    passengersWaiting: 14, nextShuttleEtaMin: 3, nextShuttleId: 'BUS-2',
    forecastTrend: 'easing', forecastDelta: '-9% in 15m',
    forecastSummary: 'Heavy alighting; Route D Express directly links East Research Park.',
    trendSeries: [22, 19, 16, 14, 12, 13], peakWindow: '09:00 – 09:30 IST', avgDwellSec: 32, minutesSinceLastService: 9, loopT: 0.28,
  },
  'central-library': {
    passengersWaiting: 4, nextShuttleEtaMin: 5, nextShuttleId: 'BUS-2',
    forecastTrend: 'easing', forecastDelta: '-14% in 15m',
    forecastSummary: 'Calm quiet demand monitored for 25-min fairness SLA.',
    trendSeries: [9, 8, 6, 4, 4, 5], peakWindow: '17:00 – 19:00 IST', avgDwellSec: 20, minutesSinceLastService: 22, loopT: 0.42,
  },
  'hostel-zone': {
    passengersWaiting: 64, nextShuttleEtaMin: 2, nextShuttleId: 'BUS-1',
    forecastTrend: 'rising', forecastDelta: '+24% in 15m',
    forecastSummary: 'Peak morning class rush building along North Loop Street.',
    trendSeries: [38, 46, 55, 64, 69, 62], peakWindow: '08:05 – 08:55 IST', avgDwellSec: 58, minutesSinceLastService: 11, loopT: 0.56,
  },
  'himalaya-mess': {
    passengersWaiting: 18, nextShuttleEtaMin: 4, nextShuttleId: 'BUS-3',
    forecastTrend: 'steady', forecastDelta: '+3% in 15m',
    forecastSummary: 'Balanced post-breakfast outflow along East Perimeter Street.',
    trendSeries: [21, 20, 19, 18, 17, 16], peakWindow: '07:45 – 08:45 IST', avgDwellSec: 34, minutesSinceLastService: 8, loopT: 0.7,
  },
  'research-park': {
    passengersWaiting: 12, nextShuttleEtaMin: 3, nextShuttleId: 'BUS-3',
    forecastTrend: 'steady', forecastDelta: '+5% in 15m',
    forecastSummary: 'Steady scholar & tech park flow served by Express D & Route E.',
    trendSeries: [9, 10, 11, 12, 13, 12], peakWindow: '09:15 – 10:00 IST', avgDwellSec: 26, minutesSinceLastService: 10, loopT: 0.84,
  },
  'sports-complex': {
    passengersWaiting: 9, nextShuttleEtaMin: 6, nextShuttleId: 'BUS-3',
    forecastTrend: 'easing', forecastDelta: '-6% in 15m',
    forecastSummary: 'Light morning queue on South Loop south of the quiet SW Pond.',
    trendSeries: [13, 12, 10, 9, 8, 9], peakWindow: '17:30 – 19:30 IST', avgDwellSec: 22, minutesSinceLastService: 14, loopT: 0.94,
  },
}

/** Derived 100% from single-source-of-truth LAYOUT_STOPS */
export const CAMPUS_STOPS: StopData[] = LAYOUT_STOPS.map((spec) => {
  const m = STOP_META[spec.id]
  return {
    id: spec.id,
    name: spec.name,
    shortName: spec.shortName,
    subtitle: spec.subtitle,
    landmarkNote: spec.landmarkNote,
    position: [spec.busX, 0, spec.busZ],
    barPosition: [spec.shelterX, 0, spec.shelterZ],
    faceDir: [spec.faceX, spec.faceZ],
    alongDir: [spec.alongX, spec.alongZ],
    routeId: spec.routeId,
    loopT: m.loopT,
    passengersWaiting: m.passengersWaiting,
    crowdLevel: getCrowdLevelFromCount(m.passengersWaiting),
    nextShuttleEtaMin: m.nextShuttleEtaMin,
    nextShuttleId: m.nextShuttleId,
    forecastTrend: m.forecastTrend,
    forecastDelta: m.forecastDelta,
    forecastSummary: m.forecastSummary,
    trendSeries: m.trendSeries,
    peakWindow: m.peakWindow,
    avgDwellSec: m.avgDwellSec,
    cameraOffset: [spec.faceX * -12 + 8, 12, spec.faceZ * -12 + 12],
    minutesSinceLastService: m.minutesSinceLastService,
    pinHeightOffset: spec.pinHeightOffset,
  }
})

export const SHUTTLES: ShuttleData[] = [
  { id: 'BUS-1', label: 'BUS-1', batteryPct: 78, rangeKm: 58, occupancy: 14, capacity: 30, initialT: 0.1, speed: 0.022, status: 'Main Gate Ave A' },
  { id: 'BUS-2', label: 'BUS-2', batteryPct: 86, rangeKm: 66, occupancy: 12, capacity: 30, initialT: 0.3, speed: 0.024, status: 'Express Ave D' },
  { id: 'BUS-3', label: 'BUS-3', batteryPct: 64, rangeKm: 47, occupancy: 19, capacity: 30, initialT: 0.6, speed: 0.02, status: 'Perimeter E' },
]

export const MOST_CROWDED_STOP = CAMPUS_STOPS.reduce((max, stop) =>
  stop.passengersWaiting > max.passengersWaiting ? stop : max,
)

export const LEAST_CROWDED_STOP = CAMPUS_STOPS.reduce((min, stop) =>
  stop.passengersWaiting < min.passengersWaiting ? stop : min,
)

export const TOTAL_WAITING = CAMPUS_STOPS.reduce((sum, stop) => sum + stop.passengersWaiting, 0)
