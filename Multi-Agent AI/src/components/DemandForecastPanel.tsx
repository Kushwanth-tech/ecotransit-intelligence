import React, { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Upload,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  FlaskConical,
} from 'lucide-react'
import type { StopData } from '../data/campusData'
import {
  buildStopForecast,
  parseKaggleDemandCsv,
  type KaggleCsvPreview,
} from '../engine/multiAgentEngine'

interface DemandForecastPanelProps {
  stops: StopData[]
  activeStop: StopData
  onSelectStop: (stop: StopData) => void
  kaggleData: KaggleCsvPreview | null
  onKaggleLoaded: (data: KaggleCsvPreview | null) => void
  onOpenMlValidation?: () => void
}

export const DemandForecastPanel: React.FC<DemandForecastPanelProps> = ({
  stops,
  activeStop,
  onSelectStop,
  kaggleData,
  onKaggleLoaded,
  onOpenMlValidation,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const { points, mae } = buildStopForecast(activeStop)
  const displayedMae = kaggleData ? kaggleData.mae : mae

  const W = 296
  const H = 128
  const PAD_X = 12
  const PAD_TOP = 14
  const PAD_BOTTOM = 22
  const plotW = W - PAD_X * 2
  const plotH = H - PAD_TOP - PAD_BOTTOM
  const maxVal =
    Math.max(12, ...points.map((p) => Math.max(p.predicted, p.actual))) * 1.12

  const xOf = (i: number) => PAD_X + (i / (points.length - 1)) * plotW
  const yOf = (v: number) => PAD_TOP + plotH - (v / maxVal) * plotH

  const predLine = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.predicted).toFixed(1)}`)
    .join(' ')
  const actualLine = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.actual).toFixed(1)}`)
    .join(' ')
  const predArea = `${predLine} L ${xOf(points.length - 1).toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} Z`

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError(null)
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      const parsed = parseKaggleDemandCsv(text, file.name)
      if (!parsed) {
        setUploadError('Could not find a numeric demand/seatcount column in that CSV.')
        return
      }
      onKaggleLoaded(parsed)
    }
    reader.onerror = () => {
      setUploadError('Failed to read file. Try a standard UTF-8 CSV.')
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const activeHoverPoint = hoverIdx !== null ? points[hoverIdx] : null

  return (
    <div className="space-y-3.5">
      {/* Training Source & MAE Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={[
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
            kaggleData
              ? 'border-[#059669]/35 bg-[#059669]/12 text-[#047857]'
              : 'border-[#0284C7]/30 bg-[#0284C7]/10 text-[#0369A1]',
          ].join(' ')}
        >
          {kaggleData ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <FileSpreadsheet className="h-3 w-3" />
          )}
          {kaggleData ? 'Kaggle Bus Demand Ready' : 'Simulated IITM Telemetry'}
        </span>

        <div className="rounded-lg border border-[#0F172A]/10 bg-[#F8FAFC] px-2.5 py-1">
          <span className="text-[10px] font-medium text-[#475569]">MAE </span>
          <span className="font-mono-tech text-xs font-bold text-[#0F172A]">
            {displayedMae}
          </span>
        </div>
      </div>

      {/* Compact link badge to ML Demand Model Validation card */}
      {onOpenMlValidation && (
        <button
          type="button"
          onClick={onOpenMlValidation}
          className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#059669]/30 bg-[#059669]/[0.08] px-2.5 py-1.5 text-left transition-colors hover:border-[#059669]/50 hover:bg-[#059669]/[0.14]"
        >
          <span className="flex min-w-0 items-center gap-1.5 text-[10px] font-semibold text-[#047857]">
            <FlaskConical className="h-3 w-3 shrink-0 text-[#059669]" />
            <span className="truncate">
              ML Validated (v2): <strong className="font-mono-tech">-15.3% MAE</strong>
            </span>
          </span>
          <span className="font-mono-tech inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-[#475569] transition-colors group-hover:text-[#0F172A]">
            Compare
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </button>
      )}

      {/* Quick Stop Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {stops.map((s) => {
          const isSelected = s.id === activeStop.id
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectStop(s)}
              className={[
                'cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors',
                isSelected
                  ? 'border-[#059669]/55 bg-[#059669]/12 text-[#065F46]'
                  : 'border-[#0F172A]/10 bg-white text-[#475569] hover:text-[#0F172A]',
              ].join(' ')}
            >
              {s.shortName.replace(' Zone', '')}
            </button>
          )
        })}
      </div>

      {/* Predicted vs Actual Chart */}
      <div className="rounded-xl border border-[#0F172A]/[0.08] bg-[#F8FAFC] p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold text-[#0F172A]">
            {activeStop.shortName}
          </span>
          <div className="flex items-center gap-2.5 text-[10px] font-medium">
            <span className="inline-flex items-center gap-1 text-[#047857]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
              Pred
            </span>
            <span className="inline-flex items-center gap-1 text-[#C2410C]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#EA580C]" />
              Actual
            </span>
          </div>
        </div>

        <div className="font-mono-tech mb-1 h-4 text-[10px] text-[#475569]">
          {activeHoverPoint ? (
            <span>
              {activeHoverPoint.time} · Pred{' '}
              <strong className="text-[#059669]">{activeHoverPoint.predicted}</strong> vs Actual{' '}
              <strong className="text-[#EA580C]">{activeHoverPoint.actual}</strong>
            </span>
          ) : (
            <span>Hover curve to compare predicted vs actual arrivals</span>
          )}
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-[132px] w-full overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="predFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((g) => {
            const y = PAD_TOP + plotH * g
            return (
              <line
                key={g}
                x1={PAD_X}
                x2={W - PAD_X}
                y1={y}
                y2={y}
                stroke="rgba(15,23,42,0.1)"
                strokeDasharray="3 4"
              />
            )
          })}

          <path d={predArea} fill="url(#predFillGrad)" />
          <path
            d={predLine}
            fill="none"
            stroke="#059669"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d={actualLine}
            fill="none"
            stroke="#EA580C"
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((p, i) => {
            const cx = xOf(i)
            const cyP = yOf(p.predicted)
            const cyA = yOf(p.actual)
            const isActive = hoverIdx === i
            return (
              <g key={p.time} onMouseEnter={() => setHoverIdx(i)}>
                <rect
                  x={cx - 16}
                  y={PAD_TOP}
                  width={32}
                  height={plotH + 10}
                  fill="transparent"
                  className="cursor-pointer"
                />
                {isActive && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={PAD_TOP}
                    y2={PAD_TOP + plotH}
                    stroke="rgba(15,23,42,0.22)"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cyP}
                  r={isActive ? 4.2 : 2.6}
                  fill="#059669"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                <circle
                  cx={cx}
                  cy={cyA}
                  r={isActive ? 3.8 : 2.2}
                  fill="#EA580C"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                {i % 2 === 0 && (
                  <text
                    x={cx}
                    y={H - 5}
                    textAnchor="middle"
                    fill="#475569"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {p.time}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Optional Kaggle CSV Upload */}
      <div className="rounded-xl border border-dashed border-[#0F172A]/20 bg-[#F8FAFC] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#0F172A]">
              {kaggleData ? kaggleData.fileName : 'Optional Historical Dataset'}
            </p>
            <p className="font-mono-tech truncate text-[10px] text-[#475569]">
              {kaggleData
                ? `${kaggleData.rowCount} rows · col: ${kaggleData.columnUsed}`
                : 'Preview any demand / seatcount CSV'}
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={handleFileChange}
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#059669]/35 bg-[#059669]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#047857] transition-colors hover:bg-[#059669]/20"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Kaggle train.csv</span>
          </motion.button>
        </div>

        {uploadError && (
          <div className="mt-2 flex items-start gap-1.5 text-[10px] font-medium text-[#C2410C]">
            <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {kaggleData && (
          <div className="mt-3">
            <div className="flex h-12 items-end gap-1">
              {(() => {
                const max = Math.max(...kaggleData.series.map((s) => s.value), 1)
                return kaggleData.series.map((bar, idx) => (
                  <motion.div
                    key={bar.label}
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(14, (bar.value / max) * 100)}%` }}
                    transition={{ duration: 0.4, delay: idx * 0.03 }}
                    title={`${bar.label}: ${bar.value}`}
                    className="flex-1 rounded-t bg-gradient-to-t from-[#059669]/45 to-[#059669]"
                  />
                ))
              })()}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px]">
              <span className="font-mono-tech text-[#475569]">Historical bucket trend</span>
              <button
                type="button"
                onClick={() => onKaggleLoaded(null)}
                className="cursor-pointer font-medium text-[#475569] hover:text-[#0F172A]"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
