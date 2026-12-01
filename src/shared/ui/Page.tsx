import type { ReactNode } from 'react'
import styles from './Page.module.css'

type Props = {
  title: ReactNode
  subtitle?: ReactNode
  /** Shown on the right of the title, e.g. the coin and streak pills on Home. */
  aside?: ReactNode
  children?: ReactNode
}

// A page inside the app layout: the <main> landmark with the page heading (one <h1>).
export function Page({ title, subtitle, aside, children }: Props) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {aside}
      </header>
      {children}
    </main>
  )
}
