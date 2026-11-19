const MOUTHS: Record<number, string> = {
  1: 'M8 17.5 Q12 11.5 16 17.5',
  2: 'M8.5 16.5 Q12 13.5 15.5 16.5',
  3: 'M9 15.5 H15',
  4: 'M8.5 14 Q12 17.5 15.5 14',
  5: 'M7.5 13 Q12 20 16.5 13',
}

/** Drawn face for a 1-5 mood; takes its colour from the surrounding text colour. */
export function MoodFace({ value }: { value: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9 9.5 V10.5 M15 9.5 V10.5" />
      <path d={MOUTHS[value] ?? MOUTHS[3]} />
    </svg>
  )
}
