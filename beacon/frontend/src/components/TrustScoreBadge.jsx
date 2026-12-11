import React from 'react';

/**
 * TrustScoreBadge — crisp circular progress indicator for senior trust score.
 */
export default function TrustScoreBadge({ score }) {
    const raw = score || 0;
    const normalized = raw > 1 ? Math.min(raw / 100, 1) : Math.min(raw, 1);
    const pct = Math.round(normalized * 100);
    let color = '#f43f5e';
    if (normalized >= 0.75) color = '#10b981';
    else if (normalized >= 0.45) color = '#22d3ee';

    const radius = 20;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - normalized);

    return (
        <span
            title="Trust Score based on feedback, consistency, alignment, and verified achievements"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'help', flexShrink: 0 }}
        >
            <svg width="48" height="48" viewBox="0 0 48 48">
                <circle cx="24" cy="24" r={radius} fill="none" stroke="rgba(148, 163, 184, 0.16)" strokeWidth="4" />
                <circle
                    cx="24"
                    cy="24"
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90 24 24)"
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                />
                <text
                    x="24"
                    y="24"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="11.5"
                    fontWeight="700"
                    fill={color}
                >
                    {pct}%
                </text>
            </svg>
        </span>
    );
}
