// App logo (icon B: receipt with taxi roof sign) – same artwork as favicon.svg and the store icons.
export function AppLogo({ size = 48 }: { size?: number }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} role="img" aria-label="Taxi Rechnung" className="shrink-0">
      <rect width="512" height="512" rx="112" fill="#111111"/>
<rect x="186" y="96" width="140" height="52" rx="14" fill="#FFC400"/>
<text x="256" y="134" textAnchor="middle" fontSize="36" fontFamily="Inter,'Helvetica Neue',Arial,sans-serif" fontWeight="800" fill="#111111" letterSpacing="2">TAXI</text>
<path d="M146,166 H366 V392 L355.0,406 L344.0,392 L333.0,406 L322.0,392 L311.0,406 L300.0,392 L289.0,406 L278.0,392 L267.0,406 L256.0,392 L245.0,406 L234.0,392 L223.0,406 L212.0,392 L201.0,406 L190.0,392 L179.0,406 L168.0,392 L157.0,406 L146.0,392 Z" fill="#FFC400"/>
<rect x="186" y="214" width="140" height="22" rx="11" fill="#111111"/>
<rect x="186" y="262" width="140" height="22" rx="11" fill="#111111"/>
<rect x="186" y="310" width="84" height="22" rx="11" fill="#111111"/>
    </svg>
  )
}
