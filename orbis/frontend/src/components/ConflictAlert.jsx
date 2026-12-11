import React from 'react';

/**
 * ConflictAlert — Orbis consensus/conflict disclosure banner.
 */
export default function ConflictAlert({ detected, details }) {
    if (!detected) return null;

    return (
        <div
            style={{
                background: 'var(--error-dim)',
                border: '1px solid rgba(244, 63, 94, 0.28)',
                borderRadius: 'var(--radius-md)',
                padding: 16,
                marginTop: 12,
            }}
        >
            <h4 style={{ margin: '0 0 6px', color: '#fda4af', fontSize: '0.88rem', fontWeight: 600 }}>
                Divergent Mentor Perspectives Detected
            </h4>
            {details && (
                <p style={{ margin: '0 0 8px', color: 'var(--text-primary)', fontSize: '0.86rem' }}>{details}</p>
            )}
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                Orbis surfaced both viewpoints in the synthesized response for transparency.
            </p>
        </div>
    );
}
