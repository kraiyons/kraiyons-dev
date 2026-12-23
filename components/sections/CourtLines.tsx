// The end of a half court, seen from above, in metres: a 4.9 x 5.8 key, its
// 1.8 free-throw circle and the 6.75 three-point line. The baseline is y = 0.
export default function CourtLines({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="-8 -13.8 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.09"
      aria-hidden="true"
    >
      <path d="M-30 0H30" />
      <path d="M-6.6 0V-3A6.75 6.75 0 0 1 6.6 -3V0" />
      <path d="M-2.45 0V-5.8H2.45V0" />
      <circle cx="0" cy="-5.8" r="1.8" />
    </svg>
  );
}
