import React from 'react';
import './EffectsLayout.css';

/**
 * EffectsLayout (Orbis PageShell) — Clean SaaS page header and workspace container.
 * Keeps existing props/exports compatible while eliminating heavy WebGL/particle clutter.
 */
export default function EffectsLayout({ title, tagline, eyebrow, actions, children }) {
    return (
        <div className="fx-page">
            <header className="fx-hero">
                <div className="fx-hero-content">
                    <div>
                        {eyebrow && <div className="fx-hero-eyebrow">{eyebrow}</div>}
                        <h1 className="fx-heading">{title}</h1>
                        {tagline && <p className="fx-tagline">{tagline}</p>}
                    </div>
                    {actions && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{actions}</div>}
                </div>
            </header>

            <main className="fx-content">
                {children}
            </main>
        </div>
    );
}

export function RepelText({ text, className, tag: Tag = 'h1' }) {
    return <Tag className={className}>{text}</Tag>;
}

export function WaveText({ text, className }) {
    return <p className={className}>{text}</p>;
}

export function AnimatedCounter({ value }) {
    return <span>{value}</span>;
}
