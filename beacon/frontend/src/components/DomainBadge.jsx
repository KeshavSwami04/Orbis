import React from 'react';

const TYPE_COLORS = {
    TECHNICAL: '#818cf8',
    ACADEMIC: '#22d3ee',
    CAREER: '#10b981',
    SPORTS: '#f59e0b',
    HOBBY: '#a78bfa',
    OTHER: '#94a3b8',
};

/**
 * DomainBadge — Orbis domain pill with interactive selection state.
 */
export default function DomainBadge({ domain, onClick, selected }) {
    const color = TYPE_COLORS[domain?.type] || TYPE_COLORS[String(domain?.type || '').toUpperCase()] || TYPE_COLORS.OTHER;

    return (
        <span
            onClick={onClick}
            role={onClick ? 'button' : undefined}
            tabIndex={onClick ? 0 : undefined}
            onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 13px',
                borderRadius: 9999,
                fontSize: '0.8rem',
                fontWeight: 600,
                color: selected ? '#fff' : color,
                backgroundColor: selected ? 'rgba(99, 102, 241, 0.35)' : `${color}18`,
                border: selected ? '1px solid #818cf8' : `1px solid ${color}38`,
                boxShadow: selected ? '0 0 0 2px rgba(99, 102, 241, 0.22)' : 'none',
                cursor: onClick ? 'pointer' : 'default',
                userSelect: 'none',
                transition: 'all 0.15s ease',
            }}
        >
            {selected && <span aria-hidden="true">✓</span>}
            <span>{domain?.name || domain?.domain_name || 'Unknown'}</span>
        </span>
    );
}
