import React, { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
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
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Info,
  TrendingDown,
  Upload,
  X,
} from 'lucide-react'

interface PredictedRow {
  route_key: string
  predicted_seatcount: string
}

interface ParsedPredictionPreview {
  fileName: string
  totalRows: number
  rows: PredictedRow[]
}

interface MLValidationCardProps {
  highlighted?: boolean
}

const VALIDATION_CHART_DATA = [
  { metric: 'MAE (seats)', v1: 646.08, v2: 547.4 },
  { metric: 'RMSE (seats)', v1: 978.77, v2: 817.84 },
]

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

function parsePredictedDemandCsv(
  text: string,
  fileName: string,
): { data: ParsedPredictionPreview | null; error: string | null } {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (lines.length < 2) {
    return { data: null, error: 'CSV file appears empty or has no data rows.' }
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase())
  const routeIdx = headers.indexOf('route_key')
  const seatIdx = headers.indexOf('predicted_seatcount')

  if (routeIdx === -1 || seatIdx === -1) {
    return {
      data: null,
      error: 'Missing required columns. Expected "route_key" and "predicted_seatcount" headers.',
    }
  }

  const dataLines = lines.slice(1)
  const previewRows: PredictedRow[] = []

  for (let i = 0; i < Math.min(5, dataLines.length); i++) {
    const cols = parseCsvLine(dataLines[i])
    const routeVal = cols[routeIdx] ?? ''
    const rawSeat = cols[seatIdx] ?? ''
    const numericSeat = Number(rawSeat)
    const formattedSeat =
      rawSeat !== '' && Number.isFinite(numericSeat)
        ? numericSeat.toFixed(2)
        : rawSeat

    previewRows.push({
      route_key: routeVal || '—',
      predicted_seatcount: formattedSeat || '—',
    })
  }

  return {
    data: { fileName, totalRows: dataLines.length, rows: previewRows },
    error: null,
  }
}

interface ChartTooltipProps {
  active?: boolean
  payload?: { name: string; value: number; color: string }[]
  label?: string
}

const ValidationTooltip: React.FC<ChartTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="rounded-xl border border-[#0F172A]/12 bg-white/96 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
      <p className="font-mono-tech mb-1 text-[10px] font-semibold text-[#475569]">{label}</p>
      <div className="space-y-0.5">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#475569]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}
            </span>
            <span className="font-mono-tech font-bold text-[#0F172A]">
              {Number(entry.value).toFixed(2)} seats
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export const MLValidationCard: React.FC<MLValidationCardProps> = ({
  highlighted = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ParsedPredictionPreview | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError(null)
    const reader = new FileReader()
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : ''
      const { data, error } = parsePredictedDemandCsv(content, file.name)
      if (error || !data) {
        setPreview(null)
        setUploadError(error ?? 'Unable to parse CSV file.')
        return
      }
      setPreview(data)
    }
    reader.onerror = () => {
      setUploadError('Failed to read file. Please upload a valid UTF-8 CSV.')
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <motion.section
      id="ml-demand-validation"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={[
        'glass-panel-solid scroll-mt-24 rounded-2xl p-5 transition-shadow duration-500',
        highlighted ? 'ring-2 ring-[#059669]/65 shadow-[0_0_28px_-6px_rgba(5,150,105,0.35)]' : '',
      ].join(' ')}
    >
      {/* Card Header */}
      <div className="flex flex-col gap-3 border-b border-[#0F172A]/[0.08] pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="h-4.5 w-4.5 shrink-0 text-[#059669]" />
            <h2 className="font-display text-base font-bold tracking-tight text-[#0F172A]">
              ML Demand Model Validation
            </h2>
            <span className="font-mono-tech inline-flex items-center rounded-full border border-[#0284C7]/30 bg-[#0284C7]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0369A1]">
              80/20 chronological split · zero data leakage
            </span>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Offline Kaggle Bus Journey Demand Forecasting benchmark
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[#059669]/30 bg-[#059669]/12 px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
            <TrendingDown className="h-3.5 w-3.5" />
            -15.3% MAE (-98.68 seats)
          </span>
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[#059669]/30 bg-[#059669]/12 px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
            <TrendingDown className="h-3.5 w-3.5" />
            -16.4% RMSE (-160.93 seats)
          </span>
        </div>
      </div>

      {/* Metrics + Side-by-Side Comparison Bar Chart */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          {/* v1 Baseline */}
          <div className="rounded-xl border border-[#EA580C]/28 bg-[#FFF7ED] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-[#9A3412]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
                v1 Baseline
              </span>
              <span className="font-mono-tech rounded-md border border-[#EA580C]/25 bg-white px-2 py-0.5 text-[10px] font-medium text-[#C2410C]">
                RandomForestRegressor
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="font-mono-tech text-[10px] text-[#475569]">MAE</p>
                <p className="font-display text-xl font-bold text-[#EA580C] tabular-nums">
                  646.08 <span className="font-mono-tech text-[11px] font-normal text-[#475569]">seats</span>
                </p>
              </div>
              <div>
                <p className="font-mono-tech text-[10px] text-[#475569]">RMSE</p>
                <p className="font-display text-xl font-bold text-[#EA580C] tabular-nums">
                  978.77 <span className="font-mono-tech text-[11px] font-normal text-[#475569]">seats</span>
                </p>
              </div>
            </div>
          </div>

          {/* v2 Improved */}
          <div className="rounded-xl border border-[#059669]/30 bg-[#ECFDF5] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-[#065F46]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                v2 Improved
              </span>
              <span className="font-mono-tech rounded-md border border-[#059669]/30 bg-white px-2 py-0.5 text-[10px] font-medium text-[#047857]">
                HistGradientBoostingRegressor
              </span>
            </div>
            <p className="font-mono-tech mt-1 text-[10px] leading-relaxed text-[#475569]">
              loss=&quot;absolute_error&quot;, route-level historical stats + cyclical calendar features
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <div>
                <p className="font-mono-tech text-[10px] text-[#475569]">MAE</p>
                <p className="font-display text-xl font-bold text-[#059669] tabular-nums">
                  547.40 <span className="font-mono-tech text-[11px] font-normal text-[#475569]">seats</span>
                </p>
              </div>
              <div>
                <p className="font-mono-tech text-[10px] text-[#475569]">RMSE</p>
                <p className="font-display text-xl font-bold text-[#059669] tabular-nums">
                  817.84 <span className="font-mono-tech text-[11px] font-normal text-[#475569]">seats</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Side-by-side Bar Chart */}
        <div className="rounded-xl border border-[#0F172A]/[0.08] bg-[#F8FAFC] p-4 lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xs font-bold text-[#0F172A]">
                Error Comparison: v1 Baseline vs v2 Improved
              </h3>
              <p className="text-[10px] text-[#475569]">
                Lower error (seats) indicates tighter demand prediction accuracy
              </p>
            </div>
            <span className="font-mono-tech text-[10px] font-semibold text-[#059669]">
              Verified Error Reduction
            </span>
          </div>
          <div className="h-[200px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={VALIDATION_CHART_DATA} margin={{ top: 10, right: 16, left: -6, bottom: 0 }} barGap={12}>
                <CartesianGrid stroke="rgba(15,23,42,0.09)" strokeDasharray="3 4" />
                <XAxis dataKey="metric" stroke="#475569" fontSize={11} tickLine={false} />
                <YAxis stroke="#475569" fontSize={11} tickLine={false} domain={[0, 1100]} />
                <Tooltip content={<ValidationTooltip />} cursor={{ fill: 'rgba(15,23,42,0.04)' }} />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#0F172A' }} iconType="circle" />
                <Bar dataKey="v1" name="v1 Baseline (RandomForest)" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={48} />
                <Bar dataKey="v2" name="v2 Improved (HistGBR)" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Honest Data Source Label + Optional predicted_demand_v2.csv Loader */}
      <div className="mt-4 flex flex-col gap-3 border-t border-[#0F172A]/[0.08] pt-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2 rounded-xl border border-[#0284C7]/25 bg-[#F0F9FF] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#0C4A6E]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
          <span>
            Model validated on real public intercity bus booking data (Kaggle train.csv/test.csv). Live 3D IIT Madras campus shuttle queues are simulated until real campus telemetry is connected.
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileChange} />
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#059669]/35 bg-[#059669]/12 px-3.5 py-2 text-xs font-semibold text-[#047857] transition-colors hover:bg-[#059669]/20"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Load predicted_demand_v2.csv</span>
          </motion.button>
        </div>
      </div>

      {/* Upload error feedback */}
      <AnimatePresence>
        {uploadError && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#EA580C]/35 bg-[#FFF7ED] px-3.5 py-2 text-xs font-medium text-[#C2410C]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
            <span>{uploadError}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* First 5 Predicted Rows Glass Table Preview */}
      <AnimatePresence>
        {preview && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-4 overflow-hidden rounded-xl border border-[#0F172A]/12 bg-white/94 backdrop-blur-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0F172A]/[0.08] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                  <span className="font-semibold text-[#0F172A]">{preview.fileName}</span>
                  <span className="font-mono-tech text-[10px] text-[#475569]">
                    Showing first {preview.rows.length} of {preview.totalRows.toLocaleString()} rows
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#0F172A]/12 bg-[#F8FAFC] px-2 py-1 text-[10px] font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[380px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#0F172A]/[0.08] bg-[#F1F5F9] font-mono-tech text-[10px] tracking-wider text-[#475569] uppercase">
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">route_key</th>
                      <th className="px-4 py-2.5 text-right">predicted_seatcount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0F172A]/[0.06] text-xs">
                    {preview.rows.map((row, idx) => (
                      <tr key={`${row.route_key}-${idx}`} className="transition-colors hover:bg-[#0F172A]/[0.025]">
                        <td className="font-mono-tech px-4 py-2 text-[11px] text-[#64748B]">{idx + 1}</td>
                        <td className="font-mono-tech px-4 py-2 font-medium text-[#0F172A]">{row.route_key}</td>
                        <td className="font-mono-tech px-4 py-2 text-right font-semibold text-[#059669] tabular-nums">{row.predicted_seatcount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}
