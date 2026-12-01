import type { ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'

type Props = {
  /** primary: the main action; secondary: outlined; ghost: quiet, e.g. in the menu. */
  variant?: 'primary' | 'secondary' | 'ghost'
  fullWidth?: boolean
} & ButtonHTMLAttributes<HTMLButtonElement>

// A button at least 44 px high (UI_UX.md §6.4). type="button" unless set.
export function Button({ variant = 'primary', fullWidth, className, type, ...props }: Props) {
  const classes = [styles.button, styles[variant], fullWidth && styles.fullWidth, className]
    .filter(Boolean)
    .join(' ')
  return <button type={type ?? 'button'} className={classes} {...props} />
}
