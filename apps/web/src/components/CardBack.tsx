/** Card back: night sky, sun & crescent moon, sacred-geometry rings, gold frame. */
export function CardBack() {
  return (
    <svg viewBox="0 0 210 360" className="h-full w-full" aria-hidden>
      <defs>
        <radialGradient id="cb-sky" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stopColor="#2a1a4a" />
          <stop offset="60%" stopColor="#140d26" />
          <stop offset="100%" stopColor="#09060f" />
        </radialGradient>
        <linearGradient id="cb-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f3dca0" />
          <stop offset="50%" stopColor="#c9a45c" />
          <stop offset="100%" stopColor="#8a6d3b" />
        </linearGradient>
        <pattern id="cb-stars" width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="6" r="0.7" fill="#f0d595" opacity="0.55" />
          <circle cx="17" cy="19" r="0.5" fill="#f0d595" opacity="0.4" />
          <circle cx="21" cy="4" r="0.35" fill="#c7b6ff" opacity="0.5" />
        </pattern>
      </defs>

      <rect width="210" height="360" rx="12" fill="url(#cb-sky)" />
      <rect width="210" height="360" rx="12" fill="url(#cb-stars)" />
      <rect x="8" y="8" width="194" height="344" rx="8" fill="none" stroke="url(#cb-gold)" strokeWidth="1.6" />
      <rect x="14" y="14" width="182" height="332" rx="5" fill="none" stroke="url(#cb-gold)" strokeWidth="0.6" opacity="0.7" />

      {/* corner flourishes */}
      {[
        [14, 14, 0],
        [196, 14, 90],
        [196, 346, 180],
        [14, 346, 270],
      ].map(([x, y, r]) => (
        <path
          key={`${x}-${y}`}
          d="M0 18 Q0 0 18 0 M4 18 Q4 4 18 4"
          transform={`translate(${x} ${y}) rotate(${r})`}
          fill="none"
          stroke="url(#cb-gold)"
          strokeWidth="1"
        />
      ))}

      <g transform="translate(105 180)" fill="none" stroke="url(#cb-gold)">
        <circle r="70" strokeWidth="0.6" opacity="0.6" />
        <circle r="58" strokeWidth="1.1" />
        <circle r="38" strokeWidth="0.5" opacity="0.7" />
        {/* two overlapping triangles */}
        <path d="M0 -58 L50.2 29 L-50.2 29 Z" strokeWidth="0.8" opacity="0.8" />
        <path d="M0 58 L50.2 -29 L-50.2 -29 Z" strokeWidth="0.8" opacity="0.8" />
        {/* sun rays */}
        {Array.from({ length: 24 }, (_, i) => (
          <line
            key={i}
            x1="0"
            y1={i % 2 ? -62 : -64}
            x2="0"
            y2={i % 2 ? -68 : -76}
            transform={`rotate(${i * 15})`}
            strokeWidth="0.8"
          />
        ))}
      </g>

      {/* crescent moon */}
      <g transform="translate(105 180)">
        <circle r="22" fill="url(#cb-gold)" />
        <circle cx="9" cy="-5" r="19" fill="#1a1131" />
      </g>

      {/* small top / bottom stars */}
      {[60, 300].map((y) => (
        <path
          key={y}
          d="M0 -9 L2.2 -2.2 L9 0 L2.2 2.2 L0 9 L-2.2 2.2 L-9 0 L-2.2 -2.2 Z"
          transform={`translate(105 ${y})`}
          fill="url(#cb-gold)"
        />
      ))}
    </svg>
  );
}
