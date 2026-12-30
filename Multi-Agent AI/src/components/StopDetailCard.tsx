import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Clock,
  Minus,
  TrendingDown,
  TrendingUp,
  Users,
  X,
  Bus,
  MapPin,
  ArrowUpRight,
} from 'lucide-react'
import { getCrowdMeta, type StopData } from '../data/campusData'
import { TactileButton } from './TactileButton'

interface StopDetailCardProps {
  stop: StopData | null
  mostCrowdedStop: StopData
  leastCrowdedStop: StopData
  shiftForRightPanel: boolean
  onClose: () => void
  onFocusStop: (stop: StopData) => void
}

export const StopDetailCard: React.FC<StopDetailCardProps> = ({
  stop,
  mostCrowdedStop,
  leastCrowdedStop,
  shiftForRightPanel,
  onClose,
  onFocusStop,
}) => {
  return (
    <AnimatePresence>
      {stop && (
        <motion.aside
          key={stop.id}
          initial={{ opacity: 0, x: 30, scale: 0.97 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 30, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          className={[
            'glass-panel-solid pointer-events-auto fixed bottom-24 z-30 w-[calc(100%-2rem)] max-w-[332px] overflow-hidden rounded-2xl transition-all duration-300',
            shiftForRightPanel
              ? 'left-1/2 -translate-x-1/2 xl:right-[368px] xl:left-auto xl:translate-x-0'
              : 'right-4 sm:right-6',
          ].join(' ')}
        >
          {(() => {
            const meta = getCrowdMeta(stop.crowdLevel)
            const TrendIcon =
              stop.forecastTrend === 'rising'
                ? TrendingUp
                : stop.forecastTrend === 'easing'
                  ? TrendingDown
                  : Minus
            const trendColor =
              stop.forecastTrend === 'rising'
                ? '#C2410C'
                : stop.forecastTrend === 'easing'
                  ? '#047857'
                  : '#0369A1'
            const maxBar = Math.max(...stop.trendSeries, 60)

            return (
              <>
                {/* Colored top accent bar */}
                <div
                  className="h-1 w-full"
                  style={{
                    background: `linear-gradient(90deg, ${meta.color}, transparent)`,
                  }}
                />

                <div className="p-5">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: meta.badgeBg,
                          borderColor: meta.badgeBorder,
                          color: meta.textColor,
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.label}
                      </span>
                      <h2 className="font-display mt-2.5 text-xl leading-snug font-bold tracking-tight text-[#0F172A]">
                        {stop.name}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#475569]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                        <span className="truncate">{stop.subtitle}</span>
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      aria-label="Close stop details"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={onClose}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#0F172A]/10 bg-white/80 text-[#475569] transition-colors hover:text-[#0F172A]"
                    >
                      <X className="h-4 w-4" />
                    </motion.button>
                  </div>

                  {/* Primary Metric Row */}
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#0F172A]/[0.08] bg-[#F8FAFC] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569]">
                        <Users className="h-3.5 w-3.5" style={{ color: meta.color }} />
                        <span>Waiting Now</span>
                      </div>
                      <p
                        className="font-display mt-1 text-3xl font-bold tracking-tight tabular-nums"
                        style={{ color: meta.color }}
                      >
                        {stop.passengersWaiting}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#64748B]">passengers in queue</p>
                    </div>

                    <div className="rounded-xl border border-[#0F172A]/[0.08] bg-[#F8FAFC] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569]">
                        <Clock className="h-3.5 w-3.5 text-[#0284C7]" />
                        <span>Next Shuttle ETA</span>
                      </div>
                      <p className="font-display mt-1 text-3xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                        {stop.nextShuttleEtaMin}
                        <span className="ml-1 text-base font-medium text-[#475569]">min</span>
                      </p>
                      <p className="font-mono-tech mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-[#059669]">
                        <Bus className="h-3 w-3" />
                        {stop.nextShuttleId} approaching
                      </p>
                    </div>
                  </div>

                  {/* Forecasted Trend Section */}
                  <div className="mt-4 rounded-xl border border-[#0F172A]/[0.08] bg-[#F1F5F9]/85 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">Forecasted Trend</span>
                      <span
                        className="font-mono-tech inline-flex items-center gap-1 text-[11px] font-semibold"
                        style={{ color: trendColor }}
                      >
                        <TrendIcon className="h-3.5 w-3.5" />
                        {stop.forecastDelta}
                      </span>
                    </div>

                    <div className="mt-3 flex h-12 items-end gap-1.5">
                      {stop.trendSeries.map((val, idx) => {
                        const pct = Math.max(12, Math.round((val / maxBar) * 100))
                        const isNow = idx === 3
                        return (
                          <motion.div
                            key={idx}
                            initial={{ height: 0 }}
                            animate={{ height: `${pct}%` }}
                            transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                            className="relative flex-1 rounded-t-md"
                            style={{
                              backgroundColor: isNow ? meta.color : 'rgba(15,23,42,0.14)',
                            }}
                          />
                        )
                      })}
                    </div>
                    <div className="font-mono-tech mt-1.5 flex justify-between text-[9px] text-[#64748B]">
                      <span>-15m</span>
                      <span>-10m</span>
                      <span>-5m</span>
                      <span className="font-bold text-[#0F172A]">NOW</span>
                      <span>+5m</span>
                      <span>+15m</span>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
                      {stop.forecastSummary}
                    </p>
                  </div>

                  {/* Quick metadata */}
                  <div className="mt-3.5 flex items-center justify-between text-[11px] text-[#475569]">
                    <span>
                      Peak: <span className="font-mono-tech font-medium text-[#0F172A]">{stop.peakWindow}</span>
                    </span>
                    <span>
                      Avg dwell:{' '}
                      <span className="font-mono-tech font-medium text-[#0F172A]">{stop.avgDwellSec}s</span>
                    </span>
                  </div>

                  {/* Quick Jump Footer */}
                  <div className="mt-4 flex gap-2 border-t border-[#0F172A]/[0.08] pt-3.5">
                    {stop.id !== mostCrowdedStop.id ? (
                      <TactileButton
                        variant="coral"
                        size="sm"
                        className="flex-1"
                        onClick={() => onFocusStop(mostCrowdedStop)}
                      >
                        <span>View Peak Stop</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </TactileButton>
                    ) : (
                      <TactileButton
                        variant="glass"
                        size="sm"
                        className="flex-1 border-[#059669]/35 text-[#047857]"
                        onClick={() => onFocusStop(leastCrowdedStop)}
                      >
                        <span>View Quietest Stop</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </TactileButton>
                    )}
                  </div>
                </div>
              </>
            )
          })()}
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
