import { cx } from './ui'

export function Logo({ claro, className }: { claro?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={claro ? '#F4F2ED' : '#14213D'} />
        <path
          d="M9 23 16 8l7 15M11.5 18h9"
          stroke={claro ? '#14213D' : '#F4F2ED'}
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="9" y="25" width="14" height="2" rx="1" fill="#E07A2E" />
      </svg>
      <span className={cx('font-display text-lg font-bold tracking-tight', claro ? 'text-white' : 'text-navy-900')}>
        AulaHub
      </span>
    </span>
  )
}
