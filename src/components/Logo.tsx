interface MarkProps {
  size?: number
  className?: string
}

/**
 * The Bolo mark: the headline stroke (shirorekha) that every Devanagari word hangs from,
 * with four strokes hanging off it at the uneven heights of a voice waveform.
 * The longest stroke is the one voice, in marigold.
 */
export function LogoMark({ size = 32, className }: MarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role="img"
      aria-label="Bolo Register"
    >
      <rect width="40" height="40" rx="9" fill="var(--brand)" />
      <rect x="8" y="10.5" width="24" height="3.4" rx="1.7" fill="#fff" />
      <rect x="9.6" y="12" width="3.4" height="9" rx="1.7" fill="#fff" />
      <rect x="15.2" y="12" width="3.4" height="15" rx="1.7" fill="#fff" />
      <rect x="20.8" y="12" width="3.4" height="21" rx="1.7" fill="var(--marigold)" />
      <rect x="26.4" y="12" width="3.4" height="11" rx="1.7" fill="#fff" />
    </svg>
  )
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="wordmark">
        <span className="wordmark-main">Bolo</span>
        <span className="wordmark-sub">Register</span>
      </span>
    </span>
  )
}
