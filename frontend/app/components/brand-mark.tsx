export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand${compact ? " brand-compact" : ""}`} href="#home" aria-label="AutoNation Rwanda home">
      <span className="brand-symbol" aria-hidden="true">
        <svg viewBox="0 0 44 38" role="img">
          <path d="M22 3 40 34H32L22 16 12 34H4L22 3Z" fill="currentColor" />
          <path d="M14.7 26.5h14.6l-3.8-6.8h-7l-3.8 6.8Z" fill="#080d17" />
        </svg>
      </span>
      <span className="brand-copy">
        <strong>AUTONATION</strong>
        {!compact && <small>RWANDA</small>}
      </span>
    </a>
  );
}
