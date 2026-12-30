import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Radio,
  Sparkles,
  Zap,
  Check,
  AlertCircle,
  Cloud,
  CloudOff,
  ShieldCheck,
} from 'lucide-react'
import { signInWithEmailAndPassword } from 'firebase/auth'
import {
  auth,
  formatFirebaseAuthError,
  isFirebaseConfigured,
} from '../lib/firebase'
import {
  CAMPUS_OPTIONS,
  DEMO_PILOT,
  TOTAL_WAITING,
  CAMPUS_STOPS,
  SHUTTLES,
  type CampusId,
} from '../data/campusData'
import { LoginPreviewScene } from './LoginPreviewScene'
import { TactileButton } from './TactileButton'

interface LoginScreenProps {
  onLoginSuccess: (campusId: CampusId, pilotEmail: string, isCloudConnected: boolean) => void
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [selectedCampus, setSelectedCampus] = useState<CampusId>('iitm')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [pilotId, setPilotId] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [demoFilled, setDemoFilled] = useState(false)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const dropdownRef = useRef<HTMLDivElement>(null)

  const currentCampus = CAMPUS_OPTIONS.find((c) => c.id === selectedCampus) ?? CAMPUS_OPTIONS[0]
  const cloudActive = isFirebaseConfigured && Boolean(auth) && isOnline

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const handleDemoFill = () => {
    setSelectedCampus('iitm')
    setPilotId(DEMO_PILOT.email)
    setPassword(DEMO_PILOT.password)
    setError(null)
    setDemoFilled(true)
    window.setTimeout(() => setDemoFilled(false), 1800)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentCampus.active) {
      setError(`${currentCampus.name} is not active yet. Select IIT Madras (Active Pilot).`)
      return
    }
    const email = pilotId.trim()
    const pwd = password.trim()
    if (!email || !pwd) {
      setError('Enter your Pilot ID and password, or click Demo Pilot Login.')
      return
    }
    setError(null)
    setIsSubmitting(true)

    if (!cloudActive || !auth) {
      window.setTimeout(() => {
        onLoginSuccess(selectedCampus, email, false)
      }, 360)
      return
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, email, pwd)
      onLoginSuccess(selectedCampus, cred.user.email ?? email, true)
    } catch (err) {
      const { message, isNetworkError } = formatFirebaseAuthError(err)
      if (isNetworkError) {
        onLoginSuccess(selectedCampus, email, false)
        return
      }
      setError(message)
      setIsSubmitting(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03, filter: 'blur(8px)' }}
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
      className="relative flex h-full w-full overflow-hidden bg-gradient-to-br from-[#DCEEFF] via-[#EEF6FC] to-[#F4F8FB]"
    >
      {/* Soft ambient daylight washes */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -left-40 h-[560px] w-[560px] rounded-full bg-[#059669]/[0.08] blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 bottom-0 h-[520px] w-[520px] rounded-full bg-[#0284C7]/[0.09] blur-[120px]"
      />
      <div
        aria-hidden
        className="bg-architectural-grid pointer-events-none absolute inset-0 opacity-65"
      />

      <div className="relative z-10 flex h-full w-full flex-col lg:flex-row">
        {/* LEFT SIDE: Animated 3D Campus Loop Preview & Tagline */}
        <div className="relative flex flex-1 flex-col justify-between px-7 pt-7 pb-6 lg:px-14 lg:py-11">
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#059669]/30 bg-[#059669]/12 shadow-sm">
                <Zap className="h-5 w-5 text-[#059669]" strokeWidth={2.2} />
              </div>
              <div>
                <p className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
                  EcoTransit <span className="text-[#059669]">Intelligence</span>
                </p>
                <p className="font-mono-tech text-[11px] tracking-wider text-[#475569] uppercase">
                  Team Garuda · Abhinava 2K26
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={[
                  'inline-flex items-center gap-1.5 rounded-full border bg-white/85 px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md',
                  cloudActive
                    ? 'border-[#059669]/30 text-[#047857]'
                    : 'border-[#D97706]/35 text-[#B45309]',
                ].join(' ')}
              >
                {cloudActive ? (
                  <Cloud className="h-3.5 w-3.5 text-[#059669]" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 text-[#D97706]" />
                )}
                {cloudActive ? 'Cloud Sync: Connected' : 'Local Offline Mode'}
              </span>

              <span className="inline-flex items-center gap-2 rounded-full border border-[#0284C7]/25 bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#0369A1] shadow-sm backdrop-blur-md">
                <Radio className="h-3 w-3 animate-pulse-soft" />
                Simulated Pilot Telemetry
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative my-2 hidden min-h-[260px] flex-1 lg:block"
          >
            <LoginPreviewScene />
            <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#0F172A]/10 bg-white/88 px-4 py-1.5 shadow-sm backdrop-blur-md">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#059669]" />
              <span className="font-mono-tech text-[11px] font-medium whitespace-nowrap text-[#475569]">
                IIT Madras · 5-Route Daylight Digital Twin
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl"
          >
            <h1 className="font-display text-3xl leading-[1.12] font-bold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[42px]">
              Predict Demand.
              <br />
              <span className="text-[#059669]">Optimize Trips.</span> Save Energy.
            </h1>
            <p className="mt-3.5 text-sm leading-relaxed text-[#475569] sm:text-[15px]">
              Real-time 3D electric shuttle demand visibility for campus mobility pilots. Spot
              passenger surges before queues spill over and dispatch EV capacity efficiently.
            </p>

            <div className="mt-6 grid grid-cols-3 gap-3">
              {[
                { label: 'Active Stops', value: String(CAMPUS_STOPS.length), accent: '#0284C7' },
                { label: 'EV Shuttles', value: String(SHUTTLES.length), accent: '#059669' },
                { label: 'Waiting Now', value: String(TOTAL_WAITING), accent: '#EA580C' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="glass-panel rounded-xl px-3.5 py-2.5"
                >
                  <p className="text-[11px] font-medium text-[#475569]">{stat.label}</p>
                  <p
                    className="font-display mt-0.5 text-xl font-bold tabular-nums"
                    style={{ color: stat.accent }}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* RIGHT SIDE: Frosted Light Glass Login Card */}
        <div className="flex w-full items-center justify-center px-6 pb-8 lg:w-[500px] lg:border-l lg:border-[#0F172A]/[0.08] lg:bg-white/40 lg:px-10 lg:py-10">
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="glass-panel-solid w-full max-w-[410px] rounded-2xl p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                  Campus Pilot Login
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Enter fleet control for your active campus zone.
                </p>
              </div>
              <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#059669]/25 bg-[#059669]/10 px-2.5 py-1 font-mono-tech text-[10px] font-semibold tracking-wide text-[#047857] uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-[#059669] animate-pulse-soft" />
                PILOT PORTAL
              </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Campus Selector Dropdown */}
              <div ref={dropdownRef} className="relative">
                <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Pilot Campus</span>
                  <span className="font-mono-tech text-[10px] text-[#64748B]">
                    {currentCampus.region}
                  </span>
                </label>
                <motion.button
                  type="button"
                  whileHover={{ borderColor: 'rgba(5,150,105,0.45)' }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="flex h-12 w-full cursor-pointer items-center justify-between rounded-xl border border-[#0F172A]/12 bg-white px-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]/40"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <MapPin
                      className="h-4 w-4 shrink-0"
                      style={{ color: currentCampus.active ? '#059669' : '#94A3B8' }}
                    />
                    <span className="truncate text-sm font-semibold text-[#0F172A]">
                      {currentCampus.name}
                    </span>
                    <span
                      className={[
                        'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        currentCampus.active
                          ? 'border border-[#059669]/30 bg-[#059669]/12 text-[#047857]'
                          : 'border border-[#0F172A]/10 bg-[#F1F5F9] text-[#475569]',
                      ].join(' ')}
                    >
                      {currentCampus.statusLabel}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#475569] transition-transform duration-200 ${
                      dropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </motion.button>

                <AnimatePresence>
                  {dropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-xl border border-[#0F172A]/12 bg-white p-1.5 shadow-[0_20px_40px_-14px_rgba(15,23,42,0.22)]"
                    >
                      {CAMPUS_OPTIONS.map((campus) => {
                        const isSelected = campus.id === selectedCampus
                        return (
                          <button
                            key={campus.id}
                            type="button"
                            onClick={() => {
                              setSelectedCampus(campus.id)
                              setDropdownOpen(false)
                              if (campus.active) setError(null)
                            }}
                            className={[
                              'flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors',
                              isSelected ? 'bg-[#059669]/10' : 'hover:bg-[#0F172A]/[0.04]',
                            ].join(' ')}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-sm font-semibold ${
                                    campus.active ? 'text-[#0F172A]' : 'text-[#475569]'
                                  }`}
                                >
                                  {campus.name}
                                </span>
                                <span
                                  className={[
                                    'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                    campus.active
                                      ? 'bg-[#059669]/12 text-[#047857]'
                                      : 'bg-[#F1F5F9] text-[#475569]',
                                  ].join(' ')}
                                >
                                  {campus.statusLabel}
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono-tech text-[10px] text-[#64748B]">
                                {campus.fleetSummary}
                              </p>
                            </div>
                            {isSelected && <Check className="h-4 w-4 text-[#059669]" />}
                          </button>
                        )
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Pilot ID Input */}
              <div>
                <label
                  htmlFor="pilot-id"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Pilot ID / Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    id="pilot-id"
                    type="email"
                    autoComplete="username"
                    value={pilotId}
                    onChange={(e) => {
                      setPilotId(e.target.value)
                      if (error) setError(null)
                    }}
                    placeholder="pilot.iitm@ecotransit.ai"
                    className="h-11.5 w-full rounded-xl border border-[#0F172A]/12 bg-white pr-4 pl-10 font-mono-tech text-[13px] text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:border-[#059669]/60 focus:outline-none focus:ring-2 focus:ring-[#059669]/18"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label
                  htmlFor="pilot-password"
                  className="mb-1.5 block text-xs font-semibold text-[#475569]"
                >
                  Access Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    id="pilot-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (error) setError(null)
                    }}
                    placeholder="••••••••"
                    className="h-11.5 w-full rounded-xl border border-[#0F172A]/12 bg-white pr-11 pl-10 font-mono-tech text-[13px] text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:border-[#059669]/60 focus:outline-none focus:ring-2 focus:ring-[#059669]/18"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1 text-[#64748B] transition-colors hover:text-[#0F172A]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: 'auto' }}
                    exit={{ opacity: 0, y: -4, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="flex items-start gap-2 rounded-xl border border-[#EA580C]/35 bg-[#FFF7ED] px-3 py-2.5 text-xs font-medium text-[#C2410C]">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="pt-0.5">
                <TactileButton
                  type="button"
                  variant="sky"
                  size="md"
                  onClick={handleDemoFill}
                  className="w-full justify-between"
                >
                  <span className="inline-flex items-center gap-2">
                    {demoFilled ? (
                      <Check className="h-4 w-4 text-[#059669]" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    <span>{demoFilled ? 'Credentials Filled!' : 'Demo Pilot Login'}</span>
                  </span>
                  <span className="font-mono-tech text-[10px] opacity-80">Quick Fill</span>
                </TactileButton>
                <p
                  className={[
                    'mt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium',
                    cloudActive ? 'text-[#047857]' : 'text-[#B45309]',
                  ].join(' ')}
                >
                  {cloudActive ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                      <span>Secured with Firebase Auth</span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-[#D97706]" />
                      <span>Local Demo Mode</span>
                    </>
                  )}
                </p>
              </div>

              <TactileButton
                type="submit"
                variant="primary"
                size="lg"
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                      className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
                    />
                    <span>Entering IIT Madras Map…</span>
                  </>
                ) : (
                  <>
                    <span>Launch 3D Campus Control</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </TactileButton>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-[#0F172A]/[0.08] pt-4">
              <span className="font-mono-tech text-[10px] text-[#475569]">
                pilot.iitm@ecotransit.ai
              </span>
              <span className="rounded-md border border-[#0F172A]/10 bg-[#F1F5F9] px-2 py-0.5 font-mono-tech text-[10px] font-medium text-[#475569]">
                demo1234
              </span>
            </div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  )
}
