// The pink error icon shown next to error text (UI_UX.md §6.2 contrast rule 6: an error is
// never shown by colour alone). Decorative: the text says what is wrong.
export function ErrorIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--color-pink)"
      strokeWidth="2.5"
      strokeLinecap="round"
      style={{ flex: 'none', marginTop: '2px' }}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v6M12 17h.01" />
    </svg>
  )
}
