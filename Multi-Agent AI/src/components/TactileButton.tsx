import React, { useState } from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'

type ButtonVariant = 'primary' | 'coral' | 'sky' | 'glass' | 'ghost'
type ButtonSize = 'sm' | 'md' | 'lg'

interface TactileButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant
  size?: ButtonSize
  children: React.ReactNode
  glow?: boolean
}

interface Ripple {
  id: number
  x: number
  y: number
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#059669] text-white font-semibold border border-[#047857]/60 shadow-[0_6px_18px_-6px_rgba(5,150,105,0.55)] hover:bg-[#047857] hover:shadow-[0_10px_24px_-6px_rgba(5,150,105,0.62)]',
  coral:
    'bg-[#EA580C]/12 text-[#C2410C] font-semibold border border-[#EA580C]/35 hover:bg-[#EA580C]/18 hover:border-[#EA580C]/55 shadow-[0_6px_16px_-10px_rgba(234,88,12,0.4)]',
  sky:
    'bg-[#0284C7]/12 text-[#0369A1] font-semibold border border-[#0284C7]/35 hover:bg-[#0284C7]/18 hover:border-[#0284C7]/55 shadow-[0_6px_16px_-10px_rgba(2,132,199,0.35)]',
  glass:
    'bg-white/88 text-[#0F172A] font-medium border border-[#0F172A]/12 hover:bg-white hover:border-[#0F172A]/22 shadow-[0_4px_14px_-8px_rgba(15,23,42,0.22)]',
  ghost:
    'bg-transparent text-[#475569] font-medium border border-transparent hover:text-[#0F172A] hover:bg-[#0F172A]/[0.06]',
}

const RIPPLE_COLORS: Record<ButtonVariant, string> = {
  primary: 'rgba(255, 255, 255, 0.48)',
  coral: 'rgba(234, 88, 12, 0.28)',
  sky: 'rgba(2, 132, 199, 0.28)',
  glass: 'rgba(5, 150, 105, 0.2)',
  ghost: 'rgba(15, 23, 42, 0.12)',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-lg gap-1.5',
  md: 'h-10.5 px-4.5 text-sm rounded-xl gap-2',
  lg: 'h-12 px-6 text-sm rounded-xl gap-2.5',
}

export const TactileButton: React.FC<TactileButtonProps> = ({
  variant = 'glass',
  size = 'md',
  glow = true,
  className = '',
  onClick,
  children,
  disabled,
  type = 'button',
  ...rest
}) => {
  const [ripples, setRipples] = useState<Ripple[]>([])

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return
    const rect = e.currentTarget.getBoundingClientRect()
    const id = Date.now() + Math.random()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    setRipples((prev) => [...prev, { id, x, y }])
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id))
    }, 640)
    onClick?.(e)
  }

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      whileHover={disabled ? undefined : { scale: 1.024, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.968, y: 0.5 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className={[
        'group relative inline-flex cursor-pointer items-center justify-center overflow-hidden select-none whitespace-nowrap',
        'transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]/55',
        'disabled:cursor-not-allowed disabled:opacity-45',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {glow && !disabled && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
        />
      )}

      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          aria-hidden
          className="animate-button-ripple pointer-events-none absolute h-24 w-24 rounded-full"
          style={{
            left: ripple.x,
            top: ripple.y,
            background: `radial-gradient(circle, ${RIPPLE_COLORS[variant]} 0%, transparent 70%)`,
          }}
        />
      ))}

      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </motion.button>
  )
}
