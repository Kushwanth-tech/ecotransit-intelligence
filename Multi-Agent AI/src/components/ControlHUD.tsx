import React from 'react'
import { motion } from 'framer-motion'
import {
  Flame,
  Leaf,
  LogOut,
  RotateCcw,
  Zap,
  Sparkles,
  Map as MapIcon,
  Scale,
  ClipboardList,
  Cloud,
  CloudOff,
} from 'lucide-react'
import { type StopData } from '../data/campusData'
import { ROUTE_LIST, type RouteId } from '../data/campusNetwork'
import { TactileButton } from './TactileButton'

export type AppView = 'map' | 'compare' | 'log'

interface ControlHUDProps {
  campusName: string
  pilotEmail: string
  activeView: AppView
  onChangeView: (view: AppView) => void
  totalWaiting: number
  mostCrowdedStop: StopData
  leastCrowdedStop: StopData
  isPlaying: boolean
  selectedStopId: string | null
  logCount: number
  demoHelperOpen: boolean
  cloudConnected?: boolean
  graphicsQuality: 'balanced' | 'high'
  onToggleGraphicsQuality: () => void
  highlightedRouteId: RouteId | null
  onToggleHighlightRoute: (routeId: RouteId) => void
  onToggleDemoHelper: () => void
  onHighlightMost: () => void
  onHighlightLeast: () => void
  onResetView: () => void
  onLogout: () => void
}

const VIEW_TABS: { id: AppView; label: string; Icon: React.ElementType }[] = [
  { id: 'map', label: '3D Live Map', Icon: MapIcon },
  { id: 'compare', label: 'Compare Results', Icon: Scale },
  { id: 'log', label: 'Operator Log', Icon: ClipboardList },
]

export const ControlHUD: React.FC<ControlHUDProps> = ({
  campusName,
  pilotEmail: _pilotEmail,
  activeView,
  onChangeView,
  totalWaiting,
  mostCrowdedStop,
  leastCrowdedStop,
  isPlaying,
  selectedStopId,
  logCount,
  demoHelperOpen,
  cloudConnected = false,
  graphicsQuality,
  onToggleGraphicsQuality,
  highlightedRouteId,
  onToggleHighlightRoute,
  onToggleDemoHelper,
  onHighlightMost,
  onHighlightLeast,
  onResetView,
  onLogout,
}) => {
  void _pilotEmail

  return (
    <>
      {/* TOP FLOATING BAR */}
      <motion.header
        initial={{ opacity: 0, y: -18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-3.5 sm:px-5"
      >
        {/* Left: Brand & Active Campus */}
        <div className="glass-panel pointer-events-auto flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-1.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#059669]/30 bg-[#059669]/12">
            <Zap className="h-4 w-4 text-[#059669]" strokeWidth={2.2} />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-bold tracking-tight text-[#0F172A]">
                {campusName}
              </span>
              <span className="hidden h-1.5 w-1.5 rounded-full bg-[#059669] animate-pulse-soft sm:inline-block" />
            </div>
            <p className="font-mono-tech hidden text-[10px] text-[#475569] sm:block">
              {totalWaiting} waiting ·{' '}
              <span className={isPlaying ? 'font-semibold text-[#059669]' : 'font-semibold text-[#D97706]'}>
                {isPlaying ? 'LIVE' : 'PAUSED'}
              </span>
              <span className="mx-1 text-[#CBD5E1]">·</span>
              <span
                className={
                  cloudConnected
                    ? 'inline-flex items-center gap-0.5 font-semibold text-[#059669]'
                    : 'inline-flex items-center gap-0.5 font-semibold text-[#D97706]'
                }
                title={cloudConnected ? 'Cloud Sync: Connected (Firebase)' : 'Local Offline Mode (localStorage backup)'}
              >
                {cloudConnected ? (
                  <Cloud className="inline h-2.5 w-2.5" />
                ) : (
                  <CloudOff className="inline h-2.5 w-2.5" />
                )}
                {cloudConnected ? 'Cloud' : 'Offline'}
              </span>
            </p>
          </div>
        </div>

        {/* Center: Clean View Toggle Pill */}
        <nav
          aria-label="Primary views"
          className="glass-panel pointer-events-auto flex items-center gap-1 rounded-2xl p-1"
        >
          {VIEW_TABS.map(({ id, label, Icon }) => {
            const active = activeView === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeView(id)}
                className={[
                  'relative flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3.5',
                  active ? 'text-white' : 'text-[#475569] hover:text-[#0F172A]',
                ].join(' ')}
              >
                {active && (
                  <motion.span
                    layoutId="topViewTogglePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[#059669] shadow-[0_6px_16px_-6px_rgba(5,150,105,0.65)]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10 hidden md:inline">{label}</span>
                {id === 'log' && logCount > 0 && (
                  <span
                    className={[
                      'relative z-10 font-mono-tech rounded-full px-1.5 py-0.5 text-[9px] font-bold',
                      active
                        ? 'bg-white/25 text-white'
                        : 'bg-[#059669]/15 text-[#047857]',
                    ].join(' ')}
                  >
                    {logCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Right: Graphics Quality Toggle, 2-Min Demo Helper, Reset View (map only), Logout */}
        <div className="glass-panel pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl p-1">
          {activeView === 'map' && (
            <button
              type="button"
              onClick={onToggleGraphicsQuality}
              title={`Graphics Quality: ${graphicsQuality === 'high' ? 'High (Post-Processing ON)' : 'Balanced (Post-Processing OFF)'}`}
              className={[
                'hidden cursor-pointer items-center gap-1 rounded-xl border px-2 py-1.5 font-mono-tech text-[10px] font-semibold transition-colors sm:inline-flex',
                graphicsQuality === 'high'
                  ? 'border-[#059669]/35 bg-[#059669]/12 text-[#047857] hover:bg-[#059669]/18'
                  : 'border-[#0F172A]/12 bg-white/80 text-[#475569] hover:text-[#0F172A]',
              ].join(' ')}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: graphicsQuality === 'high' ? '#059669' : '#64748B',
                }}
              />
              <span>{graphicsQuality === 'high' ? 'FX: High' : 'FX: Balanced'}</span>
            </button>
          )}

          <TactileButton
            variant={demoHelperOpen ? 'primary' : 'sky'}
            size="sm"
            onClick={onToggleDemoHelper}
            className="h-8 rounded-xl px-2.5 text-[11px]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden lg:inline">2-Min Demo</span>
          </TactileButton>

          {activeView === 'map' && (
            <TactileButton
              variant="ghost"
              size="sm"
              onClick={onResetView}
              title="Reset 3D camera view"
              aria-label="Reset view"
              className="h-8 rounded-xl px-2 text-[#475569]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </TactileButton>
          )}

          <TactileButton
            variant="glass"
            size="sm"
            onClick={onLogout}
            className="h-8 rounded-xl px-2.5 text-xs"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Logout</span>
          </TactileButton>
        </div>
      </motion.header>

      {/* BOTTOM LEGEND & QUICK HIGHLIGHT BAR (ONLY ON 3D MAP VIEW) */}
      {activeView === 'map' && (
        <>
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="glass-panel pointer-events-auto fixed bottom-22 left-4 z-20 flex flex-wrap items-center gap-1.5 rounded-2xl px-2.5 py-1.5 sm:left-5 xl:bottom-5"
          >
            <span className="font-mono-tech pr-1 text-[9px] font-bold tracking-wider text-[#475569] uppercase">
              Routes
            </span>
            {ROUTE_LIST.map((route) => {
              const active = highlightedRouteId === route.id
              return (
                <button
                  key={route.id}
                  type="button"
                  title={`${route.name}: ${route.description}`}
                  onClick={() => onToggleHighlightRoute(route.id)}
                  className={[
                    'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-all',
                    active
                      ? 'scale-105 text-white shadow-sm'
                      : 'border-[#0F172A]/10 bg-white/85 text-[#0F172A] hover:border-[#0F172A]/25',
                  ].join(' ')}
                  style={
                    active
                      ? { backgroundColor: route.color, borderColor: route.color }
                      : undefined
                  }
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: active ? '#FFFFFF' : route.color }}
                  />
                  <span>{route.id}</span>
                </button>
              )
            })}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center gap-1.5 px-4 sm:bottom-5"
          >
            <div className="glass-panel pointer-events-auto flex items-center gap-2 rounded-2xl p-1.5">
              <TactileButton
                variant="coral"
                size="md"
                onClick={onHighlightMost}
                className={[
                  'h-9.5 px-3 text-xs sm:px-4',
                  selectedStopId === mostCrowdedStop.id
                    ? 'border-[#EA580C] bg-[#EA580C] text-white hover:bg-[#C2410C]'
                    : '',
                ].join(' ')}
              >
                <Flame className="h-3.5 w-3.5 shrink-0" />
                <span>Highlight Most Crowded</span>
                <span
                  className={[
                    'font-mono-tech hidden rounded-md px-1.5 py-0.5 text-[10px] font-bold sm:inline',
                    selectedStopId === mostCrowdedStop.id
                      ? 'bg-white/25 text-white'
                      : 'bg-[#EA580C]/15 text-[#C2410C]',
                  ].join(' ')}
                >
                  {mostCrowdedStop.passengersWaiting}
                </span>
              </TactileButton>

              <TactileButton
                variant="glass"
                size="md"
                onClick={onHighlightLeast}
                className={[
                  'h-9.5 px-3 text-xs sm:px-4',
                  selectedStopId === leastCrowdedStop.id
                    ? 'border-[#059669] bg-[#059669] text-white hover:bg-[#047857]'
                    : 'border-[#059669]/35 bg-[#059669]/10 text-[#047857] hover:bg-[#059669]/18 hover:border-[#059669]/55',
                ].join(' ')}
              >
                <Leaf className="h-3.5 w-3.5 shrink-0" />
                <span>Highlight Least Crowded</span>
                <span
                  className={[
                    'font-mono-tech hidden rounded-md px-1.5 py-0.5 text-[10px] font-bold sm:inline',
                    selectedStopId === leastCrowdedStop.id
                      ? 'bg-white/25 text-white'
                      : 'bg-[#059669]/15 text-[#047857]',
                  ].join(' ')}
                >
                  {leastCrowdedStop.passengersWaiting}
                </span>
              </TactileButton>
            </div>

            <p className="pointer-events-none hidden rounded-full bg-white/75 px-3 py-0.5 font-mono-tech text-[10px] font-medium tracking-wide text-[#475569] backdrop-blur-sm sm:block">
              Drag to orbit · Scroll to zoom · Right-drag to pan · Click any stop bar for details
            </p>
          </motion.div>
        </>
      )}
    </>
  )
}
