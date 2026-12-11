import React from 'react';

/**
 * OrbisLogo — crisp geometric orbital emblem and wordmark.
 */
export default function OrbisLogo({ size = 28, showWordmark = true, subtitle = '' }) {
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <svg
                width={size}
                height={size}
                viewBox="0 0 64 64"
                fill="none"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
            >
                <rect width="64" height="64" rx="16" fill="#131C31" />
                <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="rgba(129, 140, 248, 0.35)" strokeWidth="2" />
                <circle cx="32" cy="32" r="14.5" stroke="url(#orbisRingGrad)" strokeWidth="4.5" />
                <ellipse
                    cx="32"
                    cy="32"
                    rx="23"
                    ry="8.5"
                    transform="rotate(-24 32 32)"
                    stroke="#22D3EE"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                />
                <circle cx="49" cy="24" r="3.5" fill="#22D3EE" />
                <defs>
                    <linearGradient id="orbisRingGrad" x1="17" y1="17" x2="47" y2="47" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#818CF8" />
                        <stop offset="1" stopColor="#7C3AED" />
                    </linearGradient>
                </defs>
            </svg>
            {showWordmark && (
                <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
                    <span
                        style={{
                            fontSize: size >= 30 ? '1.2rem' : '1.05rem',
                            fontWeight: 700,
                            letterSpacing: '-0.02em',
                            color: 'var(--text-heading)',
                        }}
                    >
                        Orbis
                    </span>
                    {subtitle && (
                        <span
                            style={{
                                fontSize: '0.68rem',
                                fontWeight: 500,
                                letterSpacing: '0.06em',
                                textTransform: 'uppercase',
                                color: 'var(--text-muted)',
                            }}
                        >
                            {subtitle}
                        </span>
                    )}
                </span>
            )}
        </span>
    );
}
