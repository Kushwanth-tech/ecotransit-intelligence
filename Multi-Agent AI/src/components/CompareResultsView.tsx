import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  Clock,
  Info,
  ShieldCheck,
  Users,
  Zap,
  Scale,
} from 'lucide-react'
import {
  formatPercentDelta,
  runFairComparison,
  BASE_KWH_PER_KM,
  type ComparisonResult,
} from '../engine/comparisonEngine'
import { SCENARIO_PRESETS, type ScenarioId } from '../engine/multiAgentEngine'
import { MLValidationCard } from './MLValidationCard'

interface CompareResultsViewProps {
  scenarioId: ScenarioId
  tradeoff: number
  onChangeTradeoff: (val: number) => void
  onSelectScenario: (id: ScenarioId) => void
  focusMlNonce?: number
  onLogSimulationRun?: (result: ComparisonResult) => void
}

interface CustomTooltipProps {
  active?: boolean
  payload?: { name: string; value: number; color: string }[]
  label?: string
}

const LightChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="rounded-xl border border-[#0F172A]/12 bg-white/96 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
      <p className="font-mono-tech mb-1 text-[10px] font-semibold text-[#475569]">{label}</p>
      <div className="space-y-0.5">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#475569]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono-tech font-bold text-[#0F172A]">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export const CompareResultsView: React.FC<CompareResultsViewProps> = ({
  scenarioId,
  tradeoff,
  onChangeTradeoff,
  onSelectScenario,
  focusMlNonce = 0,
  onLogSimulationRun,
}) => {
  const [highlightMl, setHighlightMl] = useState(false)

  useEffect(() => {
    if (!focusMlNonce) return
    setHighlightMl(true)
    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById('ml-demand-validation')
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 180)
    const clearTimer = window.setTimeout(() => {
      setHighlightMl(false)
    }, 2400)
    return () => {
      window.clearTimeout(scrollTimer)
      window.clearTimeout(clearTimer)
    }
  }, [focusMlNonce])

  const result = useMemo(
    () => runFairComparison(scenarioId, tradeoff),
    [scenarioId, tradeoff],
  )

  // Debounced cloud sync to Firestore `simulation_runs` whenever scenario/slider settles
  useEffect(() => {
    if (!onLogSimulationRun) return
    const timer = window.setTimeout(() => {
      onLogSimulationRun(result)
    }, 900)
    return () => window.clearTimeout(timer)
  }, [result, onLogSimulationRun])

  const avgWaitDelta = formatPercentDelta(result.fixed.avgWaitMin, result.smart.avgWaitMin, true)
  const energyDelta = formatPercentDelta(result.fixed.energyKwh, result.smart.energyKwh, true)
  const servedDelta = formatPercentDelta(
    result.fixed.passengersServed,
    result.smart.passengersServed,
    false,
  )
  const violationDelta = formatPercentDelta(
    result.fixed.minServiceViolations,
    result.smart.minServiceViolations,
    true,
  )

  const barData = useMemo(
    () => [
      { metric: 'Avg Wait (m)', Fixed: result.fixed.avgWaitMin, Smart: result.smart.avgWaitMin },
      { metric: 'Max Wait (m)', Fixed: result.fixed.maxWaitMin, Smart: result.smart.maxWaitMin },
      { metric: 'Energy (kWh)', Fixed: result.fixed.energyKwh, Smart: result.smart.energyKwh },
      { metric: 'Distance (km)', Fixed: result.fixed.distanceKm, Smart: result.smart.distanceKm },
    ],
    [result],
  )

  const tableRows: {
    label: string
    fixed: string | number
    smart: string | number
    delta: { text: string; improved: boolean; neutral: boolean }
  }[] = [
    { label: 'Avg Waiting Time (min)', fixed: result.fixed.avgWaitMin, smart: result.smart.avgWaitMin, delta: avgWaitDelta },
    { label: 'Max Waiting Time (min)', fixed: result.fixed.maxWaitMin, smart: result.smart.maxWaitMin, delta: formatPercentDelta(result.fixed.maxWaitMin, result.smart.maxWaitMin, true) },
    { label: 'Passengers Served', fixed: result.fixed.passengersServed, smart: result.smart.passengersServed, delta: servedDelta },
    { label: 'Passengers Remaining in Queues', fixed: result.fixed.passengersRemaining, smart: result.smart.passengersRemaining, delta: formatPercentDelta(result.fixed.passengersRemaining, result.smart.passengersRemaining, true) },
    { label: 'Est. Energy Consumed (kWh)', fixed: result.fixed.energyKwh, smart: result.smart.energyKwh, delta: energyDelta },
    { label: 'Total Distance Travelled (km)', fixed: result.fixed.distanceKm, smart: result.smart.distanceKm, delta: formatPercentDelta(result.fixed.distanceKm, result.smart.distanceKm, true) },
    { label: 'Fleet Utilization (%)', fixed: `${result.fixed.fleetUtilizationPct}%`, smart: `${result.smart.fleetUtilizationPct}%`, delta: formatPercentDelta(result.fixed.fleetUtilizationPct, result.smart.fleetUtilizationPct, false) },
    { label: 'Forecast MAE (passengers)', fixed: result.fixed.forecastMae, smart: result.smart.forecastMae, delta: formatPercentDelta(result.fixed.forecastMae, result.smart.forecastMae, true) },
    { label: 'Min Service Violations', fixed: result.fixed.minServiceViolations, smart: result.smart.minServiceViolations, delta: violationDelta },
  ]

  const modeLabel =
    tradeoff < 30 ? 'Save Battery' : tradeoff > 70 ? 'Minimize Wait' : 'Balanced'
  const sliderGradient = `linear-gradient(90deg, #059669 0%, #0284C7 ${tradeoff}%, #CBD5E1 ${tradeoff}%, #CBD5E1 100%)`

  const roadmapSteps = [
    'Campus Pilot (IIT Madras)',
    'Tech Parks',
    'Airports',
    'Pilgrimage Fleets (Tirumala EV Inspiration)',
    'Mixed Diesel/Hybrid Cost Mode',
  ]

  const renderBadge = (d: { text: string; improved: boolean; neutral: boolean }) => {
    const cls = d.neutral
      ? 'border-[#0F172A]/12 bg-[#F1F5F9] text-[#475569]'
      : d.improved
        ? 'border-[#059669]/30 bg-[#059669]/12 text-[#047857]'
        : 'border-[#EA580C]/35 bg-[#EA580C]/12 text-[#C2410C]'
    return (
      <span
        className={`font-mono-tech inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}
      >
        {d.text}
      </span>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="h-full w-full overflow-y-auto bg-gradient-to-b from-[#DCEEFF] via-[#EBF4FB] to-[#F4F8FB] px-4 pt-24 pb-10 sm:px-6 lg:px-10"
    >
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Header & Live Fair-Test Controls */}
        <div className="glass-panel flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Scale className="h-4.5 w-4.5 text-[#059669]" />
              <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
                Fair Comparison: Fixed Loop vs Smart Multi-Agent
              </h1>
            </div>
            <div className="font-mono-tech mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#475569]">
              <span>Seed #{result.seed}</span>
              <span className="text-[#CBD5E1]">·</span>
              <span>{result.durationMin} simulated min</span>
              <span className="text-[#CBD5E1]">·</span>
              <span>{result.totalArrivals} identical arrivals</span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="font-semibold text-[#0284C7]">{result.scenarioName}</span>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              aria-label="Comparison scenario"
              value={scenarioId}
              onChange={(e) => onSelectScenario(e.target.value as ScenarioId)}
              className="h-9 cursor-pointer rounded-xl border border-[#0F172A]/12 bg-white px-3 text-xs font-semibold text-[#0F172A] focus:border-[#059669]/60 focus:outline-none"
            >
              {SCENARIO_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <div className="w-full min-w-[230px] rounded-xl border border-[#0F172A]/10 bg-[#F8FAFC] px-3 py-2 sm:w-[250px]">
              <div className="mb-1 flex items-center justify-between text-[10px]">
                <span className="font-medium text-[#475569]">Energy vs Wait</span>
                <span className="font-mono-tech font-semibold text-[#059669]">
                  {tradeoff} · {modeLabel}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={tradeoff}
                onChange={(e) => onChangeTradeoff(Number(e.target.value))}
                className="eco-slider"
                style={{ background: sliderGradient }}
              />
            </div>
          </div>
        </div>

        {/* 4 Animated Hero KPI Cards */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { title: 'Avg Waiting Time', value: `${result.smart.avgWaitMin}m`, sub: `Fixed: ${result.fixed.avgWaitMin}m`, badge: avgWaitDelta, icon: Clock, accent: '#059669' },
            { title: 'Served vs Remaining', value: `${result.smart.passengersServed}`, sub: `Queue left: ${result.smart.passengersRemaining} (Fixed left: ${result.fixed.passengersRemaining})`, badge: servedDelta, icon: Users, accent: '#0284C7' },
            { title: 'Est. Energy Consumed', value: `${result.smart.energyKwh} kWh`, sub: `Fixed: ${result.fixed.energyKwh} kWh`, badge: energyDelta, icon: Zap, accent: energyDelta.improved ? '#059669' : '#EA580C' },
            { title: 'Min Service Violations', value: `${result.smart.minServiceViolations}`, sub: `Fixed: ${result.fixed.minServiceViolations} (>25m unserved)`, badge: violationDelta, icon: ShieldCheck, accent: '#047857' },
          ].map((kpi, idx) => {
            const Icon = kpi.icon
            return (
              <motion.div
                key={kpi.title}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className="glass-panel rounded-2xl p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                    <Icon className="h-3.5 w-3.5" style={{ color: kpi.accent }} />
                    {kpi.title}
                  </span>
                  {renderBadge(kpi.badge)}
                </div>
                <p
                  className="font-display mt-2 text-3xl font-bold tracking-tight tabular-nums"
                  style={{ color: kpi.accent }}
                >
                  {kpi.value}
                </p>
                <p className="font-mono-tech mt-1 text-[11px] text-[#475569]">{kpi.sub}</p>
              </motion.div>
            )
          })}
        </div>

        {/* 2 Interactive Recharts Visualizations */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="glass-panel-solid rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  Total Passengers Waiting Over Time
                </h2>
                <p className="text-[11px] text-[#475569]">
                  Identical arrival stream across 60 simulated minutes
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[#C2410C]">
                  <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                  Fixed
                </span>
                <span className="inline-flex items-center gap-1 text-[#047857]">
                  <span className="h-2 w-2 rounded-full bg-[#059669]" />
                  Smart
                </span>
              </div>
            </div>
            <div className="h-[250px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.timeSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cmpSmartGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="cmpFixedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#EA580C" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#EA580C" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(15,23,42,0.09)" strokeDasharray="3 4" />
                  <XAxis dataKey="label" stroke="#475569" fontSize={11} tickLine={false} />
                  <YAxis stroke="#475569" fontSize={11} tickLine={false} />
                  <Tooltip content={<LightChartTooltip />} />
                  <Area type="monotone" dataKey="fixedWaiting" name="Fixed Loop" stroke="#EA580C" strokeWidth={2} fill="url(#cmpFixedGrad)" />
                  <Area type="monotone" dataKey="smartWaiting" name="Smart Multi-Agent" stroke="#059669" strokeWidth={2.4} fill="url(#cmpSmartGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel-solid rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  Key Trade-offs: Wait vs Energy vs Distance
                </h2>
                <p className="text-[11px] text-[#475569]">
                  Move the slider above to see honest energy trade-offs
                </p>
              </div>
            </div>
            <div className="h-[250px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }} barGap={6}>
                  <CartesianGrid stroke="rgba(15,23,42,0.09)" strokeDasharray="3 4" />
                  <XAxis dataKey="metric" stroke="#475569" fontSize={11} tickLine={false} />
                  <YAxis stroke="#475569" fontSize={11} tickLine={false} />
                  <Tooltip content={<LightChartTooltip />} cursor={{ fill: 'rgba(15,23,42,0.04)' }} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#0F172A' }} iconType="circle" />
                  <Bar dataKey="Fixed" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Smart" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* 9-Row Fair Comparison Table */}
        <div className="glass-panel-solid overflow-hidden rounded-2xl">
          <div className="border-b border-[#0F172A]/[0.08] px-5 py-3.5">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Detailed 9-Metric Benchmark (Reproducible Seed #{result.seed})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#0F172A]/[0.08] bg-[#F1F5F9] font-mono-tech text-[10px] tracking-wider text-[#475569] uppercase">
                  <th className="px-5 py-3">Metric</th>
                  <th className="px-5 py-3 text-right">Fixed Schedule</th>
                  <th className="px-5 py-3 text-right">Smart Multi-Agent</th>
                  <th className="px-5 py-3 text-right">% Improvement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F172A]/[0.06] text-xs">
                {tableRows.map((row) => (
                  <tr key={row.label} className="transition-colors hover:bg-[#0F172A]/[0.025]">
                    <td className="px-5 py-3 font-medium text-[#0F172A]">{row.label}</td>
                    <td className="font-mono-tech px-5 py-3 text-right text-[#475569] tabular-nums">{row.fixed}</td>
                    <td className="font-mono-tech px-5 py-3 text-right font-semibold text-[#0F172A] tabular-nums">{row.smart}</td>
                    <td className="px-5 py-3 text-right">{renderBadge(row.delta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Offline Kaggle ML Demand Model Validation Card */}
        <MLValidationCard highlighted={highlightMl} />

        {/* Transparent Formula Note */}
        <div className="flex items-start gap-2.5 rounded-xl border border-[#0284C7]/25 bg-[#F0F9FF] px-4 py-3 text-xs text-[#0C4A6E]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#0F172A]">Transparent Energy Formula:</strong>{' '}
            <span className="font-mono-tech text-[11px]">
              Est. Energy = distance (km) × kWh/km ({BASE_KWH_PER_KM}) × (1 + 0.008 × passenger load)
            </span>
            . All campus telemetry is simulated. Negative % indicates Smart consumed more energy to cut wait time.
          </p>
        </div>

        {/* Expansion Roadmap Footer Badge */}
        <div className="glass-panel flex flex-wrap items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center">
          <span className="font-mono-tech mr-1 text-[10px] font-semibold tracking-wider text-[#059669] uppercase">
            Roadmap:
          </span>
          {roadmapSteps.map((step, i) => (
            <React.Fragment key={step}>
              <span
                className={[
                  'rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                  i === 0
                    ? 'border-[#059669]/35 bg-[#059669]/12 text-[#047857]'
                    : 'border-[#0F172A]/10 bg-white text-[#475569]',
                ].join(' ')}
              >
                {step}
              </span>
              {i < roadmapSteps.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8]" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    </motion.div>
  )
}
