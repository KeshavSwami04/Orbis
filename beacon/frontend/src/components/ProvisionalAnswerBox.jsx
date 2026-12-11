import React from 'react';
import ReactMarkdown from 'react-markdown';

/**
 * ProvisionalAnswerBox — Orbis AI provisional guidance panel.
 */
export default function ProvisionalAnswerBox({ answer, disclaimer, followups }) {
    if (answer === null || answer === undefined) {
        return (
            <div
                style={{
                    background: 'var(--accent-dim)',
                    border: '1px solid var(--border-accent)',
                    borderRadius: 'var(--radius-md)',
                    padding: 18,
                    marginTop: 12,
                    textAlign: 'center',
                }}
            >
                <div
                    style={{
                        width: 22,
                        height: 22,
                        border: '2.5px solid var(--cyan)',
                        borderTop: '2.5px solid transparent',
                        borderRadius: '50%',
                        animation: 'orbisSpin 0.9s linear infinite',
                        margin: '0 auto 8px',
                    }}
                />
                <p style={{ margin: 0, color: 'var(--text-primary)', fontWeight: 500, fontSize: '0.86rem' }}>
                    Synthesizing provisional AI response...
                </p>
                <style>{`@keyframes orbisSpin { to { transform: rotate(360deg); } }`}</style>
            </div>
        );
    }

    if (!answer) return null;

    return (
        <div
            style={{
                background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid var(--border-accent)',
                borderRadius: 'var(--radius-md)',
                padding: 18,
                marginTop: 12,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h4 style={{ margin: 0, color: '#c7d2fe', fontSize: '0.86rem', fontWeight: 600 }}>
                    Orbis AI Provisional Answer
                </h4>
                <span className="badge badge-cyan">Provisional</span>
            </div>
            <div style={{ margin: '0 0 8px', color: 'var(--text-primary)', lineHeight: 1.65, fontSize: '0.88rem' }}>
                <ReactMarkdown>{answer}</ReactMarkdown>
            </div>
            {disclaimer && (
                <p style={{ margin: '0 0 10px', color: 'var(--text-muted)', fontSize: '0.76rem', fontStyle: 'italic' }}>
                    {disclaimer}
                </p>
            )}
            {followups && followups.length > 0 && (
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, marginTop: 10 }}>
                    <p style={{ margin: '0 0 6px', fontWeight: 600, fontSize: '0.8rem', color: 'var(--cyan)' }}>
                        Suggested follow-ups:
                    </p>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {followups.map((q, i) => (
                            <li key={i} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
                                {q}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
