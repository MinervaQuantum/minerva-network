/**
 * Fine architectural guide lines around the emblem: a technical drawing, not a targeting
 * reticle. Pure SVG; the draw-on animation is CSS and disabled under reduced motion.
 */
export function ArchLines({ className }: { className?: string }) {
  const stroke = "#303550";
  const accent = "#a49bff";
  return (
    <svg
      className={className}
      viewBox="0 0 720 720"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* extended axes */}
      <line x1="-40" y1="360" x2="760" y2="360" stroke={stroke} strokeWidth="1" pathLength="1" className="arch-draw" />
      <line x1="360" y1="-40" x2="360" y2="760" stroke={stroke} strokeWidth="1" pathLength="1" className="arch-draw" />
      {/* guide circles */}
      <circle cx="360" cy="360" r="318" stroke={stroke} strokeWidth="1" pathLength="1" className="arch-draw" />
      <circle cx="360" cy="360" r="282" stroke={stroke} strokeWidth="1" strokeDasharray="2 6" />
      <circle cx="360" cy="360" r="236" stroke={accent} strokeOpacity="0.35" strokeWidth="1" pathLength="1" className="arch-draw" />
      {/* 45 degree ticks */}
      {[45, 135, 225, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const x1 = 360 + Math.cos(rad) * 300;
        const y1 = 360 + Math.sin(rad) * 300;
        const x2 = 360 + Math.cos(rad) * 336;
        const y2 = 360 + Math.sin(rad) * 336;
        return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth="1" />;
      })}
      {/* dimension bracket */}
      <line x1="60" y1="690" x2="660" y2="690" stroke={stroke} strokeWidth="1" />
      <line x1="60" y1="682" x2="60" y2="698" stroke={stroke} strokeWidth="1" />
      <line x1="660" y1="682" x2="660" y2="698" stroke={stroke} strokeWidth="1" />
      <text x="360" y="712" textAnchor="middle" fill="#7c82a6" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2">
        SEAL · ACCOUNT AUTHORITY
      </text>
      <text x="686" y="356" fill="#7c82a6" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2">
        0°
      </text>
      <text x="340" y="24" fill="#7c82a6" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2">
        N
      </text>
      <text x="22" y="356" fill="#7c82a6" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2">
        ML-DSA-65
      </text>
    </svg>
  );
}
