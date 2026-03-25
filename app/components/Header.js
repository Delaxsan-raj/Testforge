'use client';

export default function Header() {
  return (
    <header className="header">
      <div className="logo">
        <svg viewBox="0 0 32 32" fill="none">
          <rect width="32" height="32" rx="8" fill="url(#lg)" />
          <path d="M9 16l5 5 9-10" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <defs>
            <linearGradient id="lg" x1="0" y1="0" x2="32" y2="32">
              <stop stopColor="#7c6aff" />
              <stop offset="1" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
        </svg>
        <span className="logo-text">QA TestForge</span>
      </div>
      <span className="version">v2.0</span>
    </header>
  );
}
