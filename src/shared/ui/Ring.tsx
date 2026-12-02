import type { ReactNode } from 'react'
import { clampProgress, RING_RADIUS, ringDashArray } from './ringGeometry'

type Props = {
  /** 0…1; values above 1 draw a full ring. */
  progress: number
  /**
   * Read by screen readers, e.g. "Daily goal 75 percent". Without a label the ring is
   * decorative (aria-hidden) and the text next to it carries the value (Home, task 038-v2).
   */
  label?: string
  /** Text in the middle, e.g. "75%". */
  children?: ReactNode
  /** The accent passes 3:1 as a graphic; caramel mid does not, so the value must also be in text (UI_UX.md §6.2). */
  tone?: 'accent' | 'mid' | 'pink'
  size?: number
}

const toneColor = {
  accent: 'var(--color-accent)',
  mid: 'var(--color-caramel-mid)',
  pink: 'var(--color-pink)',
} as const

// A progress ring (UI_UX.md §6.1: ring charts; goals in §2.2).
export function Ring({ progress, label, children, tone = 'accent', size = 58 }: Props) {
  return (
    <svg
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      width={size}
      height={size}
      viewBox="0 0 100 100"
    >
      <circle
        cx="50"
        cy="50"
        r={RING_RADIUS}
        fill="none"
        stroke="var(--color-inactive)"
        strokeWidth="12"
      />
      {clampProgress(progress) > 0 && (
        <circle
          cx="50"
          cy="50"
          r={RING_RADIUS}
          fill="none"
          stroke={toneColor[tone]}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={ringDashArray(progress)}
          transform="rotate(-90 50 50)"
        />
      )}
      {children !== undefined && (
        <text
          x="50"
          y="57"
          textAnchor="middle"
          fontWeight="800"
          fontSize="22"
          fill="var(--color-text)"
        >
          {children}
        </text>
      )}
    </svg>
  )
}
