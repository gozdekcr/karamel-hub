import { useId, type ReactNode } from 'react'
import styles from './Card.module.css'

type Props = {
  /** default: a card on the app background; inner: a row inside a card; accent: timer card. */
  variant?: 'default' | 'inner' | 'accent'
  /** Shown as the card heading; the section is labelled by it. */
  title?: ReactNode
  /** Something small next to the title, e.g. an "All" link. */
  action?: ReactNode
  className?: string
  children?: ReactNode
}

// A rounded card (UI_UX.md §6.1, §6.4). With a title it is a labelled <section>.
export function Card({ variant = 'default', title, action, className, children }: Props) {
  const titleId = useId()
  const classes = [styles.card, variant !== 'default' && styles[variant], className]
    .filter(Boolean)
    .join(' ')
  return (
    <section className={classes} aria-labelledby={title ? titleId : undefined}>
      {(title || action) && (
        <div className={styles.header}>
          {title && (
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
          )}
          {action && <span className={styles.action}>{action}</span>}
        </div>
      )}
      {children}
    </section>
  )
}
