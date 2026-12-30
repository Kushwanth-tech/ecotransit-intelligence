import React from 'react'
import { motion } from 'framer-motion'
import {
  Download,
  Trash2,
  ClipboardList,
  CheckCircle2,
  GitBranch,
  Flame,
  BatteryWarning,
  RefreshCw,
} from 'lucide-react'
import { TactileButton } from './TactileButton'

export type LogActionType =
  | 'Accept'
  | 'Reroute'
  | 'Trigger Sudden Surge'
  | 'Drain BUS-2 Battery'
  | 'Scenario Switch'

export interface OperatorLogEntry {
  id: string
  timestamp: string
  action: LogActionType
  busId: string
  targetStop: string
  batteryAfter: string
  reason: string
}

interface OperatorLogViewProps {
  entries: OperatorLogEntry[]
  onClearLog: () => void
  onExportCsv: () => void
}

function getActionBadge(action: LogActionType) {
  switch (action) {
    case 'Accept':
      return { cls: 'border-[#059669]/30 bg-[#059669]/12 text-[#047857]', Icon: CheckCircle2 }
    case 'Reroute':
      return { cls: 'border-[#0284C7]/30 bg-[#0284C7]/12 text-[#0369A1]', Icon: GitBranch }
    case 'Trigger Sudden Surge':
      return { cls: 'border-[#EA580C]/35 bg-[#EA580C]/12 text-[#C2410C]', Icon: Flame }
    case 'Drain BUS-2 Battery':
      return { cls: 'border-[#D97706]/35 bg-[#FEF3C7] text-[#92400E]', Icon: BatteryWarning }
    case 'Scenario Switch':
    default:
      return { cls: 'border-[#0F172A]/12 bg-[#F1F5F9] text-[#475569]', Icon: RefreshCw }
  }
}

export const OperatorLogView: React.FC<OperatorLogViewProps> = ({
  entries,
  onClearLog,
  onExportCsv,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="h-full w-full overflow-y-auto bg-gradient-to-b from-[#DCEEFF] via-[#EBF4FB] to-[#F4F8FB] px-4 pt-24 pb-12 sm:px-6 lg:px-10"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#059669]/30 bg-[#059669]/12">
              <ClipboardList className="h-4.5 w-4.5 text-[#059669]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
                Operator Decision Log
              </h1>
              <p className="text-xs text-[#475569]">
                Every Accept, Reroute, Surge, Battery Lock &amp; Scenario change persisted locally for live demos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono-tech rounded-full border border-[#0F172A]/12 bg-white px-3 py-1 text-[11px] font-medium text-[#475569]">
              {entries.length} {entries.length === 1 ? 'event' : 'events'}
            </span>
            <TactileButton
              variant="primary"
              size="sm"
              disabled={entries.length === 0}
              onClick={onExportCsv}
              className="h-9 px-3.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Demo Log (CSV)</span>
            </TactileButton>
            <TactileButton
              variant="glass"
              size="sm"
              disabled={entries.length === 0}
              onClick={onClearLog}
              className="h-9 px-3 text-xs hover:border-[#EA580C]/45 hover:text-[#C2410C]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Log</span>
            </TactileButton>
          </div>
        </div>

        <div className="glass-panel-solid overflow-hidden rounded-2xl">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <ClipboardList className="h-10 w-10 text-[#94A3B8]" />
              <p className="font-display mt-3 text-base font-semibold text-[#0F172A]">
                No operator actions recorded yet
              </p>
              <p className="mt-1 max-w-md text-xs text-[#475569]">
                Switch back to <strong>3D Live Map</strong> and click Accept, Reroute, Trigger Sudden Surge, or Drain BUS-2 Battery — every decision appears here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#0F172A]/[0.08] bg-[#F1F5F9] font-mono-tech text-[10px] tracking-wider text-[#475569] uppercase">
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Bus ID</th>
                    <th className="px-4 py-3">Target Stop</th>
                    <th className="px-4 py-3">Battery After</th>
                    <th className="px-5 py-3">Reason / Explanation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F172A]/[0.06] text-xs">
                  {entries.map((entry, idx) => {
                    const badge = getActionBadge(entry.action)
                    const Icon = badge.Icon
                    return (
                      <motion.tr
                        key={entry.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: Math.min(idx * 0.025, 0.25) }}
                        className="transition-colors hover:bg-[#0F172A]/[0.025]"
                      >
                        <td className="font-mono-tech px-5 py-3 whitespace-nowrap text-[11px] text-[#475569]">
                          {entry.timestamp}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            <Icon className="h-3 w-3" />
                            {entry.action}
                          </span>
                        </td>
                        <td className="font-mono-tech px-4 py-3 whitespace-nowrap text-[11px] font-semibold text-[#0F172A]">
                          {entry.busId}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#0F172A]">
                          {entry.targetStop}
                        </td>
                        <td className="font-mono-tech px-4 py-3 whitespace-nowrap text-[11px] font-semibold text-[#059669]">
                          {entry.batteryAfter}
                        </td>
                        <td className="px-5 py-3 leading-relaxed text-[#475569]">
                          {entry.reason}
                        </td>
                      </motion.tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}
