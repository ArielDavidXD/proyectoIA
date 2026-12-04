import { useRef } from 'react'
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react'

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  children: ReactNode
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white hover:bg-brand-dark dark:bg-brand-light dark:text-night dark:hover:bg-brand',
  secondary:
    'border border-hairline bg-white text-ink hover:border-brand/50 hover:text-brand dark:border-hairline-dark dark:bg-white/5 dark:text-parchment dark:hover:border-brand-light/60 dark:hover:text-brand-light',
  ghost:
    'text-subtle hover:bg-black/[0.04] hover:text-ink dark:text-subtle-dark dark:hover:bg-white/10 dark:hover:text-parchment',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150',
        'disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm',
        buttonVariants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

interface BadgeProps {
  children: ReactNode
  tone?: BadgeTone
  className?: string
  title?: string
}

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'border-hairline text-subtle dark:border-hairline-dark dark:text-subtle-dark',
  accent: 'border-brand/30 bg-brand/10 text-brand dark:border-brand-light/40 dark:bg-brand-light/10 dark:text-brand-light',
  success: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300',
  warning: 'border-amber-600/30 bg-amber-600/10 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300',
  danger: 'border-red-600/30 bg-red-600/10 text-red-800 dark:border-red-400/40 dark:bg-red-400/10 dark:text-red-300',
}

export function Badge({ children, tone = 'neutral', className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

interface TooltipProps {
  label: string
  children: ReactNode
  className?: string
}

/** Tooltip accesible: se muestra al pasar el ratón y al recibir foco. */
export function Tooltip({ label, children, className }: TooltipProps) {
  return (
    <span className={cx('group relative inline-flex items-center', className)} tabIndex={0} aria-label={label}>
      {children}
      <span
        role="tooltip"
        className={cx(
          'pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-max max-w-[16rem] -translate-x-1/2',
          'rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-left text-xs font-normal leading-snug text-ink shadow-lg',
          'opacity-0 transition-opacity duration-150 group-focus:opacity-100 group-hover:opacity-100',
          'dark:border-hairline-dark dark:bg-night dark:text-parchment',
        )}
      >
        {label}
      </span>
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cx('animate-pulse rounded-md bg-hairline/80 dark:bg-white/10', className)}
    />
  )
}

interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
  compact?: boolean
}

export function EmptyState({ title, description, action, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cx(
        'surface flex flex-col items-center justify-center text-center',
        compact ? 'gap-2 px-5 py-8' : 'gap-3 px-6 py-14',
      )}
    >
      <span aria-hidden="true" className="text-2xl text-brand/70 dark:text-brand-light/70">
        ◇
      </span>
      <p className="font-serif text-xl text-ink dark:text-parchment">{title}</p>
      {description && <p className="muted max-w-md text-sm leading-relaxed">{description}</p>}
      {action}
    </div>
  )
}

interface ErrorStateProps {
  message: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className="surface flex flex-col items-start gap-3 border-red-600/30 px-5 py-5">
      <p className="text-sm font-semibold text-red-800 dark:text-red-300">No se pudo completar la petición</p>
      <p className="muted text-sm">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  )
}

interface SectionHeadingProps {
  eyebrow: string
  title: string
  description?: string
  headingId?: string
}

export function SectionHeading({ eyebrow, title, description, headingId }: SectionHeadingProps) {
  return (
    <header className="mb-8 max-w-3xl animate-rise">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand dark:text-brand-light">
        {eyebrow}
      </p>
      <h1 id={headingId} className="text-4xl leading-[1.08] text-ink sm:text-5xl dark:text-parchment">
        {title}
      </h1>
      {description && (
        <p className="muted mt-4 text-base leading-relaxed sm:text-lg">{description}</p>
      )}
    </header>
  )
}

interface StarsProps {
  value: number
  onChange: (value: number) => void
  label?: string
  readOnly?: boolean
  size?: 'sm' | 'md'
}

export function Stars({ value, onChange, label = 'Puntuación', readOnly = false, size = 'md' }: StarsProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const starClass = size === 'sm' ? 'text-base' : 'text-xl'

  const update = (next: number) => onChange(Math.min(5, Math.max(1, next)))

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: number) => {
    let next: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(5, current + 1)
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(1, current - 1)
    if (event.key === 'Home') next = 1
    if (event.key === 'End') next = 5
    if (next !== null) {
      event.preventDefault()
      update(next)
      refs.current[next - 1]?.focus()
    }
  }

  if (readOnly) {
    return (
      <span aria-label={`${label}: ${value} de 5`} className={cx('tracking-tight text-brand dark:text-brand-light', starClass)}>
        <span aria-hidden="true">{'★'.repeat(value)}</span>
        <span aria-hidden="true" className="text-hairline dark:text-hairline-dark">
          {'★'.repeat(5 - value)}
        </span>
      </span>
    )
  }

  return (
    <div role="radiogroup" aria-label={label} className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          ref={(node) => {
            refs.current[star - 1] = node
          }}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
          onClick={() => update(star)}
          onKeyDown={(event) => onKeyDown(event, star)}
          className={cx(
            'rounded px-0.5 leading-none transition-transform duration-150 hover:scale-110',
            starClass,
            star <= value ? 'text-brand dark:text-brand-light' : 'text-hairline dark:text-hairline-dark',
          )}
        >
          <span aria-hidden="true">★</span>
        </button>
      ))}
    </div>
  )
}
