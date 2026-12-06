import React from 'react';

/**
 * Premium Modern Light Brand Logo for Catch the Phish
 * Flat monochrome mark; follows the theme tokens.
 */
export default function Logo({ 
  size = 'md', 
  withWordmark = true, 
  withTagline = false,
  uppercase = false,
  tone = 'light',
  className = ''
}) {
  const iconSizes = {
    sm: 'w-5 h-5',
    md: 'w-7 h-7',
    lg: 'w-9 h-9',
    xl: 'w-11 h-11'
  };

  const textSizes = {
    sm: 'text-xs tracking-tight',
    md: 'text-sm tracking-tight',
    lg: 'text-base tracking-tight',
    xl: 'text-lg tracking-tight'
  };

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Geometric Shield + Hook Glyph in Blue & White */}
      <div className={`relative ${iconSizes[size] || iconSizes.md} shrink-0 flex items-center justify-center`}>
        <span className="logo3d" aria-hidden="true">
          <span className="logo3d-inner">
            {[5, 4, 3, 2, 1].map((n) => (
              <svg key={n} viewBox="0 0 128 128" className="logo3d-layer" style={{ '--n': n }} focusable="false">
                <path d="M64 5 L113 23 V60 C113 90 92 110 64 123 C36 110 15 90 15 60 V23 Z" fill={n > 2 ? 'var(--ctp-safe)' : 'var(--ctp-text-2)'} />
              </svg>
            ))}
            <svg viewBox="0 0 128 128" className="logo3d-layer logo3d-front logo-svg" focusable="false">
              <path d="M64 5 L113 23 V60 C113 90 92 110 64 123 C36 110 15 90 15 60 V23 Z" fill="var(--ctp-text)" />
              <path d="M40 66 C50 49 72 47 86 59 L102 48 V82 L86 71 C72 84 50 83 40 66 Z" fill="var(--ctp-bg)" />
              <circle cx="53" cy="63" r="3.4" fill="var(--ctp-text)" />
              <path d="M34 16 V62 C34 74 22 76 22 66" fill="none" stroke="var(--ctp-bg)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M22 66 L18 61 M22 66 L27 62" fill="none" stroke="var(--ctp-bg)" strokeWidth="4.5" strokeLinecap="round" />
              <path d="M64 5 L113 23 V60 C113 90 92 110 64 123 Z" fill="#fff" opacity="0.07" />
            </svg>
            <span className="logo3d-sheen" />
          </span>
        </span>
      </div>

      {/* Brand Wordmark */}
      {withWordmark && (
        <div className="flex flex-col leading-none">
          <div className={`font-semibold font-sans ${uppercase ? 'tracking-tight' : 'tracking-tight'} ${'text-ctp-text'} ${textSizes[size] || textSizes.md}`}>
            Catch the Phish<span className="text-[10px] text-ctp-accent-text ml-0.5 font-normal">™</span>
          </div>
          {withTagline && (
            <div className="text-[10px] text-ctp-text-muted font-mono mt-1">
              Zero-execution security
            </div>
          )}
        </div>
      )}
    </div>
  );
}
