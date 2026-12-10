/** Tacticians Arena mark: a faceted shield with an upward chevron. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ta-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="0.6" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <path d="M16 1.5 29 8v10.5c0 6-5.6 10.4-13 12-7.4-1.6-13-6-13-12V8z" fill="url(#ta-mark)" />
      <path
        d="M16 4.6 26.2 9.7v8.8c0 4.6-4.3 8.2-10.2 9.6-5.9-1.4-10.2-5-10.2-9.6V9.7z"
        fill="#0e0e16"
      />
      <path d="m9.5 19.5 6.5-7 6.5 7" fill="none" stroke="url(#ta-mark)" strokeWidth="2.6" />
      <path d="m12.5 23 3.5-3.7 3.5 3.7" fill="none" stroke="#f4f4f8" strokeWidth="2" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <a href="/" className="group flex items-center gap-2.5" aria-label="Tacticians Arena home">
      <LogoMark className="size-8 transition group-hover:drop-shadow-[0_0_10px_rgb(139_92_246_/_0.7)]" />
      <span className="hidden font-display text-[15px] leading-none font-bold tracking-[0.18em] uppercase min-[420px]:inline">
        Tacticians<span className="text-primary"> Arena</span>
      </span>
    </a>
  );
}
