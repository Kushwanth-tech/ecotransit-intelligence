import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BatteryWarning,
  ChevronDown,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  X,
  Check,
  Zap,
  Clock,
} from 'lucide-react'
import {
  SCENARIO_PRESETS,
  type ScenarioId,
} from '../engine/multiAgentEngine'
import { TactileButton } from './TactileButton'

interface LeftControlDrawerProps {
  open: boolean
  onToggleOpen: () => void
  scenarioId: ScenarioId
  onSelectScenario: (id: ScenarioId) => void
  tradeoff: number
  onChangeTradeoff: (val: number) => void
  estimatedKwh: number
  avgWaitMin: number
  modeLabel: string
  isPlaying: boolean
  onTogglePlay: () => void
  onReset: () => void
  onTriggerSurge: () => void
  onDrainBus2: () => void
  bus2Battery: number
}

export const LeftControlDrawer: React.FC<LeftControlDrawerProps> = ({
  open,
  onToggleOpen,
  scenarioId,
  onSelectScenario,
  tradeoff,
  onChangeTradeoff,
  estimatedKwh,
  avgWaitMin,
  modeLabel,
  isPlaying,
  onTogglePlay,
  onReset,
  onTriggerSurge,
  onDrainBus2,
  bus2Battery,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const activeScenario =
    SCENARIO_PRESETS.find((s) => s.id === scenarioId) ?? SCENARIO_PRESETS[0]

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [])

  const sliderGradient = `linear-gradient(90deg, #059669 0%, #0284C7 ${tradeoff}%, #CBD5E1 ${tradeoff}%, #CBD5E1 100%)`

  return (
    <div className="pointer-events-none fixed top-20 left-4 z-20 sm:left-5">
      <AnimatePresence mode="wait">
        {!open ? (
          <motion.div
            key="left-pill"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto"
          >
            <TactileButton
              variant="glass"
              size="md"
              onClick={onToggleOpen}
              className="glass-panel h-10 rounded-xl px-3.5 text-xs"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#059669]" />
              <span>Controls</span>
            </TactileButton>
          </motion.div>
        ) : (
          <motion.aside
            key="left-drawer"
            initial={{ opacity: 0, x: -28, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -28, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="glass-panel-solid pointer-events-auto flex max-h-[calc(100vh-11rem)] w-[282px] flex-col overflow-hidden rounded-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#0F172A]/[0.08] px-4 py-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#059669]" />
                <span className="font-display text-sm font-bold tracking-tight text-[#0F172A]">
                  Simulation Controls
                </span>
              </div>
              <motion.button
                type="button"
                aria-label="Collapse controls drawer"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={onToggleOpen}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#0F172A]/10 bg-white/70 text-[#475569] hover:text-[#0F172A]"
              >
                <X className="h-3.5 w-3.5" />
              </motion.button>
            </div>

            <div className="space-y-4 overflow-y-auto p-4">
              {/* Scenario Selector */}
              <div ref={dropdownRef} className="relative">
                <label className="mb-1.5 block text-[11px] font-semibold tracking-wide text-[#475569] uppercase">
                  Scenario Preset
                </label>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#0F172A]/12 bg-white px-3 py-2.5 text-left transition-colors hover:border-[#059669]/45"
                >
                  <span className="truncate text-xs font-semibold text-[#0F172A]">
                    {activeScenario.name}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#475569] transition-transform ${
                      dropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <p className="mt-1.5 text-[11px] leading-snug text-[#475569]">
                  {activeScenario.shortDescription}
                </p>

                <AnimatePresence>
                  {dropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 left-0 z-40 mt-1.5 space-y-0.5 rounded-xl border border-[#0F172A]/12 bg-white p-1.5 shadow-[0_18px_36px_-10px_rgba(15,23,42,0.2)]"
                    >
                      {SCENARIO_PRESETS.map((preset) => {
                        const selected = preset.id === scenarioId
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              onSelectScenario(preset.id)
                              setDropdownOpen(false)
                            }}
                            className={[
                              'flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                              selected
                                ? 'bg-[#059669]/12 text-[#065F46]'
                                : 'text-[#0F172A] hover:bg-[#0F172A]/[0.05]',
                            ].join(' ')}
                          >
                            <span className="text-[11px] font-medium leading-tight">
                              {preset.name}
                            </span>
                            {selected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />}
                          </button>
                        )
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Energy vs Wait Time Slider */}
              <div className="rounded-xl border border-[#0F172A]/[0.08] bg-[#F1F5F9]/85 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#0F172A]">
                    Energy vs Wait Time
                  </span>
                  <span className="font-mono-tech rounded-full border border-[#059669]/30 bg-[#059669]/12 px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                    {modeLabel}
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={tradeoff}
                  aria-label="Energy vs Wait Time trade-off"
                  onChange={(e) => onChangeTradeoff(Number(e.target.value))}
                  className="eco-slider"
                  style={{ background: sliderGradient }}
                />

                <div className="font-mono-tech mt-1.5 flex justify-between text-[9px] font-medium text-[#475569]">
                  <span>0 · Save Energy</span>
                  <span>50</span>
                  <span>100 · Fast Wait</span>
                </div>

                {/* Live Impact Strip */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#0F172A]/[0.08] bg-white px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-[#475569]">
                      <Zap className="h-3 w-3 text-[#059669]" />
                      <span>Est. Energy</span>
                    </div>
                    <p className="font-mono-tech mt-0.5 text-sm font-bold text-[#059669] tabular-nums">
                      {estimatedKwh} <span className="text-[10px] font-normal text-[#475569]">kWh</span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#0F172A]/[0.08] bg-white px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-[#475569]">
                      <Clock className="h-3 w-3 text-[#0284C7]" />
                      <span>Avg Wait</span>
                    </div>
                    <p className="font-mono-tech mt-0.5 text-sm font-bold text-[#0F172A] tabular-nums">
                      {avgWaitMin} <span className="text-[10px] font-normal text-[#475569]">min</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Stress-Test Action Buttons */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold tracking-wide text-[#475569] uppercase">
                  Live Stress Tests
                </p>

                <TactileButton
                  variant="coral"
                  size="sm"
                  onClick={onTriggerSurge}
                  className="h-9.5 w-full justify-between px-3 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Flame className="h-3.5 w-3.5 animate-pulse-soft text-[#EA580C]" />
                    <span>Trigger Sudden Surge</span>
                  </span>
                  <span className="font-mono-tech rounded bg-[#EA580C]/16 px-1.5 py-0.5 text-[10px] font-bold text-[#C2410C]">
                    +45
                  </span>
                </TactileButton>

                <TactileButton
                  variant="glass"
                  size="sm"
                  onClick={onDrainBus2}
                  className={[
                    'h-9.5 w-full justify-between px-3 text-xs',
                    bus2Battery <= 25
                      ? 'border-[#EA580C]/55 bg-[#EA580C]/12 text-[#C2410C]'
                      : 'border-[#D97706]/35 bg-[#FEF3C7]/85 text-[#92400E] hover:bg-[#FDE68A]/75 hover:border-[#D97706]/55',
                  ].join(' ')}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BatteryWarning className="h-3.5 w-3.5" />
                    <span>Drain BUS-2 Battery</span>
                  </span>
                  <span className="font-mono-tech rounded bg-black/[0.08] px-1.5 py-0.5 text-[10px] font-bold">
                    22%
                  </span>
                </TactileButton>
              </div>

              {/* Playback Controls */}
              <div className="flex gap-2 border-t border-[#0F172A]/[0.08] pt-3">
                <TactileButton
                  variant={isPlaying ? 'sky' : 'primary'}
                  size="sm"
                  onClick={onTogglePlay}
                  className="h-9 flex-1 text-xs"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause Sim</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Play Live</span>
                    </>
                  )}
                </TactileButton>

                <TactileButton
                  variant="glass"
                  size="sm"
                  onClick={onReset}
                  title="Reset simulation"
                  className="h-9 px-3 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </TactileButton>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  )
}
