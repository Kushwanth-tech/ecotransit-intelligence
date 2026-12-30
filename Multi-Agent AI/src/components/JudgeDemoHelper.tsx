import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, Sparkles, X, Circle } from 'lucide-react'

export interface DemoChecklistState {
  loggedIn: boolean
  viewed3DCrowd: boolean
  triggeredSurge: boolean
  drainedBus2: boolean
  openedCompare: boolean
}

interface JudgeDemoHelperProps {
  open: boolean
  onClose: () => void
  checklist: DemoChecklistState
  onToggleStep: (key: keyof DemoChecklistState) => void
  onJumpToView: (view: 'map' | 'compare' | 'log') => void
}

const STEPS: {
  key: keyof DemoChecklistState
  label: string
  hint: string
  view: 'map' | 'compare' | 'log'
}[] = [
  {
    key: 'loggedIn',
    label: '1. Login with Demo Pilot',
    hint: 'IIT Madras active pilot session',
    view: 'map',
  },
  {
    key: 'viewed3DCrowd',
    label: '2. Show 3D Crowd Columns',
    hint: 'Click Hostel Zone (Coral) & Academic (Emerald)',
    view: 'map',
  },
  {
    key: 'triggeredSurge',
    label: '3. Trigger Sudden Surge (+45)',
    hint: 'Watch Hostel column spike & AI reroute',
    view: 'map',
  },
  {
    key: 'drainedBus2',
    label: '4. Drain BUS-2 Battery (22%)',
    hint: 'Show reserve safety lock in coral/amber',
    view: 'map',
  },
  {
    key: 'openedCompare',
    label: '5. Open Compare Results',
    hint: 'Fair Fixed vs Smart + energy trade-off',
    view: 'compare',
  },
]

export const JudgeDemoHelper: React.FC<JudgeDemoHelperProps> = ({
  open,
  onClose,
  checklist,
  onToggleStep,
  onJumpToView,
}) => {
  const completed = STEPS.filter((s) => checklist[s.key]).length

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="glass-panel-solid pointer-events-auto fixed top-20 right-4 z-50 w-[308px] overflow-hidden rounded-2xl sm:right-6"
        >
          <div className="flex items-center justify-between border-b border-[#0F172A]/[0.08] px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#059669]" />
              <span className="font-display text-sm font-bold text-[#0F172A]">
                2-Min Judge Demo
              </span>
              <span className="font-mono-tech rounded-full border border-[#059669]/30 bg-[#059669]/12 px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                {completed}/5
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close demo helper"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[#475569] hover:bg-[#0F172A]/[0.06] hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5 p-3">
            {STEPS.map((step) => {
              const done = checklist[step.key]
              return (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => {
                    onToggleStep(step.key)
                    onJumpToView(step.view)
                  }}
                  className={[
                    'flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors',
                    done
                      ? 'border-[#059669]/30 bg-[#059669]/[0.09]'
                      : 'border-[#0F172A]/[0.08] bg-[#F8FAFC] hover:border-[#059669]/35',
                  ].join(' ')}
                >
                  {done ? (
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold ${
                        done ? 'text-[#065F46] line-through decoration-[#059669]/60' : 'text-[#0F172A]'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="text-[10px] text-[#475569]">{step.hint}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
