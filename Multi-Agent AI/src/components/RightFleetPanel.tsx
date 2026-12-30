import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  Bot,
  Bus,
  Check,
  GitBranch,
  LineChart,
  ShieldAlert,
  ShieldCheck,
  X,
  ArrowRight,
  Clock,
} from 'lucide-react'
import type { StopData } from '../data/campusData'
import { ROUTE_DEFINITIONS } from '../data/campusNetwork'
import {
  BATTERY_WARNING_THRESHOLD,
  QUIET_SERVICE_LIMIT_MIN,
  type AgentStatus,
  type DispatchRecommendation,
  type KaggleCsvPreview,
  type LiveShuttleState,
} from '../engine/multiAgentEngine'
import { TactileButton } from './TactileButton'
import { DemandForecastPanel } from './DemandForecastPanel'

interface RightFleetPanelProps {
  open: boolean
  onToggleOpen: () => void
  shuttles: LiveShuttleState[]
  stops: StopData[]
  activeStop: StopData
  onSelectStop: (stop: StopData) => void
  recommendations: DispatchRecommendation[]
  onAcceptRecommendation: (rec: DispatchRecommendation) => void
  onRerouteRecommendation: (rec: DispatchRecommendation) => void
  kaggleData: KaggleCsvPreview | null
  onKaggleLoaded: (data: KaggleCsvPreview | null) => void
  onOpenMlValidation?: () => void
}

function getStatusStyle(status: AgentStatus) {
  switch (status) {
    case 'LOW BATTERY BLOCKED':
      return 'border-[#EA580C]/40 bg-[#EA580C]/12 text-[#C2410C]'
    case 'REROUTING':
      return 'border-[#0284C7]/40 bg-[#0284C7]/12 text-[#0369A1]'
    case 'IDLE':
      return 'border-[#0F172A]/15 bg-[#F1F5F9] text-[#475569]'
    case 'EN ROUTE':
    default:
      return 'border-[#059669]/35 bg-[#059669]/12 text-[#047857]'
  }
}

export const RightFleetPanel: React.FC<RightFleetPanelProps> = ({
  open,
  onToggleOpen,
  shuttles,
  stops,
  activeStop,
  onSelectStop,
  recommendations,
  onAcceptRecommendation,
  onRerouteRecommendation,
  kaggleData,
  onKaggleLoaded,
  onOpenMlValidation,
}) => {
  const [activeTab, setActiveTab] = useState<'fleet' | 'forecast'>('fleet')

  const getStopName = (id: string) =>
    stops.find((s) => s.id === id)?.shortName ?? 'Campus Loop'

  const lowBatteryBus = shuttles.find(
    (s) => s.batteryPct <= BATTERY_WARNING_THRESHOLD,
  )
  const quietOverdueStop = stops.find(
    (s) => s.minutesSinceLastService >= QUIET_SERVICE_LIMIT_MIN,
  )

  return (
    <div className="pointer-events-none fixed top-20 right-4 z-20 sm:right-5">
      <AnimatePresence mode="wait">
        {!open ? (
          <motion.div
            key="right-pill"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto"
          >
            <TactileButton
              variant="glass"
              size="md"
              onClick={onToggleOpen}
              className="glass-panel h-10 rounded-xl px-3.5 text-xs"
            >
              <Bot className="h-3.5 w-3.5 text-[#059669]" />
              <span>Fleet &amp; AI</span>
              {(lowBatteryBus || quietOverdueStop) && (
                <span className="h-2 w-2 rounded-full bg-[#EA580C] animate-pulse-soft" />
              )}
            </TactileButton>
          </motion.div>
        ) : (
          <motion.aside
            key="right-drawer"
            initial={{ opacity: 0, x: 28, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 28, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="glass-panel-solid pointer-events-auto flex max-h-[calc(100vh-11rem)] w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl"
          >
            {/* Header + Segmented Tabs */}
            <div className="border-b border-[#0F172A]/[0.08] px-3.5 pt-3 pb-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-[#059669]" />
                  <span className="font-display text-sm font-bold tracking-tight text-[#0F172A]">
                    Multi-Agent Coordinator
                  </span>
                </div>
                <motion.button
                  type="button"
                  aria-label="Collapse fleet panel"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={onToggleOpen}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#0F172A]/10 bg-white/75 text-[#475569] hover:text-[#0F172A]"
                >
                  <X className="h-3.5 w-3.5" />
                </motion.button>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl border border-[#0F172A]/[0.08] bg-[#F1F5F9] p-1">
                {[
                  { id: 'fleet' as const, label: 'Fleet & AI', Icon: Bus },
                  { id: 'forecast' as const, label: 'Forecast', Icon: LineChart },
                ].map(({ id, label, Icon }) => {
                  const active = activeTab === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={[
                        'relative flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold transition-colors',
                        active ? 'text-white' : 'text-[#475569] hover:text-[#0F172A]',
                      ].join(' ')}
                    >
                      {active && (
                        <motion.span
                          layoutId="rightPanelTab"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-[#059669]"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Panel Body */}
            <div className="overflow-y-auto p-3.5">
              <AnimatePresence mode="wait">
                {activeTab === 'fleet' ? (
                  <motion.div
                    key="tab-fleet"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3"
                  >
                    {/* Safety & Quiet Stop Warning Banners */}
                    {lowBatteryBus && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#EA580C]/40 bg-[#FFF7ED] px-3 py-2 text-[11px] leading-snug text-[#9A3412]">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                        <span>
                          <strong>{lowBatteryBus.id} Low Battery Lock:</strong> SOC at{' '}
                          <span className="font-mono-tech font-bold">
                            {Math.round(lowBatteryBus.batteryPct)}%
                          </span>
                          . Long-route dispatch blocked to protect 20% safety reserve.
                        </span>
                      </div>
                    )}

                    {quietOverdueStop && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#D97706]/35 bg-[#FFFBEB] px-3 py-2 text-[11px] leading-snug text-[#92400E]">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                        <span>
                          <strong>Quiet Stop SLA Warning:</strong>{' '}
                          {quietOverdueStop.shortName} unserved for{' '}
                          <span className="font-mono-tech font-bold">
                            {quietOverdueStop.minutesSinceLastService}m
                          </span>{' '}
                          (max {QUIET_SERVICE_LIMIT_MIN}m).
                        </span>
                      </div>
                    )}

                    {/* 3 Electric Shuttle Agents */}
                    <div className="space-y-2">
                      {shuttles.map((bus) => {
                        const isLow = bus.batteryPct <= BATTERY_WARNING_THRESHOLD
                        const battColor = isLow
                          ? '#EA580C'
                          : bus.batteryPct < 55
                            ? '#0284C7'
                            : '#059669'
                        const battPct = Math.max(0, Math.min(100, Math.round(bus.batteryPct)))

                        return (
                          <div
                            key={bus.id}
                            className={[
                              'rounded-xl border p-2.5 transition-colors',
                              isLow
                                ? 'border-[#EA580C]/40 bg-[#FFF7ED]'
                                : 'border-[#0F172A]/[0.08] bg-[#F8FAFC]',
                            ].join(' ')}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-display text-xs font-bold text-[#0F172A]">
                                  {bus.id}
                                </span>
                                {bus.activeRouteId && (
                                  <span
                                    className="rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-white"
                                    style={{ backgroundColor: ROUTE_DEFINITIONS[bus.activeRouteId].color }}
                                  >
                                    {bus.activeRouteId}
                                  </span>
                                )}
                                <span
                                  className={`rounded-full border px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold ${getStatusStyle(
                                    bus.status,
                                  )}`}
                                >
                                  {bus.status}
                                </span>
                              </div>
                              <span className="font-mono-tech text-[10px] font-medium text-[#475569]">
                                {bus.occupancy}/{bus.capacity}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#475569]">
                              {bus.isDwelling || bus.currentStopId === bus.destinationStopId ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#059669]/30 bg-[#059669]/10 px-2 py-0.5 font-mono-tech text-[9px] font-bold tracking-wide text-[#047857] uppercase">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#059669] animate-pulse-soft" />
                                  Boarding at {getStopName(bus.currentStopId)}
                                </span>
                              ) : (
                                <>
                                  <span className="truncate font-medium text-[#0F172A]">
                                    {getStopName(bus.currentStopId)}
                                  </span>
                                  <ArrowRight className="h-3 w-3 shrink-0 text-[#94A3B8]" />
                                  <span
                                    className={`truncate font-semibold ${
                                      bus.isPriorityDispatch ? 'text-[#059669]' : 'text-[#475569]'
                                    }`}
                                  >
                                    {getStopName(bus.destinationStopId)}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="mt-2 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#CBD5E1]">
                                <motion.div
                                  initial={false}
                                  animate={{ width: `${battPct}%` }}
                                  transition={{ duration: 0.45, ease: 'easeOut' }}
                                  className="h-full rounded-full"
                                  style={{ backgroundColor: battColor }}
                                />
                              </div>
                              <span
                                className="font-mono-tech w-9 text-right text-[10px] font-bold tabular-nums"
                                style={{ color: battColor }}
                              >
                                {battPct}%
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {/* Coordinator Recommendations */}
                    <div className="space-y-2 border-t border-[#0F172A]/[0.08] pt-3">
                      <p className="text-[10px] font-semibold tracking-wider text-[#475569] uppercase">
                        Coordinator Recommendations
                      </p>

                      {recommendations.map((rec) => (
                        <motion.div
                          key={rec.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={[
                            'rounded-xl border p-2.5',
                            rec.batteryFeasible
                              ? 'border-[#0F172A]/[0.09] bg-white'
                              : 'border-[#EA580C]/35 bg-[#FFF7ED]',
                          ].join(' ')}
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span
                              className={[
                                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-tech text-[9px] font-semibold',
                                rec.batteryFeasible
                                  ? 'bg-[#059669]/12 text-[#047857]'
                                  : 'bg-[#EA580C]/14 text-[#C2410C]',
                              ].join(' ')}
                            >
                              {rec.batteryFeasible ? (
                                <ShieldCheck className="h-3 w-3" />
                              ) : (
                                <ShieldAlert className="h-3 w-3" />
                              )}
                              {rec.batteryFeasible
                                ? 'Safe >= 20%'
                                : 'Blocked — Reserve Protected'}
                            </span>
                            {rec.accepted && (
                              <span className="font-mono-tech text-[9px] font-bold text-[#059669]">
                                ACTIVE
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] leading-relaxed text-[#475569]">
                            {rec.reason}
                          </p>

                          {rec.batteryFeasible && (
                            <div className="mt-2.5 flex gap-2">
                              <TactileButton
                                variant={rec.accepted ? 'glass' : 'primary'}
                                size="sm"
                                onClick={() => onAcceptRecommendation(rec)}
                                className="h-7.5 flex-1 rounded-lg px-2.5 text-[11px]"
                              >
                                <Check className="h-3 w-3" />
                                <span>{rec.accepted ? 'Dispatched' : 'Accept'}</span>
                              </TactileButton>
                              <TactileButton
                                variant="sky"
                                size="sm"
                                onClick={() => onRerouteRecommendation(rec)}
                                className="h-7.5 flex-1 rounded-lg px-2.5 text-[11px]"
                              >
                                <GitBranch className="h-3 w-3" />
                                <span>Reroute</span>
                              </TactileButton>
                            </div>
                          )}
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="tab-forecast"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    <DemandForecastPanel
                      stops={stops}
                      activeStop={activeStop}
                      onSelectStop={onSelectStop}
                      kaggleData={kaggleData}
                      onKaggleLoaded={onKaggleLoaded}
                      onOpenMlValidation={onOpenMlValidation}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  )
}
